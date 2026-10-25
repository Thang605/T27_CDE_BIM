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
  dest: process.env.VERCEL ? '/tmp/uploads/temp' : path.resolve(process.cwd(), 'uploads/temp'),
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
        localOrigin: result.localOrigin,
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
router.get('/with-documents', async (req, res) => {
  try {
    const { projectId } = req.query;
    const where: any = { isFragReady: true };
    if (projectId) where.projectId = String(projectId);

    // Get all documents that have fragments ready
    const documents = await prisma.document.findMany({
      where,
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

const FRAGMENTS_DIR = path.resolve(process.cwd(), 'fragments');
const FRAGMENTS_DIR_WITH_SEP = FRAGMENTS_DIR + path.sep;

/**
 * GET /api/fragments/:name/metadata
 * Serve metadata (.json) for a fragment
 */
router.get('/:name/metadata', async (req, res) => {
  const name = req.params.name as string;
  const jsonPath = path.resolve(FRAGMENTS_DIR, `${name}.json`);

  // Security: prevent path traversal
  if (!jsonPath.startsWith(FRAGMENTS_DIR_WITH_SEP)) {
    return res.status(403).json({ error: 'Access denied' });
  }

  try {
    await fs.access(jsonPath);
    const data = await fs.readFile(jsonPath, 'utf-8');
    res.json(JSON.parse(data));
  } catch {
    res.status(404).json({ error: 'Metadata not found' });
  }
});

/**
 * GET /api/fragments/:name
 * Serve a .glb or .ifc file for the viewer to load
 */
router.get('/:name', async (req, res) => {
  const name = req.params.name as string;
  const glbPath = path.resolve(FRAGMENTS_DIR, `${name}.glb`);
  const ifcPath = path.resolve(FRAGMENTS_DIR, `${name}.ifc`);

  // Security: prevent path traversal
  if (!glbPath.startsWith(FRAGMENTS_DIR_WITH_SEP) || !ifcPath.startsWith(FRAGMENTS_DIR_WITH_SEP)) {
    return res.status(403).json({ error: 'Access denied' });
  }
  
  try {
    let targetPath = '';
    let format = '';
    
    try {
      await fs.access(glbPath);
      targetPath = glbPath;
      format = 'glb';
    } catch {
      await fs.access(ifcPath);
      targetPath = ifcPath;
      format = 'ifc';
    }

    const stat = await fs.stat(targetPath);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Length', stat.size);
    res.setHeader('Content-Disposition', `attachment; filename="${name}.${format}"`);
    res.setHeader('Cache-Control', 'public, max-age=31536000'); // Cache for 1 year
    res.setHeader('X-Fragment-Format', format);
    const data = await fs.readFile(targetPath);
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
  const exists = await fragmentService.hasFragment(req.params.name as string);
  res.json({ exists });
});

export const fragmentRouter = router;
