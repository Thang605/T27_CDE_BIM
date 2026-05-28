/**
 * Audit Log Service — ISO 19650 Traceability
 * Records all significant actions in the system for compliance and debugging.
 */

import prisma from '../config/database.js';

interface AuditLogEntry {
  userId: string;
  action: string;
  entity: string;
  entityId: string;
  details?: Record<string, any>;
  ipAddress?: string;
}

class AuditService {
  /**
   * Log an action to the audit trail
   */
  async logAction(entry: AuditLogEntry): Promise<void> {
    try {
      await prisma.auditLog.create({
        data: {
          userId: entry.userId,
          action: entry.action,
          entity: entry.entity,
          entityId: entry.entityId,
          details: entry.details ?? undefined,
          ipAddress: entry.ipAddress,
        },
      });
    } catch (err: any) {
      // Never let audit logging break the main flow
      console.error('[Audit] Failed to log:', err.message);
    }
  }

  // Convenience methods for common actions
  async logDocumentUpload(userId: string, docId: string, nameCode: string, ip?: string) {
    return this.logAction({ userId, action: 'CREATE', entity: 'document', entityId: docId, details: { nameCode }, ipAddress: ip });
  }

  async logDocumentApprove(userId: string, docId: string, nameCode: string, ip?: string) {
    return this.logAction({ userId, action: 'APPROVE', entity: 'document', entityId: docId, details: { nameCode }, ipAddress: ip });
  }

  async logDocumentReject(userId: string, docId: string, nameCode: string, reason: string, ip?: string) {
    return this.logAction({ userId, action: 'REJECT', entity: 'document', entityId: docId, details: { nameCode, reason }, ipAddress: ip });
  }

  async logDocumentDelete(userId: string, docId: string, nameCode: string, ip?: string) {
    return this.logAction({ userId, action: 'DELETE', entity: 'document', entityId: docId, details: { nameCode }, ipAddress: ip });
  }

  async logDocumentArchive(userId: string, docId: string, nameCode: string, ip?: string) {
    return this.logAction({ userId, action: 'ARCHIVE', entity: 'document', entityId: docId, details: { nameCode }, ipAddress: ip });
  }

  async logIssueCreate(userId: string, issueId: string, title: string, ip?: string) {
    return this.logAction({ userId, action: 'CREATE', entity: 'issue', entityId: issueId, details: { title }, ipAddress: ip });
  }

  async logIssueUpdate(userId: string, issueId: string, changes: Record<string, any>, ip?: string) {
    return this.logAction({ userId, action: 'UPDATE', entity: 'issue', entityId: issueId, details: changes, ipAddress: ip });
  }

  async logUserLogin(userId: string, email: string, ip?: string) {
    return this.logAction({ userId, action: 'LOGIN', entity: 'user', entityId: userId, details: { email }, ipAddress: ip });
  }

  async logProjectCreate(userId: string, projectId: string, name: string, ip?: string) {
    return this.logAction({ userId, action: 'CREATE', entity: 'project', entityId: projectId, details: { name }, ipAddress: ip });
  }

  /**
   * Query audit logs with filters
   */
  async getLogs(filters: {
    entity?: string;
    action?: string;
    userId?: string;
    fromDate?: string;
    toDate?: string;
    page?: number;
    limit?: number;
  }) {
    const { entity, action, userId, fromDate, toDate, page = 1, limit = 50 } = filters;
    const where: Record<string, unknown> = {};
    if (entity) where.entity = entity;
    if (action) where.action = action;
    if (userId) where.userId = userId;
    if (fromDate || toDate) {
      where.createdAt = {};
      if (fromDate) (where.createdAt as any).gte = new Date(fromDate);
      if (toDate) (where.createdAt as any).lte = new Date(toDate);
    }

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
        },
      }),
      prisma.auditLog.count({ where }),
    ]);

    return { logs, total, page, totalPages: Math.ceil(total / limit) };
  }
}

export const auditService = new AuditService();
