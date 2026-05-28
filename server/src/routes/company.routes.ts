import { Router } from 'express';
import { authMiddleware, requirePermission, type AuthRequest } from '../middleware/auth.middleware.js';
import prisma from '../config/database.js';
import { z } from 'zod';

export const companyRouter = Router();
companyRouter.use(authMiddleware as any);

// GET /api/companies
companyRouter.get('/', async (req: AuthRequest, res) => {
  try {
    const companies = await prisma.company.findMany({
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
    // Check if company has projects
    const projectCount = await prisma.project.count({ where: { companyId: req.params.id as string } });
    if (projectCount > 0) {
      res.status(400).json({ error: 'Không thể xóa đơn vị đang sở hữu dự án' });
      return;
    }
    
    // Check if company has users
    const userCount = await prisma.user.count({ where: { companyId: req.params.id as string } });
    if (userCount > 0) {
      res.status(400).json({ error: 'Không thể xóa đơn vị đang có thành viên trực thuộc' });
      return;
    }

    await prisma.company.delete({ where: { id: req.params.id as string } });
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});
