import { Router } from 'express';
import { authMiddleware, type AuthRequest } from '../middleware/auth.middleware.js';
import { namingService } from '../services/naming.service.js';
import prisma from '../config/database.js';
import type { Discipline, DocumentStatus } from '@prisma/client';
import multer from 'multer';
import path from 'path';
import fs from 'fs/promises';

const UPLOADS_DIR = path.resolve(process.cwd(), '../uploads/documents');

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

// POST /api/documents/upload - Upload with actual file
documentRouter.post('/upload', upload.single('file'), async (req: AuthRequest, res) => {
  try {
    const { projectId, nameCode, discipline, level, docType } = req.body;
    const file = req.file;

    if (!file) {
      res.status(400).json({ error: 'No file provided' });
      return;
    }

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
        projectId,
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
    res.status(201).json(document);
  } catch (err: any) {
    console.error('[Upload] Error:', err.message);
    res.status(400).json({ error: err.message });
  }
});

// GET /api/documents/:id/download - Download file
documentRouter.get('/:id/download', async (req: AuthRequest, res) => {
  try {
    const doc = await prisma.document.findUnique({ where: { id: req.params.id } });
    if (!doc) { res.status(404).json({ error: 'Not found' }); return; }

    const filePath = (doc as any).filePath;
    if (!filePath) { res.status(404).json({ error: 'File not on disk' }); return; }

    try {
      await fs.access(filePath);
    } catch {
      res.status(404).json({ error: 'File missing' }); return;
    }

    const ext = path.extname(filePath);
    res.setHeader('Content-Disposition', `attachment; filename="${doc.nameCode}${ext}"`);
    res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');

    const { createReadStream } = await import('fs');
    createReadStream(filePath).pipe(res);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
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
