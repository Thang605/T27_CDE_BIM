/**
 * Email Digest Service
 * Generates weekly/monthly summary reports and sends via email.
 */

import prisma from '../config/database.js';

interface DigestData {
  period: string;
  fromDate: Date;
  toDate: Date;
  newDocuments: number;
  approvedDocuments: number;
  rejectedDocuments: number;
  newIssues: number;
  resolvedIssues: number;
  openIssues: number;
  activeUsers: number;
  topUploaders: { name: string; count: number }[];
}

class DigestService {
  /**
   * Generate digest data for a date range
   */
  async generateDigest(fromDate: Date, toDate: Date, period: string = 'weekly'): Promise<DigestData> {
    const dateFilter = { gte: fromDate, lte: toDate };

    const [
      newDocs, approvedDocs, rejectedDocs,
      newIssues, resolvedIssues, openIssues,
      topUploadersRaw,
    ] = await Promise.all([
      prisma.document.count({ where: { createdAt: dateFilter } }),
      prisma.document.count({ where: { updatedAt: dateFilter, status: 'APPROVED' } }),
      prisma.document.count({ where: { updatedAt: dateFilter, status: 'REJECTED' } }),
      prisma.issue.count({ where: { createdAt: dateFilter } }),
      prisma.issue.count({ where: { updatedAt: dateFilter, status: { in: ['RESOLVED', 'CLOSED'] } } }),
      prisma.issue.count({ where: { status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
      prisma.document.groupBy({
        by: ['uploaderId'],
        where: { createdAt: dateFilter },
        _count: { id: true },
        orderBy: { _count: { id: 'desc' } },
        take: 5,
      }),
    ]);

    // Resolve uploader names
    const uploaderIds = topUploadersRaw.map(u => u.uploaderId);
    const users = await prisma.user.findMany({
      where: { id: { in: uploaderIds } },
      select: { id: true, name: true },
    });
    const userMap = new Map(users.map(u => [u.id, u.name]));

    return {
      period,
      fromDate,
      toDate,
      newDocuments: newDocs,
      approvedDocuments: approvedDocs,
      rejectedDocuments: rejectedDocs,
      newIssues,
      resolvedIssues,
      openIssues,
      activeUsers: uploaderIds.length,
      topUploaders: topUploadersRaw.map(u => ({
        name: userMap.get(u.uploaderId) || 'Unknown',
        count: u._count.id,
      })),
    };
  }

  /**
   * Generate HTML email template for digest
   */
  generateEmailHtml(data: DigestData): string {
    const formatDate = (d: Date) => d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
    return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><style>
  body { font-family: 'Segoe UI', sans-serif; background: #f3f4f6; margin: 0; padding: 20px; }
  .container { max-width: 600px; margin: 0 auto; background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.1); }
  .header { background: linear-gradient(135deg, #3b82f6, #06d6a0); padding: 32px; color: white; text-align: center; }
  .header h1 { margin: 0; font-size: 24px; }
  .header p { margin: 8px 0 0; opacity: 0.9; }
  .content { padding: 32px; }
  .stats-grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 16px; margin: 24px 0; }
  .stat { text-align: center; padding: 16px; background: #f9fafb; border-radius: 8px; }
  .stat-value { font-size: 28px; font-weight: 800; color: #1f2937; }
  .stat-label { font-size: 12px; color: #6b7280; margin-top: 4px; }
  .section { margin: 24px 0; }
  .section h3 { font-size: 16px; color: #374151; margin-bottom: 12px; border-bottom: 2px solid #e5e7eb; padding-bottom: 8px; }
  .table { width: 100%; border-collapse: collapse; }
  .table td { padding: 8px 12px; border-bottom: 1px solid #f3f4f6; font-size: 14px; }
  .footer { padding: 24px; text-align: center; background: #f9fafb; color: #9ca3af; font-size: 12px; }
</style></head>
<body>
  <div class="container">
    <div class="header">
      <h1>📊 T27 CDE Digest</h1>
      <p>${data.period === 'weekly' ? 'Báo cáo tuần' : 'Báo cáo tháng'}: ${formatDate(data.fromDate)} — ${formatDate(data.toDate)}</p>
    </div>
    <div class="content">
      <div class="stats-grid">
        <div class="stat">
          <div class="stat-value">${data.newDocuments}</div>
          <div class="stat-label">Tài liệu mới</div>
        </div>
        <div class="stat">
          <div class="stat-value">${data.newIssues}</div>
          <div class="stat-label">Issues mới</div>
        </div>
        <div class="stat">
          <div class="stat-value">${data.openIssues}</div>
          <div class="stat-label">Issues đang mở</div>
        </div>
      </div>

      <div class="section">
        <h3>📄 Tài liệu</h3>
        <table class="table">
          <tr><td>Đã duyệt</td><td style="text-align:right;font-weight:700;color:#10b981">✅ ${data.approvedDocuments}</td></tr>
          <tr><td>Bị từ chối</td><td style="text-align:right;font-weight:700;color:#ef4444">❌ ${data.rejectedDocuments}</td></tr>
        </table>
      </div>

      <div class="section">
        <h3>⚠️ Issues</h3>
        <table class="table">
          <tr><td>Đã giải quyết</td><td style="text-align:right;font-weight:700;color:#10b981">✅ ${data.resolvedIssues}</td></tr>
          <tr><td>Đang mở</td><td style="text-align:right;font-weight:700;color:#f59e0b">⏳ ${data.openIssues}</td></tr>
        </table>
      </div>

      ${data.topUploaders.length > 0 ? `
      <div class="section">
        <h3>🏆 Top Contributors</h3>
        <table class="table">
          ${data.topUploaders.map((u, i) => `<tr><td>${['🥇','🥈','🥉','4️⃣','5️⃣'][i]} ${u.name}</td><td style="text-align:right;font-weight:600">${u.count} files</td></tr>`).join('')}
        </table>
      </div>` : ''}
    </div>
    <div class="footer">
      T27 CDE · Công ty Cổ phần Tư vấn T27 · ISO 19650 Compliant · © 2026
    </div>
  </div>
</body>
</html>`;
  }

  /**
   * Generate weekly digest (last 7 days)
   */
  async generateWeeklyDigest() {
    const toDate = new Date();
    const fromDate = new Date(toDate);
    fromDate.setDate(fromDate.getDate() - 7);
    const data = await this.generateDigest(fromDate, toDate, 'weekly');
    return { data, html: this.generateEmailHtml(data) };
  }

  /**
   * Generate monthly digest (last 30 days)
   */
  async generateMonthlyDigest() {
    const toDate = new Date();
    const fromDate = new Date(toDate);
    fromDate.setDate(fromDate.getDate() - 30);
    const data = await this.generateDigest(fromDate, toDate, 'monthly');
    return { data, html: this.generateEmailHtml(data) };
  }
}

export const digestService = new DigestService();
