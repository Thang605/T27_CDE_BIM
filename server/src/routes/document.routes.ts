import { Router } from 'express';
import { authMiddleware, type AuthRequest } from '../middleware/auth.middleware.js';
import { namingService } from '../services/naming.service.js';
import prisma from '../config/database.js';
import type { Discipline, DocumentStatus } from '@prisma/client';

export const documentRouter = Router();

// All document routes require auth
documentRouter.use(authMiddleware as any);

// GET /api/documents - List documents with filters
documentRouter.get('/', async (req: AuthRequest, res) => {
  try {
    const { projectId, discipline, status, page = '1', limit = '20' } = req.query;
    const skip = (Number(page) - 1) * Number(limit);

    const where: any = {};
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
documentRouter.post('/', async (req: AuthRequest, res) => {
  try {
    const { projectId, zoneId, nameCode, discipline, level, docType, fileName, fileSize, mimeType, driveFileId } = req.body;

    // Validate naming
    const validation = namingService.validate(nameCode);
    if (!validation.valid) {
      res.status(400).json({ error: 'Invalid document name', details: validation.errors });
      return;
    }

    const document = await prisma.document.create({
      data: {
        projectId,
        zoneId,
        nameCode,
        discipline: discipline as Discipline,
        level,
        docType,
        fileName,
        fileSize: BigInt(fileSize || 0),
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

// PATCH /api/documents/:id/status - Update document status (approval workflow)
documentRouter.patch('/:id/status', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body as { status: DocumentStatus };

    const document = await prisma.document.update({
      where: { id },
      data: {
        status,
        updatedAt: new Date(),
      },
    });

    // TODO: If status === 'APPROVED', move file from 01_WIP to 02_SHARED on Google Drive
    // TODO: Send email notification

    res.json(document);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/documents/:id/versions - Get version history
documentRouter.get('/:id/versions', async (req: AuthRequest, res) => {
  try {
    const versions = await prisma.documentVersion.findMany({
      where: { documentId: req.params.id },
      orderBy: { createdAt: 'desc' },
    });
    res.json(versions);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/documents/:id/revise - Upload new revision
documentRouter.post('/:id/revise', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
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
