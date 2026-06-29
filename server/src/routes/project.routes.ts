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
import { googleDriveService } from '../services/google-drive.service.js';

// Helper function to check if user is ADMIN or BIM_MANAGER of the project
async function checkProjectAdminOrBimManager(userId: string, userRole: string, projectId: string): Promise<boolean> {
  if (userRole === 'ADMIN') return true;
  const member = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } }
  });
  return member?.role === 'BIM_MANAGER';
}

export const projectRouter = Router();
projectRouter.use(authMiddleware as any);

// Mount sub-routers
projectRouter.use('/:projectId/rfis', rfiRouter);

// GET /api/projects — list projects with counts
projectRouter.get('/', async (req: AuthRequest, res) => {
  try {
    const whereClause = req.user!.role === 'ADMIN' ? {} : {
      members: { some: { userId: req.user!.userId } }
    };

    const projects = await prisma.project.findMany({
      where: whereClause,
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
          include: { user: { select: { id: true, name: true, email: true, role: true, companyId: true, company: { select: { id: true, name: true, logoUrl: true } } } } },
        },
        _count: { select: { documents: true, issues: true, members: true, zones: true } },
      },
    });
    if (!project) { res.status(404).json({ error: 'Project not found' }); return; }

    if (req.user!.role !== 'ADMIN' && req.user!.role !== 'BIM_MANAGER') {
      const isMember = project.members.some(m => m.userId === req.user!.userId);
      if (!isMember) {
        res.status(403).json({ error: 'Access denied: You are not a member of this project' });
        return;
      }
    }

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
  mapEasting: z.preprocess((val) => (val === '' || val === null || val === undefined) ? null : Number(val), z.number().nullable()).optional(),
  mapNorthing: z.preprocess((val) => (val === '' || val === null || val === undefined) ? null : Number(val), z.number().nullable()).optional(),
  mapHeight: z.preprocess((val) => (val === '' || val === null || val === undefined) ? null : Number(val), z.number().nullable()).optional(),
  mapCrs: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
});

const updateProjectSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().optional().nullable(),
  status: z.enum(['ACTIVE', 'ARCHIVED', 'COMPLETED']).optional(),
  latitude: z.preprocess((val) => (val === '' || val === null || val === undefined) ? null : Number(val), z.number().min(-90).max(90).nullable()).optional(),
  longitude: z.preprocess((val) => (val === '' || val === null || val === undefined) ? null : Number(val), z.number().min(-180).max(180).nullable()).optional(),
  mapEasting: z.preprocess((val) => (val === '' || val === null || val === undefined) ? null : Number(val), z.number().nullable()).optional(),
  mapNorthing: z.preprocess((val) => (val === '' || val === null || val === undefined) ? null : Number(val), z.number().nullable()).optional(),
  mapHeight: z.preprocess((val) => (val === '' || val === null || val === undefined) ? null : Number(val), z.number().nullable()).optional(),
  mapCrs: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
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

    let driveRootId: string | null = null;
    if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.GOOGLE_REFRESH_TOKEN && process.env.GOOGLE_SHARED_DRIVE_ID) {
      try {
        const folders = await googleDriveService.setupProjectFolders(parsed.data.name, process.env.GOOGLE_SHARED_DRIVE_ID);
        driveRootId = folders.projectFolderId || null;
        console.log(`[Project] Google Drive folders configured successfully. Root folder ID: ${driveRootId}`);
      } catch (err: any) {
        console.error('[Project] Failed to setup Google Drive folders:', err.message);
      }
    }

    const project = await prisma.project.create({
      data: {
        name: parsed.data.name,
        code: parsed.data.code,
        description: parsed.data.description,
        companyId,
        latitude: parsed.data.latitude,
        longitude: parsed.data.longitude,
        driveRootId,
        mapEasting: parsed.data.mapEasting,
        mapNorthing: parsed.data.mapNorthing,
        mapHeight: parsed.data.mapHeight,
        mapCrs: parsed.data.mapCrs,
        address: parsed.data.address,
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

    const { name, description, status, latitude, longitude, mapEasting, mapNorthing, mapHeight, mapCrs, address } = parsed.data;
    const project = await prisma.project.update({
      where: { id: req.params.id as string },
      data: {
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description }),
        ...(status !== undefined && { status }),
        ...(latitude !== undefined && { latitude }),
        ...(longitude !== undefined && { longitude }),
        ...(mapEasting !== undefined && { mapEasting }),
        ...(mapNorthing !== undefined && { mapNorthing }),
        ...(mapHeight !== undefined && { mapHeight }),
        ...(mapCrs !== undefined && { mapCrs }),
        ...(address !== undefined && { address }),
      },
    });

    await auditService.logAction({
      userId: req.user!.userId,
      action: 'UPDATE',
      entity: 'project',
      entityId: project.id,
      details: { name, status, latitude, longitude, mapEasting, mapNorthing, mapHeight, mapCrs, address },
    });

    res.json(project);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE /api/projects/:id — delete project (ADMIN only)
// Safety: prevent deletion if project has documents or open issues/RFIs
projectRouter.delete('/:id', requirePermission('system:settings') as any, async (req: AuthRequest, res) => {
  try {
    const projectId = req.params.id as string;

    // Check for dependent data before deleting (only documents, open issues, or open RFIs block deletion)
    const [docCount, openIssueCount, openRfiCount] = await Promise.all([
      prisma.document.count({ where: { projectId } }),
      prisma.issue.count({ where: { projectId, NOT: { status: 'CLOSED' } } }),
      prisma.rfi.count({ where: { projectId, NOT: { status: 'CLOSED' } } }),
    ]);

    if (docCount > 0 || openIssueCount > 0 || openRfiCount > 0) {
      res.status(400).json({
        error: `Không thể xóa dự án có ${docCount} tài liệu, ${openIssueCount} issues chưa đóng và ${openRfiCount} RFIs chưa đóng. Hãy đóng hoặc xóa dữ liệu trước.`,
        documents: docCount,
        issues: openIssueCount,
        rfis: openRfiCount,
      });
      return;
    }

    // Transactional cleanup of all project-related entities (closed issues, closed RFIs, members, zones, etc.)
    await prisma.$transaction([
      prisma.comment.deleteMany({ where: { issue: { projectId } } }),
      prisma.issue.deleteMany({ where: { projectId } }),
      prisma.rfiComment.deleteMany({ where: { rfi: { projectId } } }),
      prisma.rfi.deleteMany({ where: { projectId } }),
      prisma.approvalRule.deleteMany({ where: { projectId } }),
      prisma.projectMember.deleteMany({ where: { projectId } }),
      prisma.projectCompany.deleteMany({ where: { projectId } }),
      prisma.zone.deleteMany({ where: { projectId } }),
      prisma.project.delete({ where: { id: projectId } }),
    ]);

    auditService.logAction({ userId: req.user!.userId, action: 'DELETE', entity: 'project', entityId: projectId });
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/projects/:id/members — add member
projectRouter.post('/:id/members', requirePermission('project:edit') as any, async (req: AuthRequest, res) => {
  try {
    const hasAccess = await checkProjectAdminOrBimManager(req.user!.userId, req.user!.role, req.params.id as string);
    if (!hasAccess) {
      res.status(403).json({ error: 'Chỉ Admin hoặc BIM Manager của dự án mới có quyền thực hiện hành động này.' });
      return;
    }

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
        // Automatically add company to project as GUEST/CONSULTANT
        await prisma.projectCompany.create({
          data: {
            projectId: req.params.id as string,
            companyId: user.companyId,
            role: 'CONSULTANT'
          }
        });
      }
    }

    const adder = await prisma.user.findUnique({ where: { id: req.user!.userId } });
    const addedByName = adder?.name || 'Hệ thống';

    const member = await prisma.projectMember.create({
      data: {
        projectId: req.params.id as string,
        userId,
        role: role || 'ENGINEER',
        addedByName,
      },
      include: { user: { select: { id: true, name: true, email: true, role: true, company: { select: { name: true } } } } },
    });
    res.status(201).json(member);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE /api/projects/:id/members/:userId — remove member
projectRouter.delete('/:id/members/:userId', requirePermission('project:edit') as any, async (req: AuthRequest, res) => {
  try {
    const hasAccess = await checkProjectAdminOrBimManager(req.user!.userId, req.user!.role, req.params.id as string);
    if (!hasAccess) {
      res.status(403).json({ error: 'Chỉ Admin hoặc BIM Manager của dự án mới có quyền thực hiện hành động này.' });
      return;
    }

    await prisma.projectMember.deleteMany({
      where: { projectId: req.params.id as string, userId: req.params.userId as string },
    });
    res.json({ removed: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// PATCH /api/projects/:id/members/:userId — update member role
projectRouter.patch('/:id/members/:userId', requirePermission('project:edit') as any, async (req: AuthRequest, res) => {
  try {
    const hasAccess = await checkProjectAdminOrBimManager(req.user!.userId, req.user!.role, req.params.id as string);
    if (!hasAccess) {
      res.status(403).json({ error: 'Chỉ Admin hoặc BIM Manager của dự án mới có quyền thực hiện hành động này.' });
      return;
    }

    const { role } = req.body;
    if (!role) { res.status(400).json({ error: 'role is required' }); return; }

    const updatedMember = await prisma.projectMember.update({
      where: {
        projectId_userId: {
          projectId: req.params.id as string,
          userId: req.params.userId as string
        }
      },
      data: { role },
      include: { user: { select: { id: true, name: true, email: true, role: true, company: { select: { name: true } } } } },
    });
    res.json(updatedMember);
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
    const hasAccess = await checkProjectAdminOrBimManager(req.user!.userId, req.user!.role, req.params.id as string);
    if (!hasAccess) {
      res.status(403).json({ error: 'Chỉ Admin hoặc BIM Manager của dự án mới có quyền thực hiện hành động này.' });
      return;
    }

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
    const hasAccess = await checkProjectAdminOrBimManager(req.user!.userId, req.user!.role, req.params.id as string);
    if (!hasAccess) {
      res.status(403).json({ error: 'Chỉ Admin hoặc BIM Manager của dự án mới có quyền thực hiện hành động này.' });
      return;
    }

    await prisma.projectCompany.deleteMany({
      where: { projectId: req.params.id as string, companyId: req.params.companyId as string },
    });
    res.json({ removed: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/projects/:id/approval-rules — List project approval rules
projectRouter.get('/:id/approval-rules', async (req: AuthRequest, res) => {
  try {
    const rules = await prisma.approvalRule.findMany({
      where: { projectId: req.params.id as string },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
    res.json(rules);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/projects/:id/approval-rules — Upsert an approval rule
projectRouter.post('/:id/approval-rules', requirePermission('project:edit') as any, async (req: AuthRequest, res) => {
  try {
    const { discipline, role, userId } = req.body;
    if (!discipline) {
      res.status(400).json({ error: 'discipline is required' });
      return;
    }

    const projectId = req.params.id as string;

    const rule = await prisma.approvalRule.upsert({
      where: {
        projectId_discipline: {
          projectId,
          discipline
        }
      },
      update: {
        role: role || 'BIM_MANAGER',
        userId: userId || null
      },
      create: {
        projectId,
        discipline,
        role: role || 'BIM_MANAGER',
        userId: userId || null
      },
      include: { user: { select: { id: true, name: true, email: true } } }
    });

    res.status(200).json(rule);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE /api/projects/:id/approval-rules/:discipline — Delete an approval rule
projectRouter.delete('/:id/approval-rules/:discipline', requirePermission('project:edit') as any, async (req: AuthRequest, res) => {
  try {
    const projectId = req.params.id as string;
    const discipline = req.params.discipline as string;

    await prisma.approvalRule.delete({
      where: {
        projectId_discipline: {
          projectId,
          discipline
        }
      }
    });

    res.json({ deleted: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

