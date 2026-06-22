import { google } from 'googleapis';
import { Readable } from 'stream';

/**
 * Google Drive Service
 * Uses Service Account to manage files in Shared Drive
 * 
 * Required env vars:
 * - GOOGLE_SERVICE_ACCOUNT_EMAIL
 * - GOOGLE_PRIVATE_KEY
 * - GOOGLE_SHARED_DRIVE_ID
 */

// CDE Folder structure on Google Drive
export const CDE_FOLDERS = {
  WIP: '01_WIP',
  SHARED: '02_SHARED',
  PUBLISHED: '03_PUBLISHED',
  ARCHIVED: '04_ARCHIVED',
} as const;

export const DISCIPLINE_NAMES: Record<string, string> = {
  GEN: 'GEN - General (Chung)',
  CIV: 'CIV - Civil (Đường - Hạ tầng)',
  STR: 'STR - Structure (Kết cấu)',
  ARC: 'ARC - Architecture (Kiến trúc)',
  MEP: 'MEP - Mechanical Electrical Plumbing (Cơ điện)',
  ELE: 'ELE - Electrical (Điện - Chiếu sáng)',
  PLB: 'PLB - Plumbing (Cấp thoát nước)',
  FPR: 'FPR - Fire Protection (Phòng cháy chữa cháy)',
  LDS: 'LDS - Landscape (Cảnh quan)',
  OTH: 'OTH - Others (Khác)',
};

function getAuth() {
  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET
  );
  oauth2Client.setCredentials({
    refresh_token: process.env.GOOGLE_REFRESH_TOKEN,
  });
  return oauth2Client;
}

function getDrive() {
  return google.drive({ version: 'v3', auth: getAuth() });
}

export const googleDriveService = {
  /**
   * Upload a file to Google Drive
   */
  async uploadFile(params: {
    fileName: string;
    mimeType: string;
    body: Readable | Buffer;
    parentFolderId: string;
  }) {
    const drive = getDrive();
    const res = await drive.files.create({
      requestBody: {
        name: params.fileName,
        parents: [params.parentFolderId],
      },
      media: {
        mimeType: params.mimeType,
        body: params.body instanceof Buffer ? Readable.from(params.body) : params.body,
      },
      supportsAllDrives: true,
      fields: 'id, name, size, mimeType, webViewLink',
    });
    return res.data;
  },

  /**
   * Move file between folders (e.g., WIP -> SHARED on approval)
   */
  async moveFile(fileId: string, fromFolderId: string, toFolderId: string) {
    const drive = getDrive();
    await drive.files.update({
      fileId,
      addParents: toFolderId,
      removeParents: fromFolderId,
      supportsAllDrives: true,
    });
  },

  /**
   * Download file content
   */
  async downloadFile(fileId: string): Promise<Readable> {
    const drive = getDrive();
    const res = await drive.files.get(
      { fileId, alt: 'media', supportsAllDrives: true },
      { responseType: 'stream' }
    );
    return res.data as unknown as Readable;
  },

  /**
   * Delete file from Google Drive
   */
  async deleteFile(fileId: string) {
    const drive = getDrive();
    await drive.files.delete({
      fileId,
      supportsAllDrives: true,
    });
  },

  /**
   * Create folder in Drive
   */
  async createFolder(name: string, parentId: string) {
    const drive = getDrive();
    const res = await drive.files.create({
      requestBody: {
        name,
        mimeType: 'application/vnd.google-apps.folder',
        parents: [parentId],
      },
      supportsAllDrives: true,
      fields: 'id, name',
    });
    return res.data;
  },

  /**
   * List files in a folder
   */
  async listFiles(folderId: string) {
    const drive = getDrive();
    const res = await drive.files.list({
      q: `'${folderId}' in parents and trashed = false`,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
      fields: 'files(id, name, size, mimeType, modifiedTime, webViewLink)',
    });
    return res.data.files || [];
  },

  /**
   * Get subfolder ID by name inside a parent folder
   */
  async getSubfolderId(parentFolderId: string, folderName: string): Promise<string | null> {
    const drive = getDrive();
    const res = await drive.files.list({
      q: `'${parentFolderId}' in parents and name = '${folderName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
      fields: 'files(id)',
    });
    return res.data.files?.[0]?.id || null;
  },

  /**
   * Setup CDE folder structure for a new project
   */
  async setupProjectFolders(projectName: string, rootDriveId: string) {
    // 1. Get or create CDE Root Folder (T27_CDE_BIM) inside Shared Drive Root
    let cdeRootId = await this.getSubfolderId(rootDriveId, 'T27_CDE_BIM');
    if (!cdeRootId) {
      const folder = await this.createFolder('T27_CDE_BIM', rootDriveId);
      cdeRootId = folder.id!;
    }

    // 2. Create Project Folder inside T27_CDE_BIM
    const projectFolder = await this.createFolder(projectName, cdeRootId);
    const folders: Record<string, string> = {};

    // 3. Create the 4 state folders inside the project folder
    for (const [key, name] of Object.entries(CDE_FOLDERS)) {
      const folder = await this.createFolder(name, projectFolder.id!);
      folders[key] = folder.id!;
    }

    return { projectFolderId: projectFolder.id, subFolders: folders };
  },

  async getOrCreateUploadFolder(params: {
    projectName: string;
    folderType: string;
    discipline: string;
    projectDriveRootId?: string | null;
  }): Promise<string | null> {
    const sharedDriveId = process.env.GOOGLE_SHARED_DRIVE_ID;
    const projectDriveRootId = params.projectDriveRootId;

    // Resolve descriptive folder name for discipline
    const discUpper = params.discipline.toUpperCase();
    const folderName = DISCIPLINE_NAMES[discUpper] || params.discipline;

    // Check if the root ID is the Shared Drive Root itself (or if it's missing)
    const isSharedDriveRoot = !projectDriveRootId || projectDriveRootId === sharedDriveId || projectDriveRootId === '1M3cPS8-Mxf0pjlNZZd2tQgeCPzoYeC3F' || projectDriveRootId === '1ClV74-uXNNMIM_jwck34rfuWPA7DcE8M';

    if (isSharedDriveRoot) {
      if (!sharedDriveId) {
        console.warn('[Google Drive] GOOGLE_SHARED_DRIVE_ID is not configured');
        return null;
      }
      // Full traversal starting from Shared Drive Root -> T27_CDE_BIM -> Project Name -> State Folder -> Discipline
      
      // 1. Get or create CDE Root Folder (T27_CDE_BIM) inside Shared Drive Root
      let cdeRootId = await this.getSubfolderId(sharedDriveId, 'T27_CDE_BIM');
      if (!cdeRootId) {
        const newFolder = await this.createFolder('T27_CDE_BIM', sharedDriveId);
        cdeRootId = newFolder.id || null;
      }
      if (!cdeRootId) return null;

      // 2. Get or create Project Folder inside T27_CDE_BIM
      let projectFolderId = await this.getSubfolderId(cdeRootId, params.projectName);
      if (!projectFolderId) {
        const newFolder = await this.createFolder(params.projectName, cdeRootId);
        projectFolderId = newFolder.id || null;
      }
      if (!projectFolderId) return cdeRootId;

      // 3. Get or create State Folder (e.g. 01_WIP) inside Project Folder
      let stateFolderId = await this.getSubfolderId(projectFolderId, params.folderType);
      if (!stateFolderId) {
        const newFolder = await this.createFolder(params.folderType, projectFolderId);
        stateFolderId = newFolder.id || null;
      }
      if (!stateFolderId) return projectFolderId;

      // 4. Get or create Discipline Folder (e.g. STR) inside State Folder
      let disciplineFolderId = await this.getSubfolderId(stateFolderId, folderName);
      if (!disciplineFolderId) {
        const newFolder = await this.createFolder(folderName, stateFolderId);
        disciplineFolderId = newFolder.id || null;
      }
      return disciplineFolderId || stateFolderId;
    } else {
      // Direct traversal from project folder: Project Folder -> State Folder -> Discipline
      
      // 1. Get or create State Folder inside Project Folder
      let stateFolderId = await this.getSubfolderId(projectDriveRootId!, params.folderType);
      if (!stateFolderId) {
        const newFolder = await this.createFolder(params.folderType, projectDriveRootId!);
        stateFolderId = newFolder.id || null;
      }
      if (!stateFolderId) return projectDriveRootId!;

      // 2. Get or create Discipline Folder inside State Folder
      let disciplineFolderId = await this.getSubfolderId(stateFolderId, folderName);
      if (!disciplineFolderId) {
        const newFolder = await this.createFolder(folderName, stateFolderId);
        disciplineFolderId = newFolder.id || null;
      }
      return disciplineFolderId || stateFolderId;
    }
  }
};
