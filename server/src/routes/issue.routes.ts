import { Router } from 'express';
import { authMiddleware, requirePermission, type AuthRequest } from '../middleware/auth.middleware.js';
import prisma from '../config/database.js';
import { hasPermission } from '../config/rbac.js';
import type { IssueStatus, IssuePriority } from '@prisma/client';
import { z } from 'zod';
import { auditService } from '../services/audit.service.js';
import { notificationService } from '../services/notification.service.js';
import { bcfService } from '../services/bcf.service.js';
import multer from 'multer';

export const issueRouter = Router();
issueRouter.use(authMiddleware as any);

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

// Zod validation schemas
const createIssueSchema = z.object({
  projectId: z.string().uuid(),
  documentId: z.string().uuid().optional().nullable(),
  title: z.string().min(1, 'Tiêu đề không được trống').max(200),
  description: z.string().optional().nullable(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  assigneeId: z.string().uuid().optional().nullable(),
  dueDate: z.string().optional().nullable(),
  cameraX: z.number().optional().nullable(),
  cameraY: z.number().optional().nullable(),
  cameraZ: z.number().optional().nullable(),
  targetX: z.number().optional().nullable(),
  targetY: z.number().optional().nullable(),
  targetZ: z.number().optional().nullable(),
  elementId: z.string().optional().nullable(),
  screenshotUrl: z.string().optional().nullable(),
});

// GET /api/issues - List issues with filters
issueRouter.get('/', async (req: AuthRequest, res) => {
  try {
    const { projectId, status, assigneeId, priority, page = '1', limit = '20' } = req.query;
    const skip = (Number(page) - 1) * Number(limit);

    const where: Record<string, unknown> = {};
    if (projectId) where.projectId = projectId;
    if (status) where.status = status;
    if (assigneeId) where.assigneeId = assigneeId;
    if (priority) where.priority = priority;

    const [issues, total] = await Promise.all([
      prisma.issue.findMany({
        where,
        skip,
        take: Number(limit),
        orderBy: { createdAt: 'desc' },
        include: {
          creator: { select: { id: true, name: true, email: true } },
          assignee: { select: { id: true, name: true, email: true } },
          _count: { select: { comments: true } },
        },
      }),
      prisma.issue.count({ where }),
    ]);

    res.json({ issues, total, page: Number(page), totalPages: Math.ceil(total / Number(limit)) });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/issues - Create issue (with camera position from 3D viewer)
// Requires 'issue:create' permission (ENGINEER, BIM_MANAGER, ADMIN)
issueRouter.post('/', requirePermission('issue:create') as any, async (req: AuthRequest, res) => {
  try {
    const parsed = createIssueSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
      return;
    }

    const {
      projectId, documentId, title, description, priority,
      assigneeId, dueDate,
      cameraX, cameraY, cameraZ, targetX, targetY, targetZ,
      elementId, screenshotUrl,
    } = parsed.data;

    // Verify project membership (ADMIN bypasses)
    const isMember = req.user!.role === 'ADMIN' || await prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId,
          userId: req.user!.userId,
        },
      },
    });
    if (!isMember) {
      res.status(403).json({ error: 'Forbidden: You are not a member of this project' });
      return;
    }

    const issue = await prisma.issue.create({
      data: {
        projectId,
        documentId,
        title,
        description,
        priority: (priority as IssuePriority) || 'MEDIUM',
        creatorId: req.user!.userId,
        assigneeId,
        dueDate: dueDate ? new Date(dueDate) : null,
        cameraX, cameraY, cameraZ,
        targetX, targetY, targetZ,
        elementId,
        screenshotUrl,
      },
      include: {
        creator: { select: { id: true, name: true } },
        assignee: { select: { id: true, name: true } },
      },
    });

    // Audit + Notification (fire-and-forget)
    auditService.logIssueCreate(req.user!.userId, issue.id, title);
    notificationService.notifyIssueCreated(req.user!.userId, { id: issue.id, title, projectId });
    if (assigneeId) {
      notificationService.notifyIssueAssigned(req.user!.userId, assigneeId, { id: issue.id, title });
    }

    res.status(201).json(issue);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// PATCH /api/issues/:id - Update issue
// ENGINEER can edit, but only BIM_MANAGER/ADMIN can close
const updateIssueSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().optional().nullable(),
  status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  assigneeId: z.string().uuid().optional().nullable(),
  dueDate: z.string().optional().nullable(),
});

issueRouter.patch('/:id', async (req: AuthRequest, res) => {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const id = req.params.id as string;

    // Retrieve issue to check its project ID
    const issueToUpdate = await prisma.issue.findUnique({
      where: { id },
      select: { projectId: true },
    });
    if (!issueToUpdate) {
      res.status(404).json({ error: 'Issue not found' });
      return;
    }

    const parsed = updateIssueSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
      return;
    }

    const { title, description, status, priority, assigneeId, dueDate } = parsed.data;

    if (status === 'CLOSED') {
      if (!hasPermission(req.user.role, 'issue:close')) {
        res.status(403).json({ error: 'Permission denied: issue:close' });
        return;
      }
    } else {
      if (!hasPermission(req.user.role, 'issue:edit')) {
        res.status(403).json({ error: 'Permission denied: issue:edit' });
        return;
      }
    }

    // Verify project membership (ADMIN bypasses)
    const isMember = req.user!.role === 'ADMIN' || await prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId: issueToUpdate.projectId,
          userId: req.user!.userId,
        },
      },
    });
    if (!isMember) {
      res.status(403).json({ error: 'Forbidden: You are not a member of this project' });
      return;
    }

    const issue = await prisma.issue.update({
      where: { id },
      data: {
        ...(title && { title }),
        ...(description !== undefined && { description }),
        ...(status && { status: status as IssueStatus }),
        ...(priority && { priority: priority as IssuePriority }),
        ...(assigneeId !== undefined && { assigneeId }),
        ...(dueDate !== undefined && { dueDate: dueDate ? new Date(dueDate) : null }),
      },
    });

    res.json(issue);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/issues/export-bcf?projectId= - Download BCF 2.1 ZIP with viewpoints + snapshots
issueRouter.get('/export-bcf', async (req: AuthRequest, res) => {
  try {
    const projectId = String(req.query.projectId || '');
    if (!projectId) { res.status(400).json({ error: 'projectId is required' }); return; }

    // Verify project membership (ADMIN bypasses)
    const isMember = req.user!.role === 'ADMIN' || await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: req.user!.userId } },
    });
    if (!isMember) {
      res.status(403).json({ error: 'Forbidden: You are not a member of this project' });
      return;
    }

    const { buffer, totalIssues } = await bcfService.buildBcfZip(projectId);
    if (totalIssues === 0) { res.status(404).json({ error: 'Dự án chưa có issue nào để export' }); return; }

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="CDE-Issues-${new Date().toISOString().slice(0, 10)}.bcf"`);
    res.send(buffer);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/issues/:id - Get single issue detail
issueRouter.get('/:id', async (req: AuthRequest, res) => {
  try {
    const issue = await prisma.issue.findUnique({
      where: { id: req.params.id as string },
      include: {
        creator: { select: { id: true, name: true, email: true } },
        assignee: { select: { id: true, name: true, email: true } },
        comments: {
          orderBy: { createdAt: 'asc' },
          include: { user: { select: { id: true, name: true } } },
        },
        _count: { select: { comments: true } },
      },
    });
    if (!issue) { res.status(404).json({ error: 'Issue not found' }); return; }
    res.json(issue);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/issues/:id/comments - Add comment
issueRouter.post('/:id/comments', async (req: AuthRequest, res) => {
  try {
    const issueId = req.params.id as string;
    const comment = await prisma.comment.create({
      data: {
        issueId,
        userId: req.user!.userId,
        content: req.body.content,
      },
      include: { user: { select: { id: true, name: true } } },
    });

    // Notify issue creator and assignee about new comment
    const issue = await prisma.issue.findUnique({
      where: { id: issueId },
      select: { id: true, title: true, creatorId: true, assigneeId: true },
    });
    if (issue) {
      notificationService.notifyCommentAdded(req.user!.userId, issue);
    }

    res.status(201).json(comment);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/issues/:id/comments - Get issue comments
issueRouter.get('/:id/comments', async (req: AuthRequest, res) => {
  try {
    const comments = await prisma.comment.findMany({
      where: { issueId: req.params.id as string },
      orderBy: { createdAt: 'asc' },
      include: { user: { select: { id: true, name: true } } },
    });
    res.json(comments);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/issues/import-bcf - Import BCF file (batch create issues)
issueRouter.post('/import-bcf', requirePermission('issue:create') as any, upload.single('bcfFile'), async (req: AuthRequest, res) => {
  try {
    if (!req.file) { res.status(400).json({ error: 'No BCF file provided' }); return; }

    const { projectId } = req.body;
    if (!projectId) { res.status(400).json({ error: 'projectId is required' }); return; }

    // Parse BCF XML from buffer
    const content = req.file.buffer.toString('utf-8');
    const topics = parseBcfXml(content);

    if (topics.length === 0) {
      res.status(400).json({ error: 'No topics found in BCF file' });
      return;
    }

    // Batch create issues from BCF topics
    const created = [];
    for (const topic of topics) {
      const issue = await prisma.issue.create({
        data: {
          projectId,
          title: topic.title,
          description: topic.description || null,
          priority: mapBcfPriority(topic.priority),
          status: mapBcfStatus(topic.status),
          creatorId: req.user!.userId,
        },
      });
      created.push(issue);
    }

    auditService.logAction({
      userId: req.user!.userId,
      action: 'IMPORT_BCF',
      entity: 'issue',
      entityId: projectId,
      details: { count: created.length, fileName: req.file.originalname },
    });

    res.status(201).json({ imported: created.length, issues: created });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Simple BCF XML parser
function parseBcfXml(xml: string): { title: string; description?: string; priority?: string; status?: string }[] {
  const topics: { title: string; description?: string; priority?: string; status?: string }[] = [];
  const topicRegex = /<Topic[^>]*>(.*?)<\/Topic>/gs;
  let match;
  while ((match = topicRegex.exec(xml)) !== null) {
    const block = match[1];
    const title = block.match(/<Title>(.*?)<\/Title>/)?.[1] || 'Untitled';
    const description = block.match(/<Description>(.*?)<\/Description>/)?.[1];
    const priority = block.match(/<Priority>(.*?)<\/Priority>/)?.[1];
    const status = block.match(/TopicStatus="([^"]*)"/)?.[1] || block.match(/<TopicStatus>(.*?)<\/TopicStatus>/)?.[1];
    topics.push({ title: decodeXmlEntities(title), description: description ? decodeXmlEntities(description) : undefined, priority, status });
  }
  return topics;
}

function decodeXmlEntities(s: string): string {
  return s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
}

function mapBcfPriority(p?: string): IssuePriority {
  if (!p) return 'MEDIUM';
  const lower = p.toLowerCase();
  if (lower.includes('critical') || lower.includes('very high')) return 'CRITICAL';
  if (lower.includes('high')) return 'HIGH';
  if (lower.includes('low')) return 'LOW';
  return 'MEDIUM';
}

function mapBcfStatus(s?: string): IssueStatus {
  if (!s) return 'OPEN';
  const lower = s.toLowerCase();
  if (lower.includes('closed') || lower.includes('done')) return 'CLOSED';
  if (lower.includes('resolved') || lower.includes('fixed')) return 'RESOLVED';
  if (lower.includes('progress') || lower.includes('active')) return 'IN_PROGRESS';
  return 'OPEN';
}

// DELETE /api/issues/:id - Delete issue (BIM_MANAGER or ADMIN, or issue creator)
issueRouter.delete('/:id', async (req: AuthRequest, res) => {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const id = req.params.id as string;

    // Retrieve issue to check project membership and creator
    const issueToDelete = await prisma.issue.findUnique({
      where: { id },
    });
    if (!issueToDelete) {
      res.status(404).json({ error: 'Issue not found' });
      return;
    }

    // Verify project membership (ADMIN bypasses)
    const isMember = req.user.role === 'ADMIN' || await prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId: issueToDelete.projectId,
          userId: req.user.userId,
        },
      },
    });
    if (!isMember) {
      res.status(403).json({ error: 'Forbidden: You are not a member of this project' });
      return;
    }

    // Verify permissions: Only ADMIN, BIM_MANAGER, or the issue creator can delete
    const isCreator = issueToDelete.creatorId === req.user.userId;
    const isManagerOrAdmin = req.user.role === 'ADMIN' || req.user.role === 'BIM_MANAGER';

    if (!isCreator && !isManagerOrAdmin) {
      res.status(403).json({ error: 'Permission denied: Only managers, admins, or the creator can delete this issue' });
      return;
    }

    // Delete issue (comments are cascade deleted automatically)
    await prisma.issue.delete({
      where: { id },
    });

    auditService.logAction({
      userId: req.user.userId,
      action: 'DELETE',
      entity: 'issue',
      entityId: id,
      details: { title: issueToDelete.title },
    });

    res.json({ message: 'Issue deleted successfully' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});
