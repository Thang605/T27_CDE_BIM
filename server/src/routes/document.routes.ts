import { Router } from 'express';
import { authMiddleware, requirePermission, type AuthRequest } from '../middleware/auth.middleware.js';
import { namingService, isSuitabilityValidForStatus, SUITABILITY_BY_STATUS } from '../services/naming.service.js';
import { fragmentService } from '../services/fragment-converter.service.js';
import { workflowService } from '../services/workflow.service.js';
import { auditService } from '../services/audit.service.js';
import { googleDriveService, CDE_FOLDERS } from '../services/google-drive.service.js';
import { notificationService } from '../services/notification.service.js';
import prisma from '../config/database.js';
import type { Discipline, DocumentStatus } from '@prisma/client';
import { z } from 'zod';
import multer from 'multer';
import path from 'path';
import fs from 'fs/promises';
import fsStream from 'fs';
import readline from 'readline';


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

/**
 * Preprocess IFC file to override georeferencing coordinate parameters
 */
export async function preprocessIfcFile(
  filePath: string,
  outputPath: string,
  overrides: {
    mapEasting?: number | null;
    mapNorthing?: number | null;
    mapHeight?: number | null;
    mapCrs?: string | null;
  }
): Promise<boolean> {
  const fileStream = fsStream.createReadStream(filePath);
  const rl = readline.createInterface({
    input: fileStream,
    crlfDelay: Infinity
  });

  const writeStream = fsStream.createWriteStream(outputPath);
  let modified = false;

  const mapConversionRegex = /^(\s*#\d+\s*=\s*IFCMAPCONVERSION\s*\(\s*#\d+\s*,\s*#\d+\s*,\s*)([^,]+)\s*,\s*([^,]+)\s*,\s*([^,]+)(.*)/i;
  const projectedCrsRegex = /^(\s*#\d+\s*=\s*IFCPROJECTEDCRS\s*\(\s*')([^']+)('(.*))/i;
  const coordRefSysRegex = /^(\s*#\d+\s*=\s*IFCCOORDINATEREFERENCESYSTEM\s*\(\s*')([^']+)('(.*))/i;

  for await (const line of rl) {
    let newLine = line;

    if (overrides.mapEasting !== undefined || overrides.mapNorthing !== undefined || overrides.mapHeight !== undefined) {
      const match = line.match(mapConversionRegex);
      if (match) {
        const prefix = match[1];
        const easting = overrides.mapEasting !== null && overrides.mapEasting !== undefined ? `${overrides.mapEasting}` : match[2];
        const northing = overrides.mapNorthing !== null && overrides.mapNorthing !== undefined ? `${overrides.mapNorthing}` : match[3];
        const height = overrides.mapHeight !== null && overrides.mapHeight !== undefined ? `${overrides.mapHeight}` : match[4];
        const suffix = match[5];
        newLine = `${prefix}${easting},${northing},${height}${suffix}`;
        modified = true;
        console.log(`[Coordinate Override] Modified IFCMAPCONVERSION line: "${line.trim()}" -> "${newLine.trim()}"`);
      }
    }

    if (overrides.mapCrs) {
      const crsMatch = line.match(projectedCrsRegex) || line.match(coordRefSysRegex);
      if (crsMatch) {
        const prefix = crsMatch[1];
        const suffix = crsMatch[3];
        newLine = `${prefix}${overrides.mapCrs}${suffix}`;
        modified = true;
        console.log(`[Coordinate Override] Modified CRS line: "${line.trim()}" -> "${newLine.trim()}"`);
      }
    }

    writeStream.write(newLine + '\n');
  }

  writeStream.end();

  return new Promise<boolean>((resolve, reject) => {
    writeStream.on('finish', () => resolve(modified));
    writeStream.on('error', (err) => reject(err));
  });
}

async function getOrCreateUploadFolder(
  rootDriveId: string,
  projectName: string,
  folderType: string,
  discipline: string
): Promise<string | null> {
  return googleDriveService.getOrCreateUploadFolder({
    projectName,
    folderType,
    discipline,
    projectDriveRootId: rootDriveId,
  });
}

async function handlePostConversion(
  documentId: string,
  projectId: string,
  result: { fragPath: string; jsonPath: string; sizeReduction: string; durationMs: number }
): Promise<string> {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  let fragFileId = result.fragPath;

  console.log(`[Fragment Debug] handlePostConversion: documentId=${documentId}, projectId=${projectId}`);
  console.log(`[Fragment Debug] Project found: name="${project?.name}", driveRootId="${project?.driveRootId}"`);

  if (project?.driveRootId) {
    try {
      const doc = await prisma.document.findUnique({ where: { id: documentId } });
      const discipline = doc?.discipline || 'GEN';

      const targetFolderId = await getOrCreateUploadFolder(
        project.driveRootId,
        project.name,
        CDE_FOLDERS.WIP,
        discipline
      );

      if (targetFolderId) {
        console.log(`[Fragment Upload] Uploading converted files to Google Drive WIP path for project ${project.name} / discipline ${discipline}...`);
        
        // 1. Read and upload GLB file
        const glbBuffer = await fs.readFile(result.fragPath);
        const glbFilename = path.basename(result.fragPath);
        const glbDriveFile = await googleDriveService.uploadFile({
          fileName: glbFilename,
          mimeType: 'application/octet-stream',
          body: glbBuffer,
          parentFolderId: targetFolderId,
        });

        // 2. Read and upload JSON file
        const jsonBuffer = await fs.readFile(result.jsonPath);
        const jsonFilename = path.basename(result.jsonPath);
        const jsonDriveFile = await googleDriveService.uploadFile({
          fileName: jsonFilename,
          mimeType: 'application/json',
          body: jsonBuffer,
          parentFolderId: targetFolderId,
        });

        if (glbDriveFile.id && jsonDriveFile.id) {
          fragFileId = `gdrive:${glbDriveFile.id},${jsonDriveFile.id}`;
          console.log(`[Fragment Upload] ✅ Uploaded both to Google Drive: GLB ID = ${glbDriveFile.id}, JSON ID = ${jsonDriveFile.id}`);
        }
      }
    } catch (err: any) {
      console.error('[Fragment Upload] ❌ Failed to upload to Google Drive, falling back to local paths:', err.message);
    }
  }

  // Update DB
  await prisma.document.update({
    where: { id: documentId },
    data: {
      isFragReady: true,
      fragFileId,
    },
  });

  return fragFileId;
}

export const documentRouter = Router();

// All document routes require auth
documentRouter.use(authMiddleware as any);

// GET /api/documents - List documents with filters
documentRouter.get('/', async (req: AuthRequest, res) => {
  try {
    const { projectId, discipline, status, page = '1', limit = '20' } = req.query;
    const skip = (Number(page) - 1) * Number(limit);

    // Fetch requester's companyId
    const reqUser = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: { companyId: true }
    });
    const userCompanyId = reqUser?.companyId;

    const where: any = {};
    if (projectId) where.projectId = projectId;
    if (discipline) where.discipline = discipline;

    // Visibility Guard: WIP and REJECTED files are only visible to the same company
    const visibilityFilter = {
      OR: [
        {
          status: {
            notIn: ['WIP', 'REJECTED']
          }
        },
        {
          status: {
            in: ['WIP', 'REJECTED']
          },
          uploader: {
            companyId: userCompanyId || 'no-company-id'
          }
        }
      ]
    };

    if (status) {
      const statusStr = status as string;
      if (['WIP', 'REJECTED'].includes(statusStr)) {
        where.status = statusStr;
        where.uploader = {
          companyId: userCompanyId || 'no-company-id'
        };
      } else {
        where.status = statusStr;
      }
    } else {
      where.AND = [visibilityFilter];
    }

    const [documents, total] = await Promise.all([
      prisma.document.findMany({
        where,
        skip,
        take: Number(limit),
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          projectId: true,
          zoneId: true,
          folderId: true,
          folder: true,
          nameCode: true,
          discipline: true,
          level: true,
          docType: true,
          revision: true,
          status: true,
          suitabilityCode: true,
          namingCompliant: true,
          driveFileId: true,
          fragFileId: true,
          fileName: true,
          fileSize: true,
          mimeType: true,
          filePath: true,
          relativePath: true,
          uploaderId: true,
          description: true,
          isFragReady: true,
          createdAt: true,
          updatedAt: true,
          uploader: {
            select: {
              id: true,
              name: true,
              email: true,
              company: {
                select: {
                  id: true,
                  name: true
                }
              }
            }
          },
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
  discipline: z.string().max(20),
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

    // Require project membership to create documents (ADMIN bypasses)
    const member = req.user!.role === 'ADMIN' || await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId: finalProjectId, userId: req.user!.userId } },
      select: { id: true },
    });
    if (!member) {
      res.status(403).json({ error: 'Forbidden: bạn không phải thành viên của dự án này' });
      return;
    }

    const validPrismaDisciplines = ['ARC','STR','MEP','ELE','PLB','FPR','LDS','CIV','GEN'];
    const prismaDiscipline = validPrismaDisciplines.includes(discipline) ? discipline : 'GEN';

    const document = await prisma.document.create({
      data: {
        projectId: finalProjectId,
        zoneId: zoneId ?? null,
        nameCode,
        discipline: prismaDiscipline as Discipline,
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
    const { projectId, nameCode, discipline, level, docType, relativePath, folderId } = req.body;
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
    const project = await prisma.project.findUnique({ where: { id: finalProjectId } });
    if (!project) {
      await fs.unlink(file.path).catch(() => {});
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const uploadMember = req.user!.role === 'ADMIN' || await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId: finalProjectId, userId: req.user!.userId } },
      select: { id: true },
    });
    if (!uploadMember) {
      await fs.unlink(file.path).catch(() => {});
      res.status(403).json({ error: 'Forbidden: bạn không phải thành viên của dự án này' });
      return;
    }

    // Check naming compliance
    let namingCompliant = false;
    if (folderId) {
      // Fetch folder hierarchy
      let currentFolder = await prisma.projectFolder.findUnique({ where: { id: folderId } });
      const prefixes: string[] = [];
      while (currentFolder) {
        if (currentFolder.prefixCode) prefixes.push(currentFolder.prefixCode);
        if (currentFolder.parentId) {
          currentFolder = await prisma.projectFolder.findUnique({ where: { id: currentFolder.parentId } });
        } else {
          currentFolder = null;
        }
      }
      
      // If no prefixes required, or all prefixes are included in the filename, it's compliant
      namingCompliant = true;
      for (const prefix of prefixes) {
        if (!nameCode.includes(prefix)) {
          namingCompliant = false;
          break;
        }
      }
    } else {
      // Fallback to strict ISO 19650 check
      namingCompliant = namingService.validate(nameCode).valid;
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

    // Apply project-wide georeferencing coordinate overrides if configured
    if (ext.toLowerCase() === '.ifc' && project && (
      project.mapEasting !== null ||
      project.mapNorthing !== null ||
      project.mapHeight !== null ||
      project.mapCrs !== null
    )) {
      console.log(`[Upload] 🌍 Project coordinate override active. Preprocessing ${newFilename}...`);
      const tempOutPath = `${newPath}.geo-override.tmp`;
      try {
        const modified = await preprocessIfcFile(newPath, tempOutPath, {
          mapEasting: project.mapEasting,
          mapNorthing: project.mapNorthing,
          mapHeight: project.mapHeight,
          mapCrs: project.mapCrs,
        });
        if (modified) {
          await fs.unlink(newPath).catch(() => {});
          await fs.rename(tempOutPath, newPath);
          console.log(`[Upload] 🌍 Successfully wrote georeference-overridden IFC file to disk.`);
        } else {
          // No replacements occurred, clean up temp file
          await fs.unlink(tempOutPath).catch(() => {});
          console.log(`[Upload] 🌍 Preprocessing completed, but no georeference records found to override.`);
        }
      } catch (err: any) {
        console.error(`[Upload] ❌ Failed to preprocess coordinates:`, err.message);
        await fs.unlink(tempOutPath).catch(() => {});
      }
    }

    // Read the binary file data to store in database as a fallback
    const fileData = await fs.readFile(newPath);

    const mimeType = ext === '.ifc' ? 'application/x-step'
      : ext === '.pdf' ? 'application/pdf'
      : 'application/octet-stream';

    // Upload to Google Drive if configured
    let driveFileId = '';
    if (project.driveRootId) {
      try {
        let targetFolderId = undefined;
        
        // 1. Try to get the mapped driveFolderId from the selected ProjectFolder
        if (folderId) {
          const pFolder = await prisma.projectFolder.findUnique({ where: { id: folderId } });
          if (pFolder?.driveFolderId) {
            targetFolderId = pFolder.driveFolderId;
          }
        }

        // 2. Fallback to hardcoded WIP CDE_FOLDERS if no folderId or mapping exists
        if (!targetFolderId) {
          targetFolderId = await getOrCreateUploadFolder(
            project.driveRootId,
            project.name,
            CDE_FOLDERS.WIP,
            discipline || 'GEN'
          );
        }

        if (targetFolderId) {
          const driveFile = await googleDriveService.uploadFile({
            fileName: newFilename,
            mimeType,
            body: fileData,
            parentFolderId: targetFolderId,
          });
          driveFileId = driveFile.id || '';
          console.log(`[Upload] ✅ Uploaded ${newFilename} to Google Drive (Folder ID: ${targetFolderId})`);
        }
      } catch (err: any) {
        console.error('[Upload] Failed to upload to Google Drive:', err.message);
      }
    }

    const validPrismaDisciplines = ['ARC','STR','MEP','ELE','PLB','FPR','LDS','CIV','GEN'];
    const prismaDiscipline = validPrismaDisciplines.includes(discipline) ? discipline : 'GEN';

    const document = await prisma.document.create({
      data: {
        projectId: finalProjectId,
        folderId: folderId || null,
        nameCode,
        discipline: prismaDiscipline as Discipline,
        level: level || 'L00',
        docType: docType || 'MO',
        fileName: file.originalname,
        fileSize: BigInt(file.size),
        mimeType,
        filePath: newPath,
        fileData,
        relativePath: relativePath || null,
        uploaderId: req.user!.userId,
        revision: 'P01.01',
        status: 'WIP',
        suitabilityCode: 'S0',
        namingCompliant,
        driveFileId,
      },
    });

    await prisma.documentVersion.create({
      data: {
        documentId: document.id,
        revision: 'P01.01',
        driveFileId,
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
          await handlePostConversion(document.id, finalProjectId, result);
          console.log(`[Upload] ✅ Fragment ready and uploaded: ${nameCode} (${result.sizeReduction} smaller, ${(result.durationMs / 1000).toFixed(1)}s)`);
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
documentRouter.get(['/:id/download', '/:id/file'], async (req: AuthRequest, res) => {
  try {
    const doc = await prisma.document.findUnique({
      where: { id: req.params.id as string },
      include: { uploader: { select: { companyId: true } } }
    });
    if (!doc) { res.status(404).json({ error: 'Not found' }); return; }

    // Visibility Guard: WIP and REJECTED files are only visible to the same company
    if (['WIP', 'REJECTED'].includes(doc.status)) {
      const reqUser = await prisma.user.findUnique({
        where: { id: req.user!.userId },
        select: { companyId: true }
      });
      if (!reqUser?.companyId || reqUser.companyId !== doc.uploader.companyId) {
        res.status(403).json({ error: 'Forbidden: Bạn không có quyền truy cập tài liệu nội bộ (WIP) của công ty khác.' });
        return;
      }
    }

    const ext = doc.fileName ? path.extname(doc.fileName) : '';
    res.setHeader('Content-Disposition', `attachment; filename="${doc.nameCode}${ext}"`);
    res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');

    // Try to serve from local disk first
    if (doc.filePath) {
      const resolvedPath = path.resolve(doc.filePath);
      // Security check: prevent path traversal
      if (resolvedPath.startsWith(path.resolve(UPLOADS_DIR))) {
        try {
          await fs.access(resolvedPath);
          const { createReadStream } = await import('fs');
          createReadStream(resolvedPath).pipe(res);
          return;
        } catch {
          // File missing on disk, fall back to database
        }
      }
    }

    // Fall back to database blob
    if (doc.fileData) {
      res.send(Buffer.from(doc.fileData));
      return;
    }

    res.status(404).json({ error: 'Tập tin không tồn tại trên máy chủ và cơ sở dữ liệu' });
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
      let isOwnerPublishing = false;
      if (status === 'PUBLISHED') {
        const reqUser = await prisma.user.findUnique({
          where: { id: req.user!.userId },
          select: { companyId: true }
        });
        const userCompanyId = reqUser?.companyId;
        if (userCompanyId) {
          const projectCompany = await prisma.projectCompany.findUnique({
            where: {
              projectId_companyId: {
                projectId: doc.projectId,
                companyId: userCompanyId
              }
            }
          });
          if (projectCompany?.role === 'OWNER') {
            isOwnerPublishing = true;
          }
        }
      }
      if (!isOwnerPublishing) {
        res.status(403).json({ error: 'Viewers are not allowed to update status' });
        return;
      }
    }

    // Verify project membership (ADMIN bypasses)
    const isMember = req.user!.role === 'ADMIN' || await prisma.projectMember.findUnique({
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

    // 1. Issue/Workflow Constraint: block APPROVED or PUBLISHED if open issues exist
    if (['APPROVED', 'PUBLISHED'].includes(status)) {
      const openIssuesCount = await prisma.issue.count({
        where: { documentId: id, status: 'OPEN' }
      });
      if (openIssuesCount > 0) {
        res.status(400).json({
          error: `Không thể duyệt hoặc xuất bản tài liệu vì đang có ${openIssuesCount} Issue (lỗi kỹ thuật) chưa đóng (OPEN).`
        });
        return;
      }
    }

    // 2. Owner Check: only OWNER company representatives can transition to PUBLISHED
    if (status === 'PUBLISHED') {
      const reqUser = await prisma.user.findUnique({
        where: { id: req.user!.userId },
        select: { companyId: true }
      });
      const userCompanyId = reqUser?.companyId;
      if (!userCompanyId) {
        res.status(403).json({ error: 'Forbidden: Bạn không thuộc công ty nào nên không thể xuất bản' });
        return;
      }

      const projectCompany = await prisma.projectCompany.findUnique({
        where: {
          projectId_companyId: {
            projectId: doc.projectId,
            companyId: userCompanyId
          }
        }
      });
      if (projectCompany?.role !== 'OWNER') {
        res.status(403).json({ error: 'Chỉ đại diện Chủ đầu tư (Appointing Party - OWNER) mới được phép xuất bản tài liệu' });
        return;
      }
    }

    // 3. Dynamic Approval Matrix: check ApprovalRule for APPROVED or REJECTED status
    if (['APPROVED', 'REJECTED'].includes(status)) {
      const docFull = await prisma.document.findUnique({ where: { id }, select: { discipline: true } });
      const rule = await prisma.approvalRule.findUnique({
        where: {
          projectId_discipline: {
            projectId: doc.projectId,
            discipline: docFull!.discipline as string
          }
        }
      });

      if (rule) {
        if (rule.userId) {
          if (req.user!.userId !== rule.userId) {
            res.status(403).json({ error: `Chỉ người dùng được chỉ định phê duyệt bộ môn ${docFull!.discipline} mới được phê duyệt/từ chối tài liệu này` });
            return;
          }
        } else {
          if (req.user!.role !== rule.role) {
            res.status(403).json({ error: `Chỉ tài khoản có vai trò ${rule.role} mới được phê duyệt/từ chối bộ môn ${docFull!.discipline}` });
            return;
          }
        }
      } else {
        // Default check
        if (!['ADMIN', 'BIM_MANAGER'].includes(req.user!.role)) {
          res.status(403).json({ error: 'Chỉ BIM Manager hoặc Admin được phép phê duyệt/từ chối tài liệu' });
          return;
        }
      }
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

// PATCH /api/documents/:id/move
documentRouter.patch('/:id/move', async (req: AuthRequest, res) => {
  try {
    const id = req.params.id as string;
    const targetFolderId = req.body.targetFolderId as string | null;

    const doc = await prisma.document.findUnique({ where: { id } });
    if (!doc) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }

    const isMember = req.user!.role === 'ADMIN' || await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId: doc.projectId, userId: req.user!.userId } },
    });
    if (!isMember) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    let targetDriveFolderId: string | null | undefined = undefined;
    let targetFolderName = 'Root';
    if (targetFolderId) {
      const targetFolder = await prisma.projectFolder.findUnique({ where: { id: targetFolderId } });
      if (!targetFolder) {
        res.status(404).json({ error: 'Target folder not found' });
        return;
      }
      targetDriveFolderId = targetFolder.driveFolderId;
      targetFolderName = targetFolder.name;
    } else {
      const project = await prisma.project.findUnique({ where: { id: doc.projectId } });
      if (project?.driveRootId) {
        const { googleDriveService, CDE_FOLDERS } = await import('../services/google-drive.service.js');
        targetDriveFolderId = await googleDriveService.getSubfolderId(project.driveRootId, CDE_FOLDERS.WIP);
      }
    }

    if (doc.driveFileId && targetDriveFolderId) {
      let currentDriveFolderId: string | null | undefined = undefined;
      if (doc.folderId) {
         const currentFolder = await prisma.projectFolder.findUnique({ where: { id: doc.folderId } });
         currentDriveFolderId = currentFolder?.driveFolderId;
      } else {
         const project = await prisma.project.findUnique({ where: { id: doc.projectId } });
         if (project?.driveRootId) {
           const { googleDriveService, CDE_FOLDERS } = await import('../services/google-drive.service.js');
           currentDriveFolderId = await googleDriveService.getSubfolderId(project.driveRootId, CDE_FOLDERS.WIP);
         }
      }

      if (currentDriveFolderId && currentDriveFolderId !== targetDriveFolderId) {
         const { googleDriveService } = await import('../services/google-drive.service.js');
         try {
           await googleDriveService.moveFile(doc.driveFileId, currentDriveFolderId, targetDriveFolderId);
           console.log(`[Google Drive] Moved file ${doc.fileName} to ${targetFolderName}`);
         } catch (err: any) {
           console.error('[Google Drive] Move file failed:', err.message);
         }
      }
    }

    const updatedDoc = await prisma.document.update({
      where: { id },
      data: { folderId: targetFolderId }
    });

    res.json(updatedDoc);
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
      select: {
        id: true,
        projectId: true,
        zoneId: true,
        nameCode: true,
        discipline: true,
        level: true,
        docType: true,
        revision: true,
        status: true,
        suitabilityCode: true,
        namingCompliant: true,
        driveFileId: true,
        fragFileId: true,
        fileName: true,
        fileSize: true,
        mimeType: true,
        filePath: true,
        uploaderId: true,
        description: true,
        isFragReady: true,
        createdAt: true,
        updatedAt: true,
        uploader: {
          select: {
            id: true,
            name: true,
            email: true,
            companyId: true,
            company: {
              select: {
                id: true,
                name: true
              }
            }
          }
        },
        project: { select: { id: true, name: true, code: true } },
        versions: {
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: {
            id: true,
            documentId: true,
            revision: true,
            driveFileId: true,
            fragFileId: true,
            fileSize: true,
            uploaderId: true,
            comment: true,
            createdAt: true,
          }
        },
      },
    });
    if (!doc) { res.status(404).json({ error: 'Document not found' }); return; }

    // Visibility Guard: WIP and REJECTED files are only visible to the same company
    if (['WIP', 'REJECTED'].includes(doc.status)) {
      const reqUser = await prisma.user.findUnique({
        where: { id: req.user!.userId },
        select: { companyId: true }
      });
      if (!reqUser?.companyId || reqUser.companyId !== doc.uploader.companyId) {
        res.status(403).json({ error: 'Forbidden: Bạn không có quyền truy cập tài liệu nội bộ (WIP) của công ty khác.' });
        return;
      }
    }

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
 
     await handlePostConversion(doc.id, doc.projectId, result);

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

    // Delete file from Google Drive if exists
    if (doc.driveFileId) {
      await googleDriveService.deleteFile(doc.driveFileId).catch(err => {
        console.error('Failed to delete file from Google Drive:', err.message);
      });
    }

    await prisma.document.delete({ where: { id: req.params.id as string } });
    auditService.logDocumentDelete(req.user!.userId, req.params.id as string, doc.nameCode);
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});
