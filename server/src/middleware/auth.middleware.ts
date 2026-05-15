import type { Request, Response, NextFunction } from 'express';
import { authService } from '../services/auth.service.js';
import type { UserRole } from '@prisma/client';
import { hasPermission, type Permission } from '../config/rbac.js';
import prisma from '../config/database.js';

export interface AuthRequest extends Request {
  user?: {
    userId: string;
    email: string;
    role: UserRole;
  };
}

// Cache the dev user ID to avoid DB lookup on every request
let _devUserId: string | null = null;

export function authMiddleware(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Access token required' });
    return;
  }

  const token = authHeader.split(' ')[1];

  // DEMO MODE: bypass auth for dev/demo tokens
  // Requires explicit DEMO_MODE=true env var (never in production)
  if (token === 'dev-auto-token' || token === 'demo-token') {
    if (process.env.NODE_ENV === 'production' || process.env.DEMO_MODE !== 'true') {
      res.status(401).json({ error: 'Demo tokens are disabled. Set DEMO_MODE=true in .env to enable.' });
      return;
    }
    // Find or create the dev user in DB (async but we handle it)
    (async () => {
      try {
        if (_devUserId) {
          req.user = { userId: _devUserId, email: 'bim@abc-design.vn', role: 'BIM_MANAGER' as UserRole };
          next();
          return;
        }

        let user = await prisma.user.findFirst({ where: { email: 'bim@abc-design.vn' } });
        if (!user) {
          // Auto-create dev user with BIM_MANAGER role (not ADMIN for safety)
          const bcrypt = await import('bcryptjs');
          const hashFn = bcrypt.hash || (bcrypt.default && bcrypt.default.hash);
          user = await prisma.user.create({
            data: {
              email: 'bim@abc-design.vn',
              passwordHash: await hashFn('test1234', 10),
              name: 'BIM Manager',
              role: 'BIM_MANAGER',
            },
          });
          console.log('[Auth] ✅ Auto-created dev user: bim@abc-design.vn');
        }

        _devUserId = user.id;
        req.user = { userId: user.id, email: user.email, role: user.role as UserRole };
        next();
      } catch (err: any) {
        console.error('[Auth] Dev user lookup failed:', err.message);
        res.status(500).json({ error: 'Dev auth setup failed' });
      }
    })();
    return;
  }

  try {
    req.user = authService.verifyAccessToken(token);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

/**
 * Middleware: require specific roles
 * Usage: requireRole('BIM_MANAGER', 'ADMIN')
 */
export function requireRole(...roles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Insufficient permissions' });
      return;
    }
    next();
  };
}

/**
 * Middleware: require specific permission
 * Usage: requirePermission('document:approve')
 */
export function requirePermission(permission: Permission) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!hasPermission(req.user.role, permission)) {
      res.status(403).json({
        error: `Permission denied: ${permission}`,
        required: permission,
        yourRole: req.user.role,
      });
      return;
    }
    next();
  };
}
