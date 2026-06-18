import prisma from '../config/database.js';
import { googleDriveService, CDE_FOLDERS } from './google-drive.service.js';
import { emailService } from './email.service.js';
import { isSuitabilityValidForStatus } from './naming.service.js';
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
    if (!doc.namingCompliant) throw new Error('Tài liệu đang ở khu vực chờ (holding area): cần chuẩn hóa tên theo ISO 19650 trước khi gửi duyệt');

    return prisma.document.update({
      where: { id: documentId },
      data: { status: 'PENDING', suitabilityCode: 'S3' },
    });
  },

  /**
   * Approve document (PENDING → APPROVED)
   * Auto-moves file from 01_WIP to 02_SHARED on Google Drive
   */
  async approveDocument(documentId: string, approverId: string, suitabilityCode?: string) {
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

    // Resolve suitability: default S1 (shared for coordination)
    const code = suitabilityCode || 'S1';
    if (!isSuitabilityValidForStatus(code, 'APPROVED')) {
      throw new Error(`Suitability code ${code} không hợp lệ cho trạng thái Shared (chọn S1-S5)`);
    }

    // Update status in database
    const updated = await prisma.document.update({
      where: { id: documentId },
      data: { status: 'APPROVED', suitabilityCode: code },
    });

    // Move file on Google Drive (if configured)
    if (doc.driveFileId && doc.project.driveRootId) {
      try {
        const wipFolderId = await googleDriveService.getOrCreateUploadFolder({
          projectName: doc.project.name,
          folderType: CDE_FOLDERS.WIP,
          discipline: doc.discipline || 'OTH',
          projectDriveRootId: doc.project.driveRootId,
        });
        const sharedFolderId = await googleDriveService.getOrCreateUploadFolder({
          projectName: doc.project.name,
          folderType: CDE_FOLDERS.SHARED,
          discipline: doc.discipline || 'OTH',
          projectDriveRootId: doc.project.driveRootId,
        });
        if (wipFolderId && sharedFolderId) {
          await googleDriveService.moveFile(doc.driveFileId, wipFolderId, sharedFolderId);
          console.log(`[Workflow] Successfully moved file ${doc.nameCode} from WIP (${wipFolderId}) to SHARED (${sharedFolderId}) on Google Drive`);
        } else {
          console.warn(`[Workflow] Google Drive folders not found/created for project: WIP: ${wipFolderId}, SHARED: ${sharedFolderId}`);
        }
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
        suitabilityCode: 'S0',
        description: `Từ chối: ${reason}`,
      },
    });
  },

  /**
   * Publish document (APPROVED → PUBLISHED)
   */
  async publishDocument(documentId: string, suitabilityCode?: string) {
    const doc = await prisma.document.findUnique({ where: { id: documentId } });
    if (!doc) throw new Error('Document not found');
    if (doc.status !== 'APPROVED') throw new Error('Document must be APPROVED before publishing');

    const code = suitabilityCode || 'A1';
    if (!isSuitabilityValidForStatus(code, 'PUBLISHED')) {
      throw new Error(`Suitability code ${code} không hợp lệ cho trạng thái Published (chọn A1-A6, CR)`);
    }

    return prisma.document.update({
      where: { id: documentId },
      data: { status: 'PUBLISHED', suitabilityCode: code },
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
