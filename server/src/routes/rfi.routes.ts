import { Router } from 'express';
import { authMiddleware, requirePermission, type AuthRequest } from '../middleware/auth.middleware.js';
import prisma from '../config/database.js';
import { z } from 'zod';
import { auditService } from '../services/audit.service.js';
import { notificationService } from '../services/notification.service.js';
import type { RfiStatus, IssuePriority } from '@prisma/client';

export const rfiRouter = Router({ mergeParams: true });
// Note: We'll mount this router on project.routes.ts as /projects/:projectId/rfis
rfiRouter.use(authMiddleware as any);

const createRfiSchema = z.object({
  code: z.string().min(1).max(50),
  title: z.string().min(1).max(200),
  question: z.string().min(1),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  assigneeId: z.string().uuid().optional().nullable(),
  managerId: z.string().uuid().optional().nullable(),
  dueDate: z.string().optional().nullable(),
  linkedDocumentId: z.string().uuid().optional().nullable(),
  elementId: z.string().optional().nullable(),
});

// GET /projects/:projectId/rfis - List RFIs
rfiRouter.get('/', async (req: AuthRequest, res) => {
  try {
    const projectId = req.params.projectId as string;
    const { status, assigneeId, priority } = req.query;

    const where: Record<string, unknown> = { projectId };
    if (status) where.status = status;
    if (assigneeId) where.assigneeId = assigneeId;
    if (priority) where.priority = priority;

    const rfis = await prisma.rfi.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        creator: { select: { id: true, name: true, company: { select: { name: true } } } },
        assignee: { select: { id: true, name: true, company: { select: { name: true } } } },
        manager: { select: { id: true, name: true } },
        _count: { select: { comments: true } }
      }
    });

    res.json(rfis);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /projects/:projectId/rfis - Create RFI
rfiRouter.post('/', requirePermission('issue:create') as any, async (req: AuthRequest, res) => {
  try {
    const projectId = req.params.projectId as string;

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

    const parsed = createRfiSchema.safeParse(req.body);
    
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
      return;
    }

    const {
      code, title, question, priority, assigneeId, managerId, dueDate, linkedDocumentId, elementId
    } = parsed.data;

    // Check code uniqueness within project
    const existing = await prisma.rfi.findUnique({
      where: { projectId_code: { projectId, code } }
    });
    if (existing) {
      res.status(400).json({ error: 'RFI Code already exists in this project' });
      return;
    }

    const rfi = await prisma.rfi.create({
      data: {
        projectId,
        code,
        title,
        question,
        priority: (priority as IssuePriority) || 'MEDIUM',
        creatorId: req.user!.userId,
        assigneeId,
        managerId,
        dueDate: dueDate ? new Date(dueDate) : null,
        linkedDocumentId,
        elementId
      },
      include: {
        creator: { select: { id: true, name: true } },
        assignee: { select: { id: true, name: true } }
      }
    });

    auditService.logAction({
      userId: req.user!.userId,
      action: 'CREATE',
      entity: 'rfi',
      entityId: rfi.id,
      details: { code, title }
    });

    res.status(201).json(rfi);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// GET /projects/:projectId/rfis/:rfiId - Get RFI detail
rfiRouter.get('/:rfiId', async (req: AuthRequest, res) => {
  try {
    const rfi = await prisma.rfi.findUnique({
      where: { id: req.params.rfiId as string },
      include: {
        creator: { select: { id: true, name: true, email: true, company: { select: { name: true } } } },
        assignee: { select: { id: true, name: true, email: true, company: { select: { name: true } } } },
        manager: { select: { id: true, name: true } },
        linkedDocument: { select: { id: true, nameCode: true, fileName: true } },
        comments: {
          orderBy: { createdAt: 'asc' },
          include: { user: { select: { id: true, name: true, company: { select: { name: true } } } } }
        }
      }
    });

    if (!rfi) { res.status(404).json({ error: 'RFI not found' }); return; }
    // Ensure RFI belongs to the project
    if (rfi.projectId !== req.params.projectId) { res.status(403).json({ error: 'Forbidden' }); return; }

    res.json(rfi);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /projects/:projectId/rfis/:rfiId - Update RFI
rfiRouter.patch('/:rfiId', async (req: AuthRequest, res) => {
  try {
    const projectId = req.params.projectId as string;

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

    const id = req.params.rfiId as string;
    const { title, status, priority, assigneeId, managerId, dueDate } = req.body;

    const rfi = await prisma.rfi.update({
      where: { id },
      data: {
        ...(title && { title }),
        ...(status && { status: status as RfiStatus }),
        ...(priority && { priority: priority as IssuePriority }),
        ...(assigneeId !== undefined && { assigneeId }),
        ...(managerId !== undefined && { managerId }),
        ...(dueDate !== undefined && { dueDate: dueDate ? new Date(dueDate) : null })
      }
    });

    auditService.logAction({
      userId: req.user!.userId,
      action: 'UPDATE',
      entity: 'rfi',
      entityId: id,
      details: { status, priority }
    });

    res.json(rfi);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// POST /projects/:projectId/rfis/:rfiId/comments - Add comment
rfiRouter.post('/:rfiId/comments', async (req: AuthRequest, res) => {
  try {
    const rfiId = req.params.rfiId as string;
    const { content, isOfficialAnswer } = req.body;

    if (!content) { res.status(400).json({ error: 'Content is required' }); return; }

    const comment = await prisma.rfiComment.create({
      data: {
        rfiId,
        userId: req.user!.userId,
        content,
        isOfficialAnswer: !!isOfficialAnswer
      },
      include: {
        user: { select: { id: true, name: true, company: { select: { name: true } } } }
      }
    });

    if (isOfficialAnswer) {
      // Auto-update RFI status to ANSWERED
      await prisma.rfi.update({
        where: { id: rfiId },
        data: { status: 'ANSWERED' }
      });
    }

    res.status(201).json(comment);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});
