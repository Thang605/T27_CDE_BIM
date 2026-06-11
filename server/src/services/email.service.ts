import nodemailer from 'nodemailer';

/**
 * Email Service for CDE notifications
 * Sends emails when documents are approved, rejected, or issues are assigned
 */

function getTransporter() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.SMTP_PORT || '587'),
    secure: false,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASSWORD,
    },
  });
}

export const emailService = {
  async sendDocumentApproved(params: {
    to: string;
    documentName: string;
    approverName: string;
    revision: string;
  }) {
    if (!process.env.SMTP_USER) {
      console.log('[Email] SMTP not configured, skipping:', params);
      return;
    }

    const transporter = getTransporter();
    await transporter.sendMail({
      from: `"T27 CDE" <${process.env.SMTP_USER}>`,
      to: params.to,
      subject: `✅ Tài liệu đã được duyệt: ${params.documentName}`,
      html: `
        <div style="font-family: 'Inter', sans-serif; max-width: 500px; margin: 0 auto;">
          <h2 style="color: #22c55e;">✅ Tài liệu đã được duyệt</h2>
          <p><strong>Tài liệu:</strong> ${params.documentName}</p>
          <p><strong>Revision:</strong> ${params.revision}</p>
          <p><strong>Người duyệt:</strong> ${params.approverName}</p>
          <p>File đã được chuyển sang thư mục <strong>02_SHARED</strong> trên Google Drive.</p>
          <hr style="border-color: #e5e7eb;">
          <p style="font-size: 12px; color: #9ca3af;">T27 CDE - Môi trường dữ liệu chung | Công ty Cổ phần Tư vấn T27</p>
        </div>
      `,
    });
  },

  async sendIssueAssigned(params: {
    to: string;
    issueTitle: string;
    creatorName: string;
    priority: string;
  }) {
    if (!process.env.SMTP_USER) {
      console.log('[Email] SMTP not configured, skipping:', params);
      return;
    }

    const transporter = getTransporter();
    await transporter.sendMail({
      from: `"T27 CDE" <${process.env.SMTP_USER}>`,
      to: params.to,
      subject: `⚠️ Issue mới được giao: ${params.issueTitle}`,
      html: `
        <div style="font-family: 'Inter', sans-serif; max-width: 500px; margin: 0 auto;">
          <h2 style="color: #f59e0b;">⚠️ Issue mới được giao cho bạn</h2>
          <p><strong>Tiêu đề:</strong> ${params.issueTitle}</p>
          <p><strong>Mức độ:</strong> ${params.priority}</p>
          <p><strong>Người tạo:</strong> ${params.creatorName}</p>
          <p>Vui lòng đăng nhập CDE để xem chi tiết và xử lý.</p>
          <hr style="border-color: #e5e7eb;">
          <p style="font-size: 12px; color: #9ca3af;">T27 CDE - Môi trường dữ liệu chung | Công ty Cổ phần Tư vấn T27</p>
        </div>
      `,
    });
  },
};
