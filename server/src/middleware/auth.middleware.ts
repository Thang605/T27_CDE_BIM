import type { Request, Response, NextFunction } from 'express';
import { authService } from '../services/auth.service.js';
import type { UserRole } from '@prisma/client';
import { hasPermission, type Permission } from '../config/rbac.js';

export interface AuthRequest extends Request {
  user?: {
    userId: string;
    email: string;
    role: UserRole;
  };
}

export function authMiddleware(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Access token required' });
    return;
  }

  try {
    const token = authHeader.split(' ')[1];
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
