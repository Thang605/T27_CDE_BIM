import prisma from '../config/database.js';
import { v4 as uuid } from 'uuid';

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
}): string {
  const commentsXml = issue.comments.map(c => `
    <Comment Guid="${uuid()}">
      <Date>${c.createdAt.toISOString()}</Date>
      <Author>${c.authorName}</Author>
      <Comment>${escapeXml(c.content)}</Comment>
    </Comment>`).join('');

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
  </Topic>
  <Viewpoints>
    <ViewPoint Guid="${uuid()}">
      <Viewpoint>viewpoint.bcfv</Viewpoint>
      <Snapshot>snapshot.png</Snapshot>
    </ViewPoint>
  </Viewpoints>
  ${commentsXml}
</Markup>`;
}

function viewpointXml(camera: {
  x: number; y: number; z: number;
  tx: number; ty: number; tz: number;
}): string {
  // Calculate direction vector
  const dx = camera.tx - camera.x;
  const dy = camera.ty - camera.y;
  const dz = camera.tz - camera.z;

  return `<?xml version="1.0" encoding="UTF-8"?>
<VisualizationInfo Guid="${uuid()}">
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
      });

      const viewpoint = issue.cameraX != null ? viewpointXml({
        x: issue.cameraX, y: issue.cameraY!, z: issue.cameraZ!,
        tx: issue.targetX || 0, ty: issue.targetY || 0, tz: issue.targetZ || 0,
      }) : null;

      return { guid, markup, viewpoint, screenshotUrl: issue.screenshotUrl };
    });

    return {
      version: bcfVersion(),
      entries: bcfEntries,
      totalIssues: issues.length,
    };
  },
};
