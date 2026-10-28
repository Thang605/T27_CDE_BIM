import { Router } from 'express';
import { authMiddleware, requirePermission, type AuthRequest } from '../middleware/auth.middleware.js';
import prisma from '../config/database.js';
import { z } from 'zod';

export const companyRouter = Router();
companyRouter.use(authMiddleware as any);

// GET /api/companies
companyRouter.get('/', async (req: AuthRequest, res) => {
  try {
    // Add upper bound limit to prevent unbounded queries, but return directly as an array.
    const companies = await prisma.company.findMany({
      take: 100, // Safe upper bound limit
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { projects: true, users: true } },
      },
    });
    res.json(companies);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

const createCompanySchema = z.object({
  name: z.string().min(1).max(200),
  logoUrl: z.string().url().optional().nullable(),
});

// POST /api/companies (Admin only)
companyRouter.post('/', requirePermission('system:settings') as any, async (req: AuthRequest, res) => {
  try {
    const parsed = createCompanySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
      return;
    }

    const company = await prisma.company.create({
      data: {
        name: parsed.data.name,
        logoUrl: parsed.data.logoUrl || null,
      },
    });

    res.status(201).json(company);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE /api/companies/:id
companyRouter.delete('/:id', requirePermission('system:settings') as any, async (req: AuthRequest, res) => {
  try {
    const companyId = req.params.id as string;

    // Check if company is the default/system admin company (safety check to avoid deleting admin company)
    const adminUser = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
    if (adminUser && adminUser.companyId === companyId) {
      res.status(400).json({ error: 'Không thể xóa đơn vị chủ quản của tài khoản Quản trị hệ thống (Admin)' });
      return;
    }

    // 1. Delete all ProjectCompany links
    await prisma.projectCompany.deleteMany({ where: { companyId } });

    // 2. Unlink users by setting companyId to null
    await prisma.user.updateMany({
      where: { companyId },
      data: { companyId: null }
    });

    // 3. Delete projects owned by this company
    const projects = await prisma.project.findMany({ where: { companyId }, select: { id: true } });
    const projectIds = projects.map(p => p.id);

    if (projectIds.length > 0) {
      await prisma.projectMember.deleteMany({ where: { projectId: { in: projectIds } } });
      await prisma.projectCompany.deleteMany({ where: { projectId: { in: projectIds } } });
      await prisma.zone.deleteMany({ where: { projectId: { in: projectIds } } });
      
      // Cascade delete documents
      await prisma.documentVersion.deleteMany({ where: { document: { projectId: { in: projectIds } } } });
      await prisma.document.deleteMany({ where: { projectId: { in: projectIds } } });
      
      // Cascade delete issues
      await prisma.comment.deleteMany({ where: { issue: { projectId: { in: projectIds } } } });
      await prisma.issue.deleteMany({ where: { projectId: { in: projectIds } } });
      
      // Cascade delete RFIs
      await prisma.rfiComment.deleteMany({ where: { rfi: { projectId: { in: projectIds } } } });
      await prisma.rfi.deleteMany({ where: { projectId: { in: projectIds } } });
      
      await prisma.project.deleteMany({ where: { id: { in: projectIds } } });
    }

    // 4. Finally delete the company
    await prisma.company.delete({ where: { id: companyId } });
    
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});
