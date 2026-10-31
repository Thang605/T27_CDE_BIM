/**
 * Notification Routes
 * GET /api/notifications — list for current user
 * GET /api/notifications/unread-count — count badge
 * PATCH /api/notifications/:id/read — mark one as read
 * PATCH /api/notifications/read-all — mark all as read
 */

import { Router } from 'express';
import { authMiddleware, type AuthRequest } from '../middleware/auth.middleware.js';
import { notificationService } from '../services/notification.service.js';

export const notificationRouter: import("express").Router = Router();
notificationRouter.use(authMiddleware as any);

// GET /api/notifications — list notifications
notificationRouter.get('/', async (req: AuthRequest, res) => {
  try {
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 20;
    const data = await notificationService.getForUser(req.user!.userId, page, limit);
    res.json(data);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/notifications/unread-count
notificationRouter.get('/unread-count', async (req: AuthRequest, res) => {
  try {
    const count = await notificationService.getUnreadCount(req.user!.userId);
    res.json({ count });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/notifications/read-all
notificationRouter.patch('/read-all', async (req: AuthRequest, res) => {
  try {
    await notificationService.markAllRead(req.user!.userId);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/notifications/:id/read
notificationRouter.patch('/:id/read', async (req: AuthRequest, res) => {
  try {
    await notificationService.markRead(req.params.id as string, req.user!.userId);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});
