/**
 * Project Routes — Multi-project management (Phase 3.13)
 * Full CRUD + member management
 */

import { Router } from 'express';
import { authMiddleware, requirePermission, type AuthRequest } from '../middleware/auth.middleware.js';
import prisma from '../config/database.js';
import { auditService } from '../services/audit.service.js';
import { z } from 'zod';

import { rfiRouter } from './rfi.routes.js';

export const projectRouter: import("express").Router = Router();
projectRouter.use(authMiddleware as any);

// Mount sub-routers
projectRouter.use('/:projectId/rfis', rfiRouter);

// GET /api/projects — list projects with counts
projectRouter.get('/', async (req: AuthRequest, res) => {
  try {
    const projects = await prisma.project.findMany({
      orderBy: { updatedAt: 'desc' },
      include: {
        company: { select: { name: true } },
        _count: { select: { documents: true, issues: true, members: true } },
      },
    });
    res.json(projects);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/projects/:id — single project detail
projectRouter.get('/:id', async (req: AuthRequest, res) => {
  try {
    const project = await prisma.project.findUnique({
      where: { id: req.params.id as string },
      include: {
        company: { select: { id: true, name: true } },
        participatingCompanies: { include: { company: { select: { id: true, name: true, logoUrl: true } } } },
        members: {
          include: { user: { select: { id: true, name: true, email: true, role: true, company: { select: { name: true } } } } },
        },
        _count: { select: { documents: true, issues: true, members: true, zones: true } },
      },
    });
    if (!project) { res.status(404).json({ error: 'Project not found' }); return; }
    res.json(project);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

const createProjectSchema = z.object({
  name: z.string().min(1).max(200),
  code: z.string().min(2).max(20).regex(/^[A-Z0-9_]+$/, 'Code must be uppercase alphanumeric and underscores'),
  description: z.string().optional(),
  companyId: z.string().uuid(),
  latitude: z.preprocess((val) => (val === '' || val === null || val === undefined) ? null : Number(val), z.number().min(-90).max(90).nullable()).optional(),
  longitude: z.preprocess((val) => (val === '' || val === null || val === undefined) ? null : Number(val), z.number().min(-180).max(180).nullable()).optional(),
});

const updateProjectSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().optional().nullable(),
  status: z.enum(['ACTIVE', 'ARCHIVED', 'COMPLETED']).optional(),
  latitude: z.preprocess((val) => (val === '' || val === null || val === undefined) ? null : Number(val), z.number().min(-90).max(90).nullable()).optional(),
  longitude: z.preprocess((val) => (val === '' || val === null || val === undefined) ? null : Number(val), z.number().min(-180).max(180).nullable()).optional(),
});

// POST /api/projects — create project
projectRouter.post('/', requirePermission('project:create') as any, async (req: AuthRequest, res) => {
  try {
    const parsed = createProjectSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
      return;
    }

    let { companyId } = parsed.data;
    if (!companyId) {
      res.status(400).json({ error: 'companyId is required' });
      return;
    }

    const project = await prisma.project.create({
      data: {
        name: parsed.data.name,
        code: parsed.data.code,
        description: parsed.data.description,
        companyId,
        latitude: parsed.data.latitude,
        longitude: parsed.data.longitude,
      },
    });

    // Auto-add creator as member
    await prisma.projectMember.create({
      data: { projectId: project.id, userId: req.user!.userId, role: req.user!.role },
    });

    auditService.logProjectCreate(req.user!.userId, project.id, parsed.data.name);
    res.status(201).json(project);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// PATCH /api/projects/:id — update project
projectRouter.patch('/:id', requirePermission('project:edit') as any, async (req: AuthRequest, res) => {
  try {
    const parsed = updateProjectSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
      return;
    }

    const { name, description, status, latitude, longitude } = parsed.data;
    const project = await prisma.project.update({
      where: { id: req.params.id as string },
      data: {
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description }),
        ...(status !== undefined && { status }),
        ...(latitude !== undefined && { latitude }),
        ...(longitude !== undefined && { longitude }),
      },
    });

    await auditService.logAction({
      userId: req.user!.userId,
      action: 'UPDATE',
      entity: 'project',
      entityId: project.id,
      details: { name, status, latitude, longitude },
    });

    res.json(project);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE /api/projects/:id — delete project (ADMIN only)
// Safety: prevent deletion if project has documents or issues
projectRouter.delete('/:id', requirePermission('system:settings') as any, async (req: AuthRequest, res) => {
  try {
    const projectId = req.params.id as string;

    // Check for dependent data before deleting
    const [docCount, issueCount, rfiCount] = await Promise.all([
      prisma.document.count({ where: { projectId } }),
      prisma.issue.count({ where: { projectId } }),
      prisma.rfi.count({ where: { projectId } }),
    ]);

    if (docCount > 0 || issueCount > 0 || rfiCount > 0) {
      res.status(400).json({
        error: `Không thể xóa dự án có ${docCount} tài liệu, ${issueCount} issues và ${rfiCount} RFIs. Hãy xóa hoặc chuyển dữ liệu trước.`,
        documents: docCount,
        issues: issueCount,
        rfis: rfiCount,
      });
      return;
    }

    await prisma.project.delete({ where: { id: projectId } });
    auditService.logAction({ userId: req.user!.userId, action: 'DELETE', entity: 'project', entityId: projectId });
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/projects/:id/members — add member
projectRouter.post('/:id/members', requirePermission('project:edit') as any, async (req: AuthRequest, res) => {
  try {
    const { userId, role } = req.body;
    if (!userId) { res.status(400).json({ error: 'userId is required' }); return; }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) { res.status(404).json({ error: 'User not found' }); return; }

    if (user.companyId) {
      const project = await prisma.project.findUnique({ where: { id: req.params.id as string } });
      const isHost = project?.companyId === user.companyId;
      const isGuest = await prisma.projectCompany.findUnique({
        where: { projectId_companyId: { projectId: req.params.id as string, companyId: user.companyId } }
      });
      if (!isHost && !isGuest) {
        res.status(403).json({ error: 'Công ty của người dùng chưa tham gia dự án này. Vui lòng thêm công ty vào tab Đối tác trước.' });
        return;
      }
    }

    const member = await prisma.projectMember.create({
      data: {
        projectId: req.params.id as string,
        userId,
        role: role || 'ENGINEER',
      },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
    res.status(201).json(member);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE /api/projects/:id/members/:userId — remove member
projectRouter.delete('/:id/members/:userId', requirePermission('project:edit') as any, async (req: AuthRequest, res) => {
  try {
    await prisma.projectMember.deleteMany({
      where: { projectId: req.params.id as string, userId: req.params.userId as string },
    });
    res.json({ removed: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/projects/:id/stats — project statistics
projectRouter.get('/:id/stats', async (req: AuthRequest, res) => {
  try {
    const projectId = req.params.id as string;
    const [docCount, issueCount, memberCount, byStatus, byDiscipline] = await Promise.all([
      prisma.document.count({ where: { projectId } }),
      prisma.issue.count({ where: { projectId, status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
      prisma.projectMember.count({ where: { projectId } }),
      prisma.document.groupBy({ by: ['status'], where: { projectId }, _count: { id: true } }),
      prisma.document.groupBy({ by: ['discipline'], where: { projectId }, _count: { id: true } }),
    ]);
    res.json({
      documents: docCount,
      openIssues: issueCount,
      members: memberCount,
      byStatus: byStatus.map(s => ({ status: s.status, count: s._count.id })),
      byDiscipline: byDiscipline.map(d => ({ discipline: d.discipline, count: d._count.id })),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/projects/:id/companies — list participating companies
projectRouter.get('/:id/companies', async (req: AuthRequest, res) => {
  try {
    const companies = await prisma.projectCompany.findMany({
      where: { projectId: req.params.id as string },
      include: { company: true },
    });
    res.json(companies);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/projects/:id/companies — add participating company
projectRouter.post('/:id/companies', requirePermission('project:edit') as any, async (req: AuthRequest, res) => {
  try {
    const { companyId, role } = req.body;
    if (!companyId) { res.status(400).json({ error: 'companyId is required' }); return; }

    const pc = await prisma.projectCompany.create({
      data: {
        projectId: req.params.id as string,
        companyId,
        role: role || 'CONTRACTOR',
      },
      include: { company: true },
    });
    res.status(201).json(pc);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE /api/projects/:id/companies/:companyId — remove participating company
projectRouter.delete('/:id/companies/:companyId', requirePermission('project:edit') as any, async (req: AuthRequest, res) => {
  try {
    await prisma.projectCompany.deleteMany({
      where: { projectId: req.params.id as string, companyId: req.params.companyId as string },
    });
    res.json({ removed: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});
