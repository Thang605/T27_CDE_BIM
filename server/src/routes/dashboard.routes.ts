import { Router } from 'express';
import prisma from '../config/database.js';
import { authMiddleware } from '../middleware/auth.middleware.js';

const router = Router();
router.use(authMiddleware as any);

/**
 * GET /api/dashboard/stats
 * Get project overview statistics
 */
router.get('/stats', async (req, res) => {
  try {
    const { projectId } = req.query;
    const baseWhere = projectId ? { projectId: String(projectId) } : {};

    const [
      docCount,
      issueCount,
      userCount,
      companyCount,
      recentDocs,
      recentIssues,
      byDiscipline,
      byStatus,
      ifcCount,
      project,
    ] = await Promise.all([
      prisma.document.count({ where: baseWhere }),
      prisma.issue.count({ where: { ...baseWhere, status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
      prisma.projectMember.count(projectId ? { where: { projectId: String(projectId) } } : undefined),
      prisma.projectCompany.count(projectId ? { where: { projectId: String(projectId) } } : undefined),
      prisma.document.findMany({
        where: baseWhere,
        take: 5,
        orderBy: { updatedAt: 'desc' },
        select: {
          nameCode: true, status: true, updatedAt: true,
          uploader: { select: { name: true } },
        },
      }),
      prisma.issue.findMany({
        where: baseWhere,
        take: 5,
        orderBy: { createdAt: 'desc' },
        select: {
          title: true, status: true, createdAt: true,
          creator: { select: { name: true } },
        },
      }),
      prisma.document.groupBy({
        where: baseWhere,
        by: ['discipline'],
        _count: { id: true },
      }),
      prisma.document.groupBy({
        where: baseWhere,
        by: ['status'],
        _count: { id: true },
      }),
      prisma.document.count({ where: { ...baseWhere, mimeType: 'application/x-step' } }),
      projectId
        ? prisma.project.findUnique({ where: { id: String(projectId) }, select: { name: true, companyId: true } })
        : Promise.resolve(null),
    ]);

    // Build combined activity feed
    const docActivity = recentDocs.map(d => ({
      type: 'document',
      user: d.uploader.name,
      action: d.status === 'APPROVED' ? 'đã duyệt' : d.status === 'PUBLISHED' ? 'đã xuất bản' : 'đã upload',
      target: d.nameCode,
      status: d.status,
      time: d.updatedAt,
    }));

    const issueActivity = recentIssues.map((i: any) => ({
      type: 'issue',
      user: i.creator.name,
      action: i.status === 'RESOLVED' ? 'đã xử lý' : 'tạo issue',
      target: i.title,
      status: i.status,
      time: i.createdAt,
    }));

    const allActivity = [...docActivity, ...issueActivity]
      .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
      .slice(0, 8);

    res.json({
      projectName: project?.name ?? null,
      stats: {
        totalDocuments: docCount,
        totalModels: ifcCount,
        openIssues: issueCount,
        totalMembers: userCount,
        totalCompanies: companyCount + (project && (project as any).companyId ? 1 : 0),
      },
      disciplineProgress: byDiscipline.map(d => ({
        discipline: d.discipline,
        count: d._count.id,
      })),
      statusBreakdown: byStatus.map(s => ({
        status: s.status,
        count: s._count.id,
      })),
      recentActivity: allActivity,
    });
  } catch (err: any) {
    console.error('Dashboard stats error:', err);
    res.status(500).json({ error: err.message });
  }
});

export const dashboardRouter = router;
