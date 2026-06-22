import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs/promises';
import { Readable } from 'stream';
import { fragmentService } from '../services/fragment-converter.service.js';
import { googleDriveService } from '../services/google-drive.service.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import prisma from '../config/database.js';
import { preprocessIfcFile } from './document.routes.js';

async function streamToBuffer(stream: Readable): Promise<Buffer> {
  const chunks: any[] = [];
  return new Promise((resolve, reject) => {
    stream.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    stream.on('error', (err) => reject(err));
    stream.on('end', () => resolve(Buffer.concat(chunks)));
  });
}

async function streamToString(stream: Readable): Promise<string> {
  const buffer = await streamToBuffer(stream);
  return buffer.toString('utf8');
}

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
    const projectId = req.body.projectId;

    console.log(`[Fragment API] Converting: ${req.file.originalname} (${(req.file.size / 1024 / 1024).toFixed(1)} MB)`);

    // Apply project-wide georeferencing coordinate overrides if configured
    if (projectId) {
      const project = await prisma.project.findUnique({ where: { id: projectId } });
      if (project && (
        project.mapEasting !== null ||
        project.mapNorthing !== null ||
        project.mapHeight !== null ||
        project.mapCrs !== null
      )) {
        console.log(`[Fragment API] 🌍 Project coordinate override active. Preprocessing temp file...`);
        const tempPath = req.file.path;
        const tempOutPath = `${tempPath}.geo-override.tmp`;
        try {
          const modified = await preprocessIfcFile(tempPath, tempOutPath, {
            mapEasting: project.mapEasting,
            mapNorthing: project.mapNorthing,
            mapHeight: project.mapHeight,
            mapCrs: project.mapCrs,
          });
          if (modified) {
            await fs.unlink(tempPath).catch(() => {});
            await fs.rename(tempOutPath, tempPath);
            console.log(`[Fragment API] 🌍 Successfully wrote georeference-overridden temp IFC file.`);
          } else {
            await fs.unlink(tempOutPath).catch(() => {});
          }
        } catch (err: any) {
          console.error(`[Fragment API] ❌ Failed to preprocess coordinates:`, err.message);
          await fs.unlink(tempOutPath).catch(() => {});
        }
      }
    }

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

/**
 * GET /api/fragments/:name/metadata
 * Serve metadata (.json) for a fragment, with auto-regeneration fallback
 */
router.get('/:name/metadata', async (req, res) => {
  const name = req.params.name as string;
  const FRAGMENTS_DIR = process.env.VERCEL
    ? '/tmp/fragments'
    : path.resolve(process.cwd(), 'fragments');
  const jsonPath = path.join(FRAGMENTS_DIR, `${name}.json`);

  try {
    try {
      await fs.access(jsonPath);
    } catch {
      console.log(`[Fragment API] JSON metadata missing for ${name}. Checking database/Drive...`);
      const doc = await prisma.document.findFirst({ where: { nameCode: name } });
      
      if (doc && doc.fragFileId && doc.fragFileId.startsWith('gdrive:')) {
        const [, jsonId] = doc.fragFileId.replace('gdrive:', '').split(',');
        if (jsonId) {
          console.log(`[Fragment API] Fetching JSON metadata from Google Drive (ID: ${jsonId})...`);
          const stream = await googleDriveService.downloadFile(jsonId);
          const jsonStr = await streamToString(stream);

          // Cache locally in the background
          await fs.mkdir(FRAGMENTS_DIR, { recursive: true }).catch(() => {});
          await fs.writeFile(jsonPath, jsonStr).catch(() => {});

          res.json(JSON.parse(jsonStr));
          return;
        }
      }

      console.log(`[Fragment API] Google Drive metadata not found. Attempting to regenerate from DB...`);
      if (!doc || !doc.fileData) {
        throw new Error('Original document or file data not found in database');
      }
      const TEMP_DIR = process.env.VERCEL ? '/tmp/uploads/temp' : path.resolve(process.cwd(), 'uploads/temp');
      await fs.mkdir(TEMP_DIR, { recursive: true });
      const tempIfcPath = path.join(TEMP_DIR, `${name}.ifc`);
      await fs.writeFile(tempIfcPath, Buffer.from(doc.fileData));
      await fragmentService.convertIfc(tempIfcPath, name);
      await fs.unlink(tempIfcPath).catch(() => {});
    }

    const data = await fs.readFile(jsonPath, 'utf-8');
    res.json(JSON.parse(data));
  } catch (err: any) {
    console.error(`[Fragment API] Metadata error for ${name}:`, err.message);
    res.status(404).json({ error: 'Metadata not found' });
  }
});

/**
 * GET /api/fragments/:name/properties
 * Serve properties (.json) for a fragment, with auto-regeneration fallback
 */
router.get('/:name/properties', async (req, res) => {
  const name = req.params.name as string;
  const FRAGMENTS_DIR = process.env.VERCEL
    ? '/tmp/fragments'
    : path.resolve(process.cwd(), 'fragments');
  const propertiesPath = path.join(FRAGMENTS_DIR, `${name}_properties.json`);

  try {
    try {
      await fs.access(propertiesPath);
    } catch {
      console.log(`[Fragment API] Properties JSON missing for ${name}. Checking database/Drive...`);
      const doc = await prisma.document.findFirst({ where: { nameCode: name } });
      
      console.log(`[Fragment API] Regenerating properties for ${name} from DB...`);
      if (!doc || !doc.fileData) {
        throw new Error('Original document or file data not found in database to extract properties');
      }
      const TEMP_DIR = process.env.VERCEL ? '/tmp/uploads/temp' : path.resolve(process.cwd(), 'uploads/temp');
      await fs.mkdir(TEMP_DIR, { recursive: true });
      const tempIfcPath = path.join(TEMP_DIR, `${name}.ifc`);
      await fs.writeFile(tempIfcPath, Buffer.from(doc.fileData));
      await fragmentService.convertIfc(tempIfcPath, name);
      await fs.unlink(tempIfcPath).catch(() => {});
    }

    const data = await fs.readFile(propertiesPath, 'utf-8');
    res.json(JSON.parse(data));
  } catch (err: any) {
    console.error(`[Fragment API] Properties error for ${name}:`, err.message);
    res.status(404).json({ error: 'Properties not found' });
  }
});

/**
 * GET /api/fragments/:name
 * Serve a .glb file for the viewer, with auto-regeneration fallback
 */
router.get('/:name', async (req, res) => {
  const name = req.params.name as string;
  const FRAGMENTS_DIR = process.env.VERCEL
    ? '/tmp/fragments'
    : path.resolve(process.cwd(), 'fragments');
  const glbPath = path.join(FRAGMENTS_DIR, `${name}.glb`);

  try {
    try {
      await fs.access(glbPath);
    } catch {
      console.log(`[Fragment API] GLB file missing for ${name}. Checking database/Drive...`);
      const doc = await prisma.document.findFirst({ where: { nameCode: name } });

      if (doc && doc.fragFileId && doc.fragFileId.startsWith('gdrive:')) {
        const [glbId] = doc.fragFileId.replace('gdrive:', '').split(',');
        if (glbId) {
          console.log(`[Fragment API] Fetching GLB from Google Drive (ID: ${glbId})...`);
          const stream = await googleDriveService.downloadFile(glbId);
          const buffer = await streamToBuffer(stream);

          // Cache locally in the background
          await fs.mkdir(FRAGMENTS_DIR, { recursive: true }).catch(() => {});
          await fs.writeFile(glbPath, buffer).catch(() => {});

          res.setHeader('Content-Type', 'application/octet-stream');
          res.setHeader('Content-Length', buffer.length);
          res.setHeader('Content-Disposition', `attachment; filename="${name}.glb"`);
          res.setHeader('Cache-Control', 'public, max-age=31536000'); // Cache for 1 year
          res.setHeader('X-Fragment-Format', 'glb');
          res.send(buffer);
          return;
        }
      }

      console.log(`[Fragment API] Google Drive GLB not found. Attempting to regenerate from DB...`);
      if (!doc || !doc.fileData) {
        throw new Error('Original document or file data not found in database');
      }
      const TEMP_DIR = process.env.VERCEL ? '/tmp/uploads/temp' : path.resolve(process.cwd(), 'uploads/temp');
      await fs.mkdir(TEMP_DIR, { recursive: true });
      const tempIfcPath = path.join(TEMP_DIR, `${name}.ifc`);
      await fs.writeFile(tempIfcPath, Buffer.from(doc.fileData));
      await fragmentService.convertIfc(tempIfcPath, name);
      await fs.unlink(tempIfcPath).catch(() => {});
    }

    const stat = await fs.stat(glbPath);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Length', stat.size);
    res.setHeader('Content-Disposition', `attachment; filename="${name}.glb"`);
    res.setHeader('Cache-Control', 'public, max-age=31536000'); // Cache for 1 year
    res.setHeader('X-Fragment-Format', 'glb');
    const data = await fs.readFile(glbPath);
    res.send(data);
  } catch (err: any) {
    console.error(`[Fragment API] GLB serve error for ${name}:`, err.message);
    res.status(404).json({ error: 'Fragment not found' });
  }
});

/**
 * GET /api/fragments/:name/check
 * Check if a fragment exists (on disk or in DB)
 */
router.get('/:name/check', async (req, res) => {
  const name = req.params.name as string;
  let exists = await fragmentService.hasFragment(name);
  if (!exists) {
    const doc = await prisma.document.findFirst({
      where: { nameCode: name, isFragReady: true }
    });
    if (doc) exists = true;
  }
  res.json({ exists });
});

export const fragmentRouter = router;
