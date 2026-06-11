import prisma from '../config/database.js';
import { v4 as uuid } from 'uuid';
import JSZip from 'jszip';

/**
 * BCF (BIM Collaboration Format) 2.1 Service
 * Exports issues as .bcf files compatible with Revit, Tekla, Navisworks
 * 
 * BCF file structure (.bcf = ZIP):
 *   bcf.version
 *   {guid}/
 *     markup.bcf     (XML: topic, comments)
 *     viewpoint.bcfv (XML: camera position, clipping)
 *     snapshot.png   (screenshot)
 */

// XML template generators
function bcfVersion(): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<Version VersionId="2.1" xsi:noNamespaceSchemaLocation="version.xsd"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <DetailedVersion>2.1</DetailedVersion>
</Version>`;
}

function markupXml(issue: {
  guid: string;
  title: string;
  description: string;
  priority: string;
  status: string;
  creatorName: string;
  assigneeName: string;
  createdAt: Date;
  comments: { authorName: string; content: string; createdAt: Date }[];
  hasViewpoint?: boolean;
  hasSnapshot?: boolean;
}): string {
  const commentsXml = issue.comments.map(c => `
    <Comment Guid="${uuid()}">
      <Date>${c.createdAt.toISOString()}</Date>
      <Author>${c.authorName}</Author>
      <Comment>${escapeXml(c.content)}</Comment>
    </Comment>`).join('');

  const viewpointsXml = issue.hasViewpoint ? `
  <Viewpoints>
    <ViewPoint Guid="${uuid()}">
      <Viewpoint>viewpoint.bcfv</Viewpoint>${issue.hasSnapshot ? '\n      <Snapshot>snapshot.png</Snapshot>' : ''}
    </ViewPoint>
  </Viewpoints>` : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<Markup>
  <Header/>
  <Topic Guid="${issue.guid}" TopicType="Issue" TopicStatus="${issue.status}">
    <Title>${escapeXml(issue.title)}</Title>
    <Description>${escapeXml(issue.description)}</Description>
    <Priority>${issue.priority}</Priority>
    <CreationDate>${issue.createdAt.toISOString()}</CreationDate>
    <CreationAuthor>${escapeXml(issue.creatorName)}</CreationAuthor>
    <AssignedTo>${escapeXml(issue.assigneeName)}</AssignedTo>
  </Topic>${viewpointsXml}
  ${commentsXml}
</Markup>`;
}

function viewpointXml(camera: {
  x: number; y: number; z: number;
  tx: number; ty: number; tz: number;
}, elementId?: string | null): string {
  // Calculate direction vector
  const dx = camera.tx - camera.x;
  const dy = camera.ty - camera.y;
  const dz = camera.tz - camera.z;

  // BCF 2.1 Components: mark the related element as selected so
  // Revit/Navisworks/Tekla highlight it when the viewpoint opens
  const componentsXml = elementId ? `
  <Components>
    <Selection>
      <Component IfcGuid="${escapeXml(elementId)}" AuthoringToolId="${escapeXml(elementId)}" />
    </Selection>
  </Components>` : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<VisualizationInfo Guid="${uuid()}">${componentsXml}
  <PerspectiveCamera>
    <CameraViewPoint>
      <X>${camera.x}</X>
      <Y>${camera.y}</Y>
      <Z>${camera.z}</Z>
    </CameraViewPoint>
    <CameraDirection>
      <X>${dx}</X>
      <Y>${dy}</Y>
      <Z>${dz}</Z>
    </CameraDirection>
    <CameraUpVector>
      <X>0</X>
      <Y>0</Y>
      <Z>1</Z>
    </CameraUpVector>
    <FieldOfView>60</FieldOfView>
  </PerspectiveCamera>
</VisualizationInfo>`;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const bcfService = {
  /**
   * Generate BCF data for issues in a project
   * Returns array of {guid, markup, viewpoint} objects ready for ZIP packaging
   */
  async generateBcfData(projectId: string) {
    const issues = await prisma.issue.findMany({
      where: { projectId },
      include: {
        creator: { select: { name: true } },
        assignee: { select: { name: true } },
        comments: {
          include: { user: { select: { name: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    const bcfEntries = issues.map(issue => {
      const guid = issue.id;
      const hasViewpoint = issue.cameraX != null;
      const hasSnapshot = /^data:image\/(png|jpe?g);base64,/.test(issue.screenshotUrl || '');

      const markup = markupXml({
        guid,
        title: issue.title,
        description: issue.description || '',
        priority: issue.priority,
        status: issue.status,
        creatorName: issue.creator.name,
        assigneeName: issue.assignee?.name || 'Unassigned',
        createdAt: issue.createdAt,
        comments: issue.comments.map(c => ({
          authorName: c.user.name,
          content: c.content,
          createdAt: c.createdAt,
        })),
        hasViewpoint,
        hasSnapshot,
      });

      const viewpoint = issue.cameraX != null ? viewpointXml({
        x: issue.cameraX, y: issue.cameraY!, z: issue.cameraZ!,
        tx: issue.targetX || 0, ty: issue.targetY || 0, tz: issue.targetZ || 0,
      }, issue.elementId) : null;

      return { guid, markup, viewpoint, screenshotUrl: issue.screenshotUrl };
    });

    return {
      version: bcfVersion(),
      entries: bcfEntries,
      totalIssues: issues.length,
    };
  },

  /**
   * Package issues as a BCF 2.1 ZIP buffer (.bcf) — one folder per topic
   * with markup.bcf, viewpoint.bcfv and snapshot.png
   */
  async buildBcfZip(projectId: string): Promise<{ buffer: Buffer; totalIssues: number }> {
    const data = await this.generateBcfData(projectId);

    const zip = new JSZip();
    zip.file('bcf.version', data.version);

    for (const entry of data.entries) {
      const folder = zip.folder(entry.guid)!;
      folder.file('markup.bcf', entry.markup);
      if (entry.viewpoint) folder.file('viewpoint.bcfv', entry.viewpoint);

      // Screenshots are stored as data URLs (data:image/png;base64,...)
      const match = entry.screenshotUrl?.match(/^data:image\/(png|jpe?g);base64,(.+)$/);
      if (match) {
        folder.file('snapshot.png', match[2], { base64: true });
      }
    }

    const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    return { buffer, totalIssues: data.totalIssues };
  },
};
