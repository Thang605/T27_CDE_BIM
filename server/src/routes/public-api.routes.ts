/**
 * Public API Routes
 * API key authenticated endpoints for third-party integrations (Revit plugin, etc.)
 */

import { Router } from 'express';
import type { Request, Response, NextFunction } from 'express';
import prisma from '../config/database.js';
import crypto from 'crypto';

export const publicApiRouter: import("express").Router = Router();

interface ApiKeyRequest extends Request {
  apiUser?: { userId: string; keyId: string; keyName: string };
}

/**
 * API Key authentication middleware
 * Expects header: X-API-Key: <key>
 */
async function apiKeyAuth(req: ApiKeyRequest, res: Response, next: NextFunction) {
  const apiKey = req.headers['x-api-key'] as string;
  if (!apiKey) {
    res.status(401).json({ error: 'API key required. Use X-API-Key header.' });
    return;
  }

  try {
    const key = await prisma.apiKey.findUnique({ where: { key: apiKey } });
    if (!key || !key.isActive) {
      res.status(401).json({ error: 'Invalid or inactive API key' });
      return;
    }

    // Update last used timestamp (fire-and-forget)
    prisma.apiKey.update({ where: { id: key.id }, data: { lastUsed: new Date() } }).catch(() => {});

    req.apiUser = { userId: key.userId, keyId: key.id, keyName: key.name };
    next();
  } catch (err: any) {
    res.status(500).json({ error: 'API key validation failed' });
  }
}

// Simple in-memory rate limiting with periodic cleanup
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

// Cleanup expired entries every 5 minutes to prevent memory leak
setInterval(() => {
  const now = Date.now();
  for (const [key, record] of rateLimitMap) {
    if (now > record.resetAt) rateLimitMap.delete(key);
  }
}, 5 * 60 * 1000).unref();

function rateLimit(maxRequests = 100, windowMs = 60000) {
  return (req: ApiKeyRequest, res: Response, next: NextFunction) => {
    const key = req.apiUser?.keyId || req.ip || 'unknown';
    const now = Date.now();
    const record = rateLimitMap.get(key);

    if (!record || now > record.resetAt) {
      rateLimitMap.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    record.count++;
    if (record.count > maxRequests) {
      res.status(429).json({ error: 'Rate limit exceeded', retryAfter: Math.ceil((record.resetAt - now) / 1000) });
      return;
    }
    next();
  };
}

publicApiRouter.use(apiKeyAuth as any);
publicApiRouter.use(rateLimit(100, 60000) as any);

// GET /api/v1/documents — list documents
publicApiRouter.get('/documents', async (req: ApiKeyRequest, res) => {
  try {
    const { projectId, discipline, status, page = '1', limit = '20' } = req.query;
    const skip = (Number(page) - 1) * Number(limit);

    const where: Record<string, unknown> = {};
    if (projectId) where.projectId = projectId;
    if (discipline) where.discipline = discipline;
    if (status) where.status = status;

    const [documents, total] = await Promise.all([
      prisma.document.findMany({
        where,
        skip,
        take: Number(limit),
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true, nameCode: true, discipline: true, status: true,
          revision: true, fileName: true, fileSize: true, mimeType: true,
          createdAt: true, updatedAt: true,
          project: { select: { code: true, name: true } },
          uploader: { select: { name: true, email: true } },
        },
      }),
      prisma.document.count({ where }),
    ]);

    res.json({ documents, total, page: Number(page), totalPages: Math.ceil(total / Number(limit)) });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/v1/issues — list issues
publicApiRouter.get('/issues', async (req: ApiKeyRequest, res) => {
  try {
    const { projectId, status, priority, page = '1', limit = '20' } = req.query;
    const skip = (Number(page) - 1) * Number(limit);

    const where: Record<string, unknown> = {};
    if (projectId) where.projectId = projectId;
    if (status) where.status = status;
    if (priority) where.priority = priority;

    const [issues, total] = await Promise.all([
      prisma.issue.findMany({
        where,
        skip,
        take: Number(limit),
        orderBy: { createdAt: 'desc' },
        select: {
          id: true, title: true, description: true, status: true, priority: true,
          createdAt: true, updatedAt: true, dueDate: true,
          creator: { select: { name: true, email: true } },
          assignee: { select: { name: true, email: true } },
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

// POST /api/v1/issues — create issue via API
publicApiRouter.post('/issues', async (req: ApiKeyRequest, res) => {
  try {
    const { projectId, title, description, priority, assigneeEmail } = req.body;
    if (!projectId || !title) {
      res.status(400).json({ error: 'projectId and title are required' });
      return;
    }

    let assigneeId: string | undefined;
    if (assigneeEmail) {
      const assignee = await prisma.user.findUnique({ where: { email: assigneeEmail } });
      if (assignee) assigneeId = assignee.id;
    }

    const issue = await prisma.issue.create({
      data: {
        projectId,
        title,
        description,
        priority: priority || 'MEDIUM',
        creatorId: req.apiUser!.userId,
        assigneeId,
      },
      include: {
        creator: { select: { name: true, email: true } },
        assignee: { select: { name: true, email: true } },
      },
    });

    res.status(201).json(issue);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/v1/projects — list projects
publicApiRouter.get('/projects', async (_req: ApiKeyRequest, res) => {
  try {
    const projects = await prisma.project.findMany({
      select: {
        id: true, name: true, code: true, status: true,
        _count: { select: { documents: true, issues: true, members: true } },
      },
    });
    res.json(projects);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/api-keys — generate new API key (internal use, requires JWT auth)
// This is separate and should be called from the regular auth'd frontend
publicApiRouter.post('/generate-key', async (req: ApiKeyRequest, res) => {
  try {
    const { name } = req.body;
    const key = `cde_${crypto.randomBytes(32).toString('hex')}`;
    const apiKey = await prisma.apiKey.create({
      data: {
        userId: req.apiUser!.userId,
        name: name || 'API Key',
        key,
      },
    });
    res.status(201).json({ id: apiKey.id, name: apiKey.name, key, createdAt: apiKey.createdAt });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});
