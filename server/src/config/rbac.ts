/**
 * RBAC Configuration for CDE-OpenBIM
 * 
 * Role hierarchy: ADMIN > BIM_MANAGER > ENGINEER > VIEWER
 * 
 * ADMIN:       Full access to everything
 * BIM_MANAGER: Manage documents + issues + approve/reject, manage users (no system settings)
 * ENGINEER:    Upload + edit own documents, create/comment issues, view all
 * VIEWER:      Read-only access to documents, issues, viewer
 */

import type { UserRole } from '@prisma/client';

// Role hierarchy level (higher = more permissions)
export const ROLE_LEVEL: Record<UserRole, number> = {
  ADMIN: 100,
  BIM_MANAGER: 75,
  ENGINEER: 50,
  VIEWER: 25,
};

// Permission definitions
export const PERMISSIONS = {
  // Documents
  'document:read':    ['VIEWER', 'ENGINEER', 'BIM_MANAGER', 'ADMIN'] as UserRole[],
  'document:upload':  ['ENGINEER', 'BIM_MANAGER', 'ADMIN'] as UserRole[],
  'document:edit':    ['ENGINEER', 'BIM_MANAGER', 'ADMIN'] as UserRole[],
  'document:approve': ['BIM_MANAGER', 'ADMIN'] as UserRole[],
  'document:delete':  ['BIM_MANAGER', 'ADMIN'] as UserRole[],
  'document:convert': ['ENGINEER', 'BIM_MANAGER', 'ADMIN'] as UserRole[],

  // Issues
  'issue:read':       ['VIEWER', 'ENGINEER', 'BIM_MANAGER', 'ADMIN'] as UserRole[],
  'issue:create':     ['VIEWER', 'ENGINEER', 'BIM_MANAGER', 'ADMIN'] as UserRole[],
  'issue:edit':       ['ENGINEER', 'BIM_MANAGER', 'ADMIN'] as UserRole[],
  'issue:comment':    ['VIEWER', 'ENGINEER', 'BIM_MANAGER', 'ADMIN'] as UserRole[],
  'issue:close':      ['BIM_MANAGER', 'ADMIN'] as UserRole[],

  // Viewer
  'viewer:access':    ['VIEWER', 'ENGINEER', 'BIM_MANAGER', 'ADMIN'] as UserRole[],
  'viewer:upload':    ['ENGINEER', 'BIM_MANAGER', 'ADMIN'] as UserRole[],

  // Projects
  'project:read':     ['VIEWER', 'ENGINEER', 'BIM_MANAGER', 'ADMIN'] as UserRole[],
  'project:create':   ['BIM_MANAGER', 'ADMIN'] as UserRole[],
  'project:edit':     ['BIM_MANAGER', 'ADMIN'] as UserRole[],

  // Users
  'user:read':        ['BIM_MANAGER', 'ADMIN'] as UserRole[],
  'user:manage':      ['ADMIN'] as UserRole[],

  // Notifications
  'notification:read': ['VIEWER', 'ENGINEER', 'BIM_MANAGER', 'ADMIN'] as UserRole[],

  // Audit Logs
  'audit:read':       ['BIM_MANAGER', 'ADMIN'] as UserRole[],

  // API Keys
  'api:manage':       ['BIM_MANAGER', 'ADMIN'] as UserRole[],

  // System
  'system:settings':  ['ADMIN'] as UserRole[],
  'system:health':    ['ADMIN'] as UserRole[],
} as const;

export type Permission = keyof typeof PERMISSIONS;

/**
 * Check if a role has a specific permission
 */
export function hasPermission(role: UserRole, permission: Permission): boolean {
  const allowedRoles = PERMISSIONS[permission];
  return allowedRoles?.includes(role) ?? false;
}

/**
 * Check if roleA has higher or equal level to roleB
 */
export function isRoleAtLeast(role: UserRole, minimumRole: UserRole): boolean {
  return ROLE_LEVEL[role] >= ROLE_LEVEL[minimumRole];
}
