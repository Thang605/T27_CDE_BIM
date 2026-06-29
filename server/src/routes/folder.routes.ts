import { Router } from 'express';
import prisma from '../config/database.js';
import { authMiddleware, type AuthRequest } from '../middleware/auth.middleware.js';

export const folderRouter = Router();

folderRouter.use(authMiddleware as any);

// GET /api/folders?projectId=...
folderRouter.get('/', async (req: AuthRequest, res) => {
  try {
    const { projectId } = req.query;
    if (!projectId) {
      res.status(400).json({ error: 'Missing projectId' });
      return;
    }

    const folders = await prisma.projectFolder.findMany({
      where: { projectId: projectId as string },
      orderBy: { name: 'asc' },
    });

    res.json(folders);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/folders
folderRouter.post('/', async (req: AuthRequest, res) => {
  try {
    const { projectId, parentId, name, prefixCode } = req.body;
    if (!projectId || !name) {
      res.status(400).json({ error: 'Missing projectId or name' });
      return;
    }

    // Require project membership
    const member = req.user!.role === 'ADMIN' || await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: req.user!.userId } },
    });
    if (!member) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    let parentDriveId = project.driveRootId;
    if (parentId) {
      const parentFolder = await prisma.projectFolder.findUnique({ where: { id: parentId } });
      if (parentFolder?.driveFolderId) {
        parentDriveId = parentFolder.driveFolderId;
      }
    } else if (parentDriveId) {
      // If it's a root folder, put it inside 01_WIP instead of project root
      try {
        const { googleDriveService, CDE_FOLDERS } = await import('../services/google-drive.service.js');
        let wipFolderId = await googleDriveService.getSubfolderId(parentDriveId, CDE_FOLDERS.WIP);
        if (!wipFolderId) {
          const newFolder = await googleDriveService.createFolder(CDE_FOLDERS.WIP, parentDriveId);
          wipFolderId = newFolder.id || null;
        }
        if (wipFolderId) {
          parentDriveId = wipFolderId;
        }
      } catch (err) {
        console.error('Failed to get WIP folder', err);
      }
    }

    let driveFolderId = null;
    if (parentDriveId) {
      try {
        const { googleDriveService } = await import('../services/google-drive.service.js');
        const driveFolder = await googleDriveService.createFolder(name, parentDriveId);
        driveFolderId = driveFolder.id || null;
      } catch (err: any) {
        console.error('Failed to create folder in Google Drive:', err.message);
        // Continue creating DB record even if Drive fails
      }
    }

    const folder = await prisma.projectFolder.create({
      data: {
        projectId,
        parentId: parentId || null,
        name,
        prefixCode: prefixCode || null,
        driveFolderId,
      },
    });

    res.status(201).json(folder);
  } catch (error: any) {
    if (error.code === 'P2002') {
      res.status(400).json({ error: 'Thư mục đã tồn tại ở cấp này' });
      return;
    }
    res.status(500).json({ error: error.message });
  }
});

// POST /api/folders/import
folderRouter.post('/import', async (req: AuthRequest, res) => {
  try {
    const { projectId, treeData } = req.body;
    if (!projectId || !Array.isArray(treeData)) {
      res.status(400).json({ error: 'Missing projectId or invalid treeData' });
      return;
    }

    // Require project membership
    const member = req.user!.role === 'ADMIN' || await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: req.user!.userId } },
    });
    if (!member) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    // Recursive function to create/upsert folders
    const createFolders = async (nodes: any[], parentId: string | null = null, parentDriveId: string | null = null) => {
      const { googleDriveService } = await import('../services/google-drive.service.js');
      
      for (const node of nodes) {
        const name = node.label || node.name || 'Thư mục không tên';
        
        // 1. Check if folder already exists in DB
        let folder = await prisma.projectFolder.findFirst({
          where: {
            projectId,
            parentId,
            name,
          }
        });

        let driveFolderId = folder?.driveFolderId || null;

        // 2. Resolve Google Drive folder
        if (parentDriveId && !driveFolderId) {
          try {
            // Check if it already exists in Drive
            driveFolderId = await googleDriveService.getSubfolderId(parentDriveId, name);
            if (!driveFolderId) {
              // Create if not exists
              const driveFolder = await googleDriveService.createFolder(name, parentDriveId);
              driveFolderId = driveFolder.id || null;
            }
          } catch (err: any) {
            console.error(`Failed to resolve folder in Google Drive (import) for ${name}:`, err.message);
          }
        }

        // 3. Create or update DB record
        if (folder) {
          // Update driveFolderId if it was newly created
          if (driveFolderId && folder.driveFolderId !== driveFolderId) {
            folder = await prisma.projectFolder.update({
              where: { id: folder.id },
              data: { driveFolderId }
            });
          }
        } else {
          folder = await prisma.projectFolder.create({
            data: {
              projectId,
              parentId,
              name,
              prefixCode: node.prefixCode || null,
              driveFolderId,
            },
          });
        }

        // 4. Recurse for children
        if (node.children && Array.isArray(node.children) && node.children.length > 0) {
          await createFolders(node.children, folder.id, driveFolderId);
        }
      }
    };

    let rootDriveId = project.driveRootId;
    if (rootDriveId) {
      try {
        const { googleDriveService, CDE_FOLDERS } = await import('../services/google-drive.service.js');
        let wipFolderId = await googleDriveService.getSubfolderId(rootDriveId, CDE_FOLDERS.WIP);
        if (!wipFolderId) {
          const newFolder = await googleDriveService.createFolder(CDE_FOLDERS.WIP, rootDriveId);
          wipFolderId = newFolder.id || null;
        }
        if (wipFolderId) {
          rootDriveId = wipFolderId;
        }
      } catch (err) {
        console.error('Failed to get WIP folder for import', err);
      }
    }

    await createFolders(treeData, null, rootDriveId);

    res.status(201).json({ message: 'Nhập mẫu cấu trúc thành công' });
  } catch (error: any) {
    console.error('Folder Import Error:', error);
    res.status(500).json({ error: 'Lỗi khi nhập cấu trúc thư mục' });
  }
});

// PUT /api/folders/:id
folderRouter.put('/:id', async (req: AuthRequest, res) => {
  try {
    const id = req.params.id as string;
    const { name, prefixCode, parentId } = req.body;

    const existing = await prisma.projectFolder.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Folder not found' });
      return;
    }

    const member = req.user!.role === 'ADMIN' || await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId: existing.projectId, userId: req.user!.userId } },
    });
    if (!member) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const folder = await prisma.projectFolder.update({
      where: { id },
      data: {
        name: name !== undefined ? name : undefined,
        prefixCode: prefixCode !== undefined ? prefixCode : undefined,
        parentId: parentId !== undefined ? parentId : undefined,
      },
    });

    res.json(folder);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/folders/:id
folderRouter.delete('/:id', async (req: AuthRequest, res) => {
  try {
    const id = req.params.id as string;
    
    const existing = await prisma.projectFolder.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Folder not found' });
      return;
    }

    const member = req.user!.role === 'ADMIN' || await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId: existing.projectId, userId: req.user!.userId } },
    });
    if (!member) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    // Check if there are documents
    const docsCount = await prisma.document.count({ where: { folderId: id } });
    if (docsCount > 0) {
      res.status(400).json({ error: 'Không thể xóa thư mục đang chứa tài liệu' });
      return;
    }

    // Check if there are subfolders
    const subsCount = await prisma.projectFolder.count({ where: { parentId: id } });
    if (subsCount > 0) {
      res.status(400).json({ error: 'Không thể xóa thư mục đang chứa thư mục con' });
      return;
    }

    await prisma.projectFolder.delete({ where: { id } });
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});
