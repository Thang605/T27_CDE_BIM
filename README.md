# CDE OpenBIM 🏗️

> **Common Data Environment** — Nền tảng quản lý tài liệu BIM theo chuẩn ISO 19650 & OpenBIM

<div align="center">

![Tech Stack](https://img.shields.io/badge/React-19-61DAFB?logo=react)
![Node.js](https://img.shields.io/badge/Node.js-24-339933?logo=nodedotjs)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript)
![License](https://img.shields.io/badge/License-Private-red)

</div>

## ✨ Tính Năng

### Module 1: Quản trị Tài liệu ISO 19650
- 📝 **Auto-Naming** — Kỹ sư chọn dropdown, hệ thống tự ghép tên chuẩn
- 🔄 **Version Control** — Tự động nhảy revision (P01.01 → P01.02)
- ✅ **1-Click Workflow** — WIP → Chờ duyệt → Approved → Published

### Module 2: BIM 3D Viewer (OpenBIM)
- 🧊 **Load IFC trực tiếp** trên trình duyệt (WebGL)
- 🔗 **Federation** — Gộp nhiều mô hình (ARC + STR + MEP)
- ✂️ **Clipping Planes, Measurement, Visibility**
- 📋 **Properties Panel** — Click cấu kiện xem thông số IFC

### Module 3: Issue Tracker & BCF
- 📸 **Visual Issue** — Double-click tạo issue + screenshot + camera position
- 📤 **Export BCF 2.1** — Tương thích Revit, Tekla, Navisworks

## 🚀 Quick Start

```bash
# 1. Clone & Install
cd CDE-OpenBIM
npm install --workspaces

# 2. Start Database
docker-compose up -d postgres redis

# 3. Run Migrations
cd server && npx prisma migrate dev --name init

# 4. Seed Data
npm run db:seed

# 5. Start Development
cd .. && npm run dev
```

**Frontend:** http://localhost:5173  
**Backend:** http://localhost:3001  
**pgAdmin:** http://localhost:5050

### Demo Accounts
| Email | Password | Role |
|-------|----------|------|
| admin@abc-design.vn | password123 | Admin |
| bim@abc-design.vn | password123 | BIM Manager |
| arc@abc-design.vn | password123 | Kỹ sư Kiến trúc |

## 🏗️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, Vite, TypeScript, Lucide Icons |
| 3D Engine | @thatopen/components (That Open Company) |
| Backend | Node.js, Express, TypeScript |
| Database | PostgreSQL 16 (Prisma ORM) |
| Queue | Redis + BullMQ |
| Storage | Google Drive API (Service Account) |
| Auth | JWT + bcrypt |

## 📁 Project Structure

```
CDE-OpenBIM/
├── client/                    # React Frontend
│   ├── src/
│   │   ├── pages/            # Dashboard, Documents, Viewer, Issues
│   │   ├── components/       # UploadDialog, etc.
│   │   └── index.css         # Design System
├── server/                    # Node.js Backend
│   ├── src/
│   │   ├── routes/           # API endpoints
│   │   ├── services/         # Business logic
│   │   └── middleware/       # Auth, RBAC
│   └── prisma/               # Database schema & seed
├── docker-compose.yml         # PostgreSQL + Redis
└── .env                       # Environment variables
```

## 💰 Chi Phí

| Hạng mục | Chi phí |
|----------|---------|
| Bản quyền 3D | **0 VNĐ** (mã nguồn mở) |
| Server VPS | ~1-1.5 triệu/tháng |
| Lưu trữ | Google Workspace có sẵn |

---

*Built with ❤️ for Vietnam's Construction Industry*
