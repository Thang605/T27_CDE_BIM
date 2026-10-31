import { Router } from 'express';
import { authMiddleware, requirePermission, type AuthRequest } from '../middleware/auth.middleware.js';
import { namingService, isSuitabilityValidForStatus, SUITABILITY_BY_STATUS } from '../services/naming.service.js';
import { fragmentService } from '../services/fragment-converter.service.js';
import { workflowService } from '../services/workflow.service.js';
import { auditService } from '../services/audit.service.js';
import { notificationService } from '../services/notification.service.js';
import prisma from '../config/database.js';
import type { Discipline, DocumentStatus } from '@prisma/client';
import { z } from 'zod';
import multer from 'multer';
import path from 'path';
import fs from 'fs/promises';


const UPLOADS_DIR = process.env.VERCEL
  ? '/tmp/uploads/documents'
  : path.resolve(process.cwd(), 'uploads/documents');

// Configure multer for file storage
const storage = multer.diskStorage({
  destination: async (_req, _file, cb) => {
    await fs.mkdir(UPLOADS_DIR, { recursive: true });
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 500 * 1024 * 1024 }, // 500MB max
});

export const documentRouter: import("express").Router = Router();

// All document routes require auth
documentRouter.use(authMiddleware as any);

// GET /api/documents - List documents with filters
documentRouter.get('/', async (req: AuthRequest, res) => {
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
        include: {
          uploader: { select: { id: true, name: true, email: true } },
          project: { select: { id: true, name: true, code: true } },
        },
      }),
      prisma.document.count({ where }),
    ]);

    res.json({ documents, total, page: Number(page), totalPages: Math.ceil(total / Number(limit)) });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/documents/generate-name - Generate ISO 19650 name
documentRouter.post('/generate-name', async (req: AuthRequest, res) => {
  try {
    const { projectCode, zoneCode, discipline, level, docType, roleCode } = req.body;

    // Count existing docs to determine sequence number
    const count = await prisma.document.count({
      where: {
        nameCode: { startsWith: `${projectCode}-${zoneCode}-${discipline}-${level}-${docType}-${roleCode}` },
      },
    });

    const nameCode = namingService.generateName({
      projectCode, zoneCode, discipline, level, docType, roleCode,
      sequence: count + 1,
    });

    const validation = namingService.validate(nameCode);
    res.json({ nameCode, validation });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/documents - Upload new document
const createDocumentSchema = z.object({
  projectId: z.string().uuid().optional(),
  zoneId: z.string().uuid().optional().nullable(),
  nameCode: z.string().min(1).max(200),
  discipline: z.enum(['ARC','STR','MEP','ELE','PLB','FPR','LDS','CIV','GEN']),
  level: z.string().max(20).default('L00'),
  docType: z.string().max(10).default('DR'),
  fileName: z.string().min(1).max(255),
  fileSize: z.union([z.number().nonnegative(), z.string().regex(/^\d+$/)]).optional(),
  mimeType: z.string().max(100).optional(),
  driveFileId: z.string().max(200).optional().nullable(),
});

documentRouter.post('/', requirePermission('document:upload') as any, async (req: AuthRequest, res) => {
  try {
    const parsed = createDocumentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
      return;
    }
    const { projectId, zoneId, nameCode, discipline, level, docType, fileName, fileSize, mimeType, driveFileId } = parsed.data;

    // Validate naming
    const validation = namingService.validate(nameCode);
    if (!validation.valid) {
      res.status(400).json({ error: 'Invalid document name', details: validation.errors });
      return;
    }

    let finalProjectId = projectId;
    if (!finalProjectId) {
      const defaultProject = await prisma.project.findFirst();
      if (!defaultProject) {
        res.status(400).json({ error: 'No project found in database' });
        return;
      }
      finalProjectId = defaultProject.id;
    }

    // Require project membership to create documents
    const member = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId: finalProjectId, userId: req.user!.userId } },
      select: { id: true },
    });
    if (!member) {
      res.status(403).json({ error: 'Forbidden: bạn không phải thành viên của dự án này' });
      return;
    }

    const document = await prisma.document.create({
      data: {
        projectId: finalProjectId,
        zoneId: zoneId ?? null,
        nameCode,
        discipline: discipline as Discipline,
        level,
        docType,
        fileName,
        fileSize: BigInt(fileSize ?? 0),
        mimeType,
        driveFileId,
        uploaderId: req.user!.userId,
        revision: 'P01.01',
        status: 'WIP',
      },
    });

    // Also create first version record
    await prisma.documentVersion.create({
      data: {
        documentId: document.id,
        revision: 'P01.01',
        driveFileId: driveFileId || '',
        fileSize: BigInt(fileSize || 0),
        uploaderId: req.user!.userId,
      },
    });

    res.status(201).json(document);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/documents/upload - Upload with actual file
documentRouter.post('/upload', requirePermission('document:upload') as any, upload.single('file'), async (req: AuthRequest, res) => {
  try {
    const { projectId, nameCode, discipline, level, docType } = req.body;
    const file = req.file;

    if (!file) {
      res.status(400).json({ error: 'No file provided' });
      return;
    }

    let finalProjectId = projectId;
    if (!finalProjectId) {
      const defaultProject = await prisma.project.findFirst();
      if (!defaultProject) {
        res.status(400).json({ error: 'No project found in database' });
        return;
      }
      finalProjectId = defaultProject.id;
    }

    // Require project membership to upload
    const uploadMember = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId: finalProjectId, userId: req.user!.userId } },
      select: { id: true },
    });
    if (!uploadMember) {
      await fs.unlink(file.path).catch(() => {});
      res.status(403).json({ error: 'Forbidden: bạn không phải thành viên của dự án này' });
      return;
    }

    // ISO 19650 naming check — non-compliant files go to the holding area
    // instead of being rejected (bulk uploads keep their original names)
    const namingCompliant = namingService.validate(nameCode).valid;

    // Rename file to ISO 19650 name
    const ext = path.extname(file.originalname);
    const newFilename = `${nameCode}${ext}`;
    const newPath = path.join(UPLOADS_DIR, newFilename);

    try {
      await fs.rename(file.path, newPath);
    } catch {
      // If rename fails (cross-device), copy + delete
      await fs.copyFile(file.path, newPath);
      await fs.unlink(file.path).catch(() => {});
    }

    const mimeType = ext === '.ifc' ? 'application/x-step'
      : ext === '.pdf' ? 'application/pdf'
      : 'application/octet-stream';

    const document = await prisma.document.create({
      data: {
        projectId: finalProjectId,
        nameCode,
        discipline: discipline as Discipline,
        level: level || 'L00',
        docType: docType || 'MO',
        fileName: file.originalname,
        fileSize: BigInt(file.size),
        mimeType,
        filePath: newPath,
        uploaderId: req.user!.userId,
        revision: 'P01.01',
        status: 'WIP',
        suitabilityCode: 'S0',
        namingCompliant,
      },
    });

    await prisma.documentVersion.create({
      data: {
        documentId: document.id,
        revision: 'P01.01',
        driveFileId: '',
        fileSize: BigInt(file.size),
        uploaderId: req.user!.userId,
      },
    });

    console.log(`[Upload] ✅ ${newFilename} (${(file.size / 1024 / 1024).toFixed(1)} MB)`);

    // 🔥 Auto-trigger Fragment Conversion for IFC files (fire-and-forget)
    if (ext.toLowerCase() === '.ifc') {
      console.log(`[Upload] 🔄 Triggering fragment conversion for ${nameCode}...`);
      fragmentService.convertIfc(newPath, nameCode)
        .then(async (result) => {
          // Update document with fragment info
          await prisma.document.update({
            where: { id: document.id },
            data: {
              isFragReady: true,
              fragFileId: result.fragPath,
            },
          });
          console.log(`[Upload] ✅ Fragment ready: ${nameCode} (${result.sizeReduction} smaller, ${(result.durationMs / 1000).toFixed(1)}s)`);
        })
        .catch((err) => {
          console.error(`[Upload] ❌ Fragment conversion failed for ${nameCode}:`, err.message);
        });
    }

    res.status(201).json(document);
  } catch (err: any) {
    console.error('[Upload] Error:', err.message);
    res.status(400).json({ error: err.message });
  }
});

// GET /api/documents/:id/download - Download file
documentRouter.get('/:id/download', async (req: AuthRequest, res) => {
  try {
    const doc = await prisma.document.findUnique({ where: { id: req.params.id as string } });
    if (!doc) { res.status(404).json({ error: 'Not found' }); return; }

    const filePath = doc.filePath;
    if (!filePath) { res.status(404).json({ error: 'File not on disk' }); return; }

    // Security: prevent path traversal
    const resolvedPath = path.resolve(filePath);
    if (!resolvedPath.startsWith(path.resolve(UPLOADS_DIR) + path.sep)) {
      res.status(403).json({ error: 'Access denied' }); return;
    }

    try {
      await fs.access(resolvedPath);
    } catch {
      res.status(404).json({ error: 'File missing' }); return;
    }

    const ext = path.extname(resolvedPath);
    res.setHeader('Content-Disposition', `attachment; filename="${doc.nameCode}${ext}"`);
    res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');

    const { createReadStream } = await import('fs');
    createReadStream(resolvedPath).pipe(res);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/documents/:id/status - Update document status (approval workflow)
// Requires dynamic permission check
const statusUpdateSchema = z.object({
  status: z.enum(['WIP', 'PENDING', 'APPROVED', 'PUBLISHED', 'REJECTED', 'ARCHIVED']),
  reason: z.string().optional(),
  suitabilityCode: z.string().max(4).optional(),
});

documentRouter.patch('/:id/status', async (req: AuthRequest, res) => {
  try {
    const id = req.params.id as string;
    const parsed = statusUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid status', details: parsed.error.flatten() });
      return;
    }
    const { status, reason, suitabilityCode } = parsed.data;

    // Retrieve document to check its project ID
    const doc = await prisma.document.findUnique({ where: { id }, select: { nameCode: true, uploaderId: true, projectId: true } });
    if (!doc) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }

    // Dynamic permission check: check that ENGINEER can only change status to PENDING
    const userRole = req.user!.role;
    if (userRole === 'ENGINEER' && status !== 'PENDING') {
      res.status(403).json({ error: 'Engineers can only submit documents for review (status: PENDING)' });
      return;
    }
    if (userRole === 'VIEWER') {
      res.status(403).json({ error: 'Viewers are not allowed to update status' });
      return;
    }

    // Verify project membership
    const isMember = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId: doc.projectId,
          userId: req.user!.userId,
        },
      },
    });
    if (!isMember) {
      res.status(403).json({ error: 'Forbidden: You are not a member of this project' });
      return;
    }

    // Use workflow service for proper state validation + side effects
    let document;
    if (status === 'APPROVED') {
      document = await workflowService.approveDocument(id, req.user!.userId, suitabilityCode);
      await auditService.logDocumentApprove(req.user!.userId, id, doc?.nameCode || '');
      if (doc) notificationService.notifyDocumentApproved(req.user!.userId, { id, nameCode: doc.nameCode, uploaderId: doc.uploaderId });
    } else if (status === 'REJECTED') {
      document = await workflowService.rejectDocument(id, req.user!.userId, reason || 'Không đạt yêu cầu');
      await auditService.logDocumentReject(req.user!.userId, id, doc?.nameCode || '', reason || '');
      if (doc) notificationService.notifyDocumentRejected(req.user!.userId, { id, nameCode: doc.nameCode, uploaderId: doc.uploaderId }, reason || '');
    } else if (status === 'PENDING') {
      document = await workflowService.submitForReview(id, req.user!.userId);
    } else if (status === 'PUBLISHED') {
      document = await workflowService.publishDocument(id, suitabilityCode);
    } else if (status === 'ARCHIVED') {
      document = await workflowService.archiveDocument(id, req.user!.userId);
      await auditService.logDocumentArchive(req.user!.userId, id, doc?.nameCode || '');
    } else {
      // Direct update for WIP
      document = await prisma.document.update({ where: { id }, data: { status, suitabilityCode: 'S0' } });
    }

    res.json(document);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// PATCH /api/documents/:id/suitability - Change suitability code within current state
documentRouter.patch('/:id/suitability', async (req: AuthRequest, res) => {
  try {
    const id = req.params.id as string;
    const code = String(req.body?.suitabilityCode || '');

    if (!['ADMIN', 'BIM_MANAGER'].includes(req.user!.role)) {
      res.status(403).json({ error: 'Chỉ BIM Manager hoặc Admin được đổi suitability code' });
      return;
    }

    const doc = await prisma.document.findUnique({ where: { id }, select: { status: true, projectId: true } });
    if (!doc) { res.status(404).json({ error: 'Document not found' }); return; }

    if (!isSuitabilityValidForStatus(code, doc.status)) {
      res.status(400).json({
        error: `Suitability code ${code} không hợp lệ cho trạng thái ${doc.status}`,
        allowed: SUITABILITY_BY_STATUS[doc.status] || [],
      });
      return;
    }

    const updated = await prisma.document.update({ where: { id }, data: { suitabilityCode: code } });
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// PATCH /api/documents/:id/rename - Normalize name to ISO 19650 (exit holding area)
documentRouter.patch('/:id/rename', requirePermission('document:edit') as any, async (req: AuthRequest, res) => {
  try {
    const id = req.params.id as string;
    const nameCode = String(req.body?.nameCode || '').trim().toUpperCase();

    const validation = namingService.validate(nameCode);
    if (!validation.valid) {
      res.status(400).json({ error: 'Tên chưa đạt chuẩn ISO 19650', details: validation.errors });
      return;
    }

    const doc = await prisma.document.findUnique({ where: { id } });
    if (!doc) { res.status(404).json({ error: 'Document not found' }); return; }

    const duplicate = await prisma.document.findUnique({
      where: { projectId_nameCode: { projectId: doc.projectId, nameCode } },
    });
    if (duplicate && duplicate.id !== id) {
      res.status(409).json({ error: `Mã ${nameCode} đã tồn tại trong dự án` });
      return;
    }

    // Rename the file on disk to match the new code
    let newFilePath = doc.filePath;
    if (doc.filePath) {
      const ext = path.extname(doc.filePath);
      const candidate = path.join(UPLOADS_DIR, `${nameCode}${ext}`);
      try {
        await fs.rename(doc.filePath, candidate);
        newFilePath = candidate;
      } catch {
        // Keep old path if the physical rename fails — DB rename still applies
      }
    }

    const updated = await prisma.document.update({
      where: { id },
      data: { nameCode, namingCompliant: true, filePath: newFilePath },
    });
    auditService.logAction({
      userId: req.user!.userId,
      action: 'RENAME',
      entity: 'document',
      entityId: id,
      details: { from: doc.nameCode, to: nameCode },
    });
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/documents/:id/versions - Get version history
documentRouter.get('/:id/versions', async (req: AuthRequest, res) => {
  try {
    const versions = await prisma.documentVersion.findMany({
      where: { documentId: req.params.id as string },
      orderBy: { createdAt: 'desc' },
    });
    res.json(versions);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/documents/:id/revise - Upload new revision
documentRouter.post('/:id/revise', requirePermission('document:edit') as any, async (req: AuthRequest, res) => {
  try {
    const id = req.params.id as string;
    const { driveFileId, fileSize, comment } = req.body;

    const doc = await prisma.document.findUnique({ where: { id } });
    if (!doc) { res.status(404).json({ error: 'Document not found' }); return; }

    const newRevision = namingService.nextRevision(doc.revision);

    // Update document to new revision
    const updated = await prisma.document.update({
      where: { id },
      data: {
        revision: newRevision,
        driveFileId,
        fileSize: BigInt(fileSize || 0),
        status: 'WIP', // Reset to WIP on new revision
        suitabilityCode: 'S0',
      },
    });

    // Create version record
    await prisma.documentVersion.create({
      data: {
        documentId: id,
        revision: newRevision,
        driveFileId: driveFileId || '',
        fileSize: BigInt(fileSize || 0),
        uploaderId: req.user!.userId,
        comment,
      },
    });

    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/documents/:id - Get single document detail
documentRouter.get('/:id', async (req: AuthRequest, res) => {
  try {
    const doc = await prisma.document.findUnique({
      where: { id: req.params.id as string },
      include: {
        uploader: { select: { id: true, name: true, email: true } },
        project: { select: { id: true, name: true, code: true } },
        versions: { orderBy: { createdAt: 'desc' }, take: 10 },
      },
    });
    if (!doc) { res.status(404).json({ error: 'Document not found' }); return; }
    res.json(doc);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/documents/:id/fragment-status - Check fragment conversion status
documentRouter.get('/:id/fragment-status', async (req: AuthRequest, res) => {
  try {
    const doc = await prisma.document.findUnique({
      where: { id: req.params.id as string },
      select: { nameCode: true, isFragReady: true, fragFileId: true, fileName: true },
    });
    if (!doc) { res.status(404).json({ error: 'Document not found' }); return; }

    const hasFragment = doc.nameCode ? await fragmentService.hasFragment(doc.nameCode) : false;
    res.json({
      isFragReady: doc.isFragReady,
      hasFragmentFile: hasFragment,
      fragFileId: doc.fragFileId,
      nameCode: doc.nameCode,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/documents/:id/convert - Manually trigger fragment conversion
documentRouter.post('/:id/convert', async (req: AuthRequest, res) => {
  try {
    const doc = await prisma.document.findUnique({ where: { id: req.params.id as string } });
    if (!doc) { res.status(404).json({ error: 'Document not found' }); return; }

    const filePath = doc.filePath;
    if (!filePath) { res.status(400).json({ error: 'No file on disk to convert' }); return; }

    if (!doc.fileName.toLowerCase().endsWith('.ifc')) {
      res.status(400).json({ error: 'Only IFC files can be converted' }); return;
    }

    // Check if already converted
    if (doc.isFragReady) {
      res.json({ message: 'Already converted', isFragReady: true }); return;
    }

    console.log(`[Convert] 🔄 Manual conversion triggered for ${doc.nameCode}`);

    const result = await fragmentService.convertIfc(filePath, doc.nameCode);

    await prisma.document.update({
      where: { id: doc.id },
      data: { isFragReady: true, fragFileId: result.fragPath },
    });

    res.json({
      success: true,
      sizeReduction: result.sizeReduction,
      durationMs: result.durationMs,
    });
  } catch (err: any) {
    console.error('[Convert] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/documents/:id - Delete document (BIM_MANAGER/ADMIN only)
documentRouter.delete('/:id', requirePermission('document:delete') as any, async (req: AuthRequest, res) => {
  try {
    const doc = await prisma.document.findUnique({ where: { id: req.params.id as string } });
    if (!doc) { res.status(404).json({ error: 'Document not found' }); return; }

    // Delete file from disk if exists
    const filePath = doc.filePath;
    if (filePath) {
      await fs.unlink(filePath).catch(() => {});
    }

    // Delete fragment file if exists
    if (doc.fragFileId) {
      await fs.unlink(doc.fragFileId).catch(() => {});
    }

    await prisma.document.delete({ where: { id: req.params.id as string } });
    auditService.logDocumentDelete(req.user!.userId, req.params.id as string, doc.nameCode);
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});
