import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs/promises';
import { fragmentService } from '../services/fragment-converter.service.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import prisma from '../config/database.js';

const router = Router();

// Temp upload directory
const upload = multer({
  dest: path.resolve(process.cwd(), '../uploads/temp'),
  limits: { fileSize: 500 * 1024 * 1024 }, // 500MB max
  fileFilter: (_req, file, cb) => {
    if (file.originalname.toLowerCase().endsWith('.ifc')) {
      cb(null, true);
    } else {
      cb(new Error('Only IFC files are allowed'));
    }
  },
});

/**
 * POST /api/fragments/convert
 * Upload an IFC file and convert to .frag format
 */
router.post('/convert', authMiddleware, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const outputName = req.body.name || req.file.originalname.replace('.ifc', '');

    console.log(`[Fragment API] Converting: ${req.file.originalname} (${(req.file.size / 1024 / 1024).toFixed(1)} MB)`);

    const result = await fragmentService.convertIfc(req.file.path, outputName);

    // Cleanup temp file
    await fs.unlink(req.file.path).catch(() => {});

    res.json({
      success: true,
      fragment: {
        name: outputName,
        fragPath: result.fragPath,
        sizeReduction: result.sizeReduction,
        durationMs: result.durationMs,
      },
    });
  } catch (err: any) {
    console.error('[Fragment API] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/fragments
 * List all converted fragments
 */
router.get('/', async (_req, res) => {
  const fragments = await fragmentService.listFragments();
  res.json({ fragments, total: fragments.length });
});

/**
 * GET /api/fragments/with-documents
 * List fragments with their associated document info
 */
router.get('/with-documents', async (_req, res) => {
  try {
    // Get all documents that have fragments ready
    const documents = await prisma.document.findMany({
      where: { isFragReady: true },
      select: {
        id: true,
        nameCode: true,
        discipline: true,
        fileName: true,
        fileSize: true,
        revision: true,
        status: true,
        isFragReady: true,
        fragFileId: true,
        updatedAt: true,
        uploader: { select: { name: true } },
        project: { select: { name: true, code: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    // Also get list of .frag files on disk
    const fragmentFiles = await fragmentService.listFragments();

    res.json({
      documents,
      fragmentFiles,
      total: documents.length,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/fragments/:name
 * Serve a .frag file for the viewer to load
 */
router.get('/:name', async (req, res) => {
  const fragPath = fragmentService.getFragPath(req.params.name);
  try {
    await fs.access(fragPath);
    const stat = await fs.stat(fragPath);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Length', stat.size);
    res.setHeader('Content-Disposition', `attachment; filename="${req.params.name}.frag"`);
    res.setHeader('Cache-Control', 'public, max-age=31536000'); // Cache for 1 year (immutable content)
    const data = await fs.readFile(fragPath);
    res.send(data);
  } catch {
    res.status(404).json({ error: 'Fragment not found' });
  }
});

/**
 * GET /api/fragments/:name/check
 * Check if a fragment exists
 */
router.get('/:name/check', async (req, res) => {
  const exists = await fragmentService.hasFragment(req.params.name);
  res.json({ exists });
});

export const fragmentRouter = router;
