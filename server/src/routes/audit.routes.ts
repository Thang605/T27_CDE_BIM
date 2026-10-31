/**
 * Audit Log Routes
 * GET /api/audit-logs — list with filters (ADMIN/BIM_MANAGER only)
 */

import { Router } from 'express';
import { authMiddleware, requirePermission, type AuthRequest } from '../middleware/auth.middleware.js';
import { auditService } from '../services/audit.service.js';

export const auditRouter: import("express").Router = Router();
auditRouter.use(authMiddleware as any);

// GET /api/audit-logs — list audit logs with filters
auditRouter.get('/', requirePermission('system:settings') as any, async (req: AuthRequest, res) => {
  try {
    const { entity, action, userId, fromDate, toDate, page, limit } = req.query;
    const data = await auditService.getLogs({
      entity: entity as string,
      action: action as string,
      userId: userId as string,
      fromDate: fromDate as string,
      toDate: toDate as string,
      page: Number(page) || 1,
      limit: Number(limit) || 50,
    });
    res.json(data);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});
