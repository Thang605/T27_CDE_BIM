import { Router } from 'express';
import { authMiddleware, requirePermission, type AuthRequest } from '../middleware/auth.middleware.js';
import prisma from '../config/database.js';
import type { IssueStatus, IssuePriority } from '@prisma/client';
import { z } from 'zod';

export const issueRouter = Router();
issueRouter.use(authMiddleware as any);

// Zod validation schemas
const createIssueSchema = z.object({
  projectId: z.string().uuid(),
  title: z.string().min(1, 'Tiêu đề không được trống').max(200),
  description: z.string().optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  assigneeId: z.string().uuid().optional().nullable(),
  dueDate: z.string().optional().nullable(),
  cameraX: z.number().optional().nullable(),
  cameraY: z.number().optional().nullable(),
  cameraZ: z.number().optional().nullable(),
  targetX: z.number().optional().nullable(),
  targetY: z.number().optional().nullable(),
  targetZ: z.number().optional().nullable(),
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
      projectId, title, description, priority,
      assigneeId, dueDate,
      cameraX, cameraY, cameraZ, targetX, targetY, targetZ,
      screenshotUrl,
    } = parsed.data;

    const issue = await prisma.issue.create({
      data: {
        projectId,
        title,
        description,
        priority: (priority as IssuePriority) || 'MEDIUM',
        creatorId: req.user!.userId,
        assigneeId,
        dueDate: dueDate ? new Date(dueDate) : null,
        cameraX, cameraY, cameraZ,
        targetX, targetY, targetZ,
        screenshotUrl,
      },
      include: {
        creator: { select: { id: true, name: true } },
        assignee: { select: { id: true, name: true } },
      },
    });

    res.status(201).json(issue);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// PATCH /api/issues/:id - Update issue
// ENGINEER can edit, but only BIM_MANAGER/ADMIN can close
issueRouter.patch('/:id', async (req: AuthRequest, res) => {
  try {
    const id = req.params.id as string;
    const { title, description, status, priority, assigneeId, dueDate } = req.body;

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

// POST /api/issues/:id/comments - Add comment
issueRouter.post('/:id/comments', async (req: AuthRequest, res) => {
  try {
    const comment = await prisma.comment.create({
      data: {
        issueId: req.params.id as string,
        userId: req.user!.userId,
        content: req.body.content,
      },
      include: { user: { select: { id: true, name: true } } },
    });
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
