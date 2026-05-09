import { google } from 'googleapis';
import type { Readable } from 'stream';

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

function getAuth() {
  return new google.auth.JWT({
    email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    scopes: ['https://www.googleapis.com/auth/drive'],
  });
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
        body: params.body,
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
   * Setup CDE folder structure for a new project
   */
  async setupProjectFolders(projectName: string, rootDriveId: string) {
    const projectFolder = await this.createFolder(projectName, rootDriveId);
    const folders: Record<string, string> = {};

    for (const [key, name] of Object.entries(CDE_FOLDERS)) {
      const folder = await this.createFolder(name, projectFolder.id!);
      folders[key] = folder.id!;
    }

    return { projectFolderId: projectFolder.id, subFolders: folders };
  },
};
