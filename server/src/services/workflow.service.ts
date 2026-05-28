import prisma from '../config/database.js';
import { googleDriveService, CDE_FOLDERS } from './google-drive.service.js';
import { emailService } from './email.service.js';
import type { DocumentStatus } from '@prisma/client';

/**
 * Document Workflow Service
 * Handles the approval workflow: WIP → PENDING → APPROVED → PUBLISHED
 * When approved, auto-moves file from 01_WIP to 02_SHARED on Google Drive
 */

export const workflowService = {
  /**
   * Submit document for review (WIP → PENDING)
   */
  async submitForReview(documentId: string, userId: string) {
    const doc = await prisma.document.findUnique({
      where: { id: documentId },
      include: { project: true },
    });

    if (!doc) throw new Error('Document not found');
    if (doc.status !== 'WIP' && doc.status !== 'REJECTED') throw new Error('Document must be in WIP or REJECTED status to submit for review');

    return prisma.document.update({
      where: { id: documentId },
      data: { status: 'PENDING' },
    });
  },

  /**
   * Approve document (PENDING → APPROVED)
   * Auto-moves file from 01_WIP to 02_SHARED on Google Drive
   */
  async approveDocument(documentId: string, approverId: string) {
    const doc = await prisma.document.findUnique({
      where: { id: documentId },
      include: {
        project: true,
        uploader: { select: { email: true, name: true } },
      },
    });

    if (!doc) throw new Error('Document not found');
    if (doc.status !== 'PENDING') throw new Error('Document must be in PENDING status to approve');

    // Verify approver has BIM_MANAGER or ADMIN role
    const approver = await prisma.user.findUnique({ where: { id: approverId } });
    if (!approver || !['BIM_MANAGER', 'ADMIN'].includes(approver.role)) {
      throw new Error('Only BIM Manager or Admin can approve documents');
    }

    // Update status in database
    const updated = await prisma.document.update({
      where: { id: documentId },
      data: { status: 'APPROVED' },
    });

    // Move file on Google Drive (if configured)
    if (doc.driveFileId && doc.project.driveRootId) {
      try {
        // TODO: Need to store folder IDs for WIP and SHARED per project
        // await googleDriveService.moveFile(doc.driveFileId, wipFolderId, sharedFolderId);
        console.log(`[Workflow] Would move file ${doc.nameCode} from WIP to SHARED`);
      } catch (err) {
        console.error('[Workflow] Failed to move file on Drive:', err);
      }
    }

    // Send email notification
    await emailService.sendDocumentApproved({
      to: doc.uploader.email,
      documentName: doc.nameCode,
      approverName: approver.name,
      revision: doc.revision,
    });

    return updated;
  },

  /**
   * Reject document (PENDING → WIP with comment)
   */
  async rejectDocument(documentId: string, approverId: string, reason: string) {
    const doc = await prisma.document.findUnique({ where: { id: documentId } });
    if (!doc) throw new Error('Document not found');
    if (doc.status !== 'PENDING') throw new Error('Document must be in PENDING status');

    return prisma.document.update({
      where: { id: documentId },
      data: {
        status: 'REJECTED',
        description: `Từ chối: ${reason}`,
      },
    });
  },

  /**
   * Publish document (APPROVED → PUBLISHED)
   */
  async publishDocument(documentId: string) {
    const doc = await prisma.document.findUnique({ where: { id: documentId } });
    if (!doc) throw new Error('Document not found');
    if (doc.status !== 'APPROVED') throw new Error('Document must be APPROVED before publishing');

    return prisma.document.update({
      where: { id: documentId },
      data: { status: 'PUBLISHED' },
    });
  },

  /**
   * Archive document (APPROVED or PUBLISHED → ARCHIVED)
   */
  async archiveDocument(documentId: string, userId: string) {
    const doc = await prisma.document.findUnique({ where: { id: documentId } });
    if (!doc) throw new Error('Document not found');
    if (doc.status !== 'APPROVED' && doc.status !== 'PUBLISHED') {
      throw new Error('Document must be APPROVED or PUBLISHED to be archived');
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || !['BIM_MANAGER', 'ADMIN'].includes(user.role)) {
      throw new Error('Only BIM Manager or Admin can archive documents');
    }

    return prisma.document.update({
      where: { id: documentId },
      data: { status: 'ARCHIVED' },
    });
  },
};
