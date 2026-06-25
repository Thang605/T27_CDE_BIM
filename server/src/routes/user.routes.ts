import { Router } from 'express';
import { authMiddleware, requirePermission, type AuthRequest } from '../middleware/auth.middleware.js';
import prisma from '../config/database.js';
import { z } from 'zod';
import { auditService } from '../services/audit.service.js';

export const userRouter = Router();
userRouter.use(authMiddleware as any);

// GET /api/users — List all users (BIM_MANAGER+ can view, filter by companyId)
userRouter.get('/', requirePermission('user:read') as any, async (req: AuthRequest, res) => {
  try {
    const { companyId, role, isActive } = req.query;
    const where: Record<string, unknown> = {};
    if (companyId) where.companyId = companyId;
    if (role) where.role = role;
    if (isActive !== undefined) where.isActive = isActive === 'true';

    const users = await prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true, email: true, name: true, role: true,
        companyId: true, isActive: true, createdAt: true, avatarUrl: true,
        company: { select: { id: true, name: true } },
        _count: { select: { projectMembers: true } },
      },
    });

    res.json(users);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

const createUserSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(200),
  password: z.string().min(6).optional(), // defaults to Abc@1234
  role: z.enum(['ADMIN', 'BIM_MANAGER', 'ENGINEER', 'VIEWER']).optional(),
  companyId: z.string().uuid({ message: 'companyId is required and must be a valid UUID' }),
});

// POST /api/users — Admin creates a user account
userRouter.post('/', requirePermission('user:manage') as any, async (req: AuthRequest, res) => {
  try {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
      return;
    }

    const { email, name, role, companyId } = parsed.data;
    const password = parsed.data.password || 'Abc@1234';

    // Check duplicate email
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      if (!existing.isActive) {
        res.status(400).json({ error: 'Email này thuộc về một tài khoản đã bị xoá. Vui lòng tìm trong danh sách và Cập nhật lại trạng thái thành Đang hoạt động thay vì tạo mới.' });
      } else {
        res.status(400).json({ error: 'Email đã tồn tại trên hệ thống' });
      }
      return;
    }

    const bcrypt = await import('bcryptjs');
    const hashFn = bcrypt.hash || (bcrypt.default && bcrypt.default.hash);
    const passwordHash = await hashFn(password, 10);

    const user = await prisma.user.create({
      data: {
        email, name, passwordHash,
        role: (role as any) || 'ENGINEER',
        companyId: companyId || null,
      },
      select: {
        id: true, email: true, name: true, role: true,
        companyId: true, isActive: true, createdAt: true,
        company: { select: { id: true, name: true } },
      },
    });

    auditService.logAction({
      userId: req.user!.userId,
      action: 'CREATE',
      entity: 'user',
      entityId: user.id,
      details: { email, name, role: role || 'ENGINEER' },
    });

    res.status(201).json(user);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// PATCH /api/users/:id — Admin updates user (role, company, active status)
userRouter.patch('/:id', requirePermission('user:manage') as any, async (req: AuthRequest, res) => {
  try {
    const { name, role, companyId, isActive } = req.body;

    const user = await prisma.user.update({
      where: { id: req.params.id as string },
      data: {
        ...(name && { name }),
        ...(role && { role }),
        ...(companyId !== undefined && { companyId: companyId || null }),
        ...(isActive !== undefined && { isActive }),
      },
      select: {
        id: true, email: true, name: true, role: true,
        companyId: true, isActive: true, createdAt: true,
        company: { select: { id: true, name: true } },
      },
    });

    auditService.logAction({
      userId: req.user!.userId,
      action: 'UPDATE',
      entity: 'user',
      entityId: user.id,
      details: { role, companyId, isActive },
    });

    res.json(user);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE /api/users/:id — Deactivate user (soft delete)
userRouter.delete('/:id', requirePermission('user:manage') as any, async (req: AuthRequest, res) => {
  try {
    // Prevent self-delete
    if (req.params.id === req.user!.userId) {
      res.status(400).json({ error: 'Cannot deactivate your own account' });
      return;
    }

    await prisma.user.update({
      where: { id: req.params.id as string },
      data: { isActive: false },
    });

    auditService.logAction({
      userId: req.user!.userId,
      action: 'DELETE',
      entity: 'user',
      entityId: req.params.id as string,
      details: { action: 'deactivated' },
    });

    res.json({ deactivated: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

const changePasswordSchema = z.object({
  oldPassword: z.string().min(1, { message: 'Mật khẩu cũ không được để trống' }),
  newPassword: z.string().min(6, { message: 'Mật khẩu mới phải có tối thiểu 6 ký tự' }),
});

// POST /api/users/change-password — User changes their own password
userRouter.post('/change-password', async (req: AuthRequest, res) => {
  try {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dữ liệu không hợp lệ' });
      return;
    }

    const { oldPassword, newPassword } = parsed.data;
    const userId = req.user!.userId;

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      res.status(404).json({ error: 'Người dùng không tồn tại' });
      return;
    }

    const bcrypt = await import('bcryptjs');
    const hashFn = bcrypt.hash || (bcrypt.default && bcrypt.default.hash);
    const compareFn = bcrypt.compare || (bcrypt.default && bcrypt.default.compare);

    const valid = await compareFn(oldPassword, user.passwordHash);
    if (!valid) {
      res.status(400).json({ error: 'Mật khẩu cũ không chính xác' });
      return;
    }

    const newPasswordHash = await hashFn(newPassword, 10);

    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash: newPasswordHash },
    });

    auditService.logAction({
      userId: userId,
      action: 'UPDATE',
      entity: 'user',
      entityId: userId,
      details: { action: 'change-password' },
    });

    res.json({ message: 'Đổi mật khẩu thành công' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

