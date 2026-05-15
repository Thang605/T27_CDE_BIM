/**
 * Notification Service
 * Creates in-app notifications for user actions (document approval, issue creation, etc.)
 */

import prisma from '../config/database.js';

class NotificationService {
  /**
   * Create a notification for a specific user
   */
  async create(
    userId: string,
    type: string,
    title: string,
    message: string,
    metadata?: Record<string, any>,
  ) {
    try {
      return await prisma.notification.create({
        data: { userId, type, title, message, metadata: metadata ?? undefined },
      });
    } catch (err: any) {
      console.error('[Notification] Failed to create:', err.message);
      return null;
    }
  }

  /**
   * Notify when a document is approved
   */
  async notifyDocumentApproved(approverId: string, doc: { id: string; nameCode: string; uploaderId: string }) {
    if (approverId === doc.uploaderId) return; // Don't notify yourself
    const approver = await prisma.user.findUnique({ where: { id: approverId }, select: { name: true } });
    return this.create(
      doc.uploaderId,
      'DOCUMENT_APPROVED',
      'Tài liệu đã được duyệt ✅',
      `${approver?.name || 'Ai đó'} đã duyệt tài liệu ${doc.nameCode}`,
      { documentId: doc.id, nameCode: doc.nameCode },
    );
  }

  /**
   * Notify when a document is rejected
   */
  async notifyDocumentRejected(rejecterId: string, doc: { id: string; nameCode: string; uploaderId: string }, reason: string) {
    if (rejecterId === doc.uploaderId) return;
    const rejecter = await prisma.user.findUnique({ where: { id: rejecterId }, select: { name: true } });
    return this.create(
      doc.uploaderId,
      'DOCUMENT_REJECTED',
      'Tài liệu bị từ chối ❌',
      `${rejecter?.name || 'Ai đó'} đã từ chối tài liệu ${doc.nameCode}: ${reason}`,
      { documentId: doc.id, nameCode: doc.nameCode, reason },
    );
  }

  /**
   * Notify when a new issue is created (notify all project members except creator)
   */
  async notifyIssueCreated(creatorId: string, issue: { id: string; title: string; projectId: string }) {
    const creator = await prisma.user.findUnique({ where: { id: creatorId }, select: { name: true } });
    const members = await prisma.projectMember.findMany({
      where: { projectId: issue.projectId, userId: { not: creatorId } },
      select: { userId: true },
    });

    if (members.length === 0) return;

    try {
      await prisma.notification.createMany({
        data: members.map(m => ({
          userId: m.userId,
          type: 'ISSUE_CREATED',
          title: 'Issue mới 🆕',
          message: `${creator?.name || 'Ai đó'} đã tạo issue: ${issue.title}`,
          metadata: { issueId: issue.id, title: issue.title },
        })),
      });
    } catch (err: any) {
      console.error('[Notification] Batch create failed:', err.message);
    }
  }

  /**
   * Notify when an issue is assigned to someone
   */
  async notifyIssueAssigned(assignerId: string, assigneeId: string, issue: { id: string; title: string }) {
    if (assignerId === assigneeId) return;
    const assigner = await prisma.user.findUnique({ where: { id: assignerId }, select: { name: true } });
    return this.create(
      assigneeId,
      'ISSUE_ASSIGNED',
      'Bạn được giao issue 📋',
      `${assigner?.name || 'Ai đó'} đã giao cho bạn issue: ${issue.title}`,
      { issueId: issue.id, title: issue.title },
    );
  }

  /**
   * Notify when a new comment is added
   */
  async notifyCommentAdded(commenterId: string, issue: { id: string; title: string; creatorId: string; assigneeId?: string | null }) {
    const commenter = await prisma.user.findUnique({ where: { id: commenterId }, select: { name: true } });
    const recipientIds = new Set<string>();
    if (issue.creatorId !== commenterId) recipientIds.add(issue.creatorId);
    if (issue.assigneeId && issue.assigneeId !== commenterId) recipientIds.add(issue.assigneeId);

    const promises = [...recipientIds].map(uid =>
      this.create(
        uid,
        'COMMENT_NEW',
        'Bình luận mới 💬',
        `${commenter?.name || 'Ai đó'} đã bình luận trên issue: ${issue.title}`,
        { issueId: issue.id, title: issue.title },
      ),
    );
    await Promise.allSettled(promises);
  }

  /**
   * Get notifications for a user
   */
  async getForUser(userId: string, page = 1, limit = 20) {
    const [notifications, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.notification.count({ where: { userId } }),
      prisma.notification.count({ where: { userId, isRead: false } }),
    ]);
    return { notifications, total, unreadCount, page, totalPages: Math.ceil(total / limit) };
  }

  /**
   * Mark a notification as read
   */
  async markRead(notificationId: string, userId: string) {
    return prisma.notification.updateMany({
      where: { id: notificationId, userId },
      data: { isRead: true },
    });
  }

  /**
   * Mark all notifications as read for a user
   */
  async markAllRead(userId: string) {
    return prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
  }

  /**
   * Get unread count
   */
  async getUnreadCount(userId: string) {
    return prisma.notification.count({ where: { userId, isRead: false } });
  }
}

export const notificationService = new NotificationService();
