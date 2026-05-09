# CDE OpenBIM 🏗️

> **Common Data Environment** — Nền tảng quản lý tài liệu BIM theo chuẩn ISO 19650 & OpenBIM

<div align="center">

![Version](https://img.shields.io/badge/v1.0.0--beta-blue?style=for-the-badge)
![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react)
![Node.js](https://img.shields.io/badge/Node.js-24-339933?style=flat-square&logo=nodedotjs)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript)
![Vite](https://img.shields.io/badge/Vite-7.3-646CFF?style=flat-square&logo=vite)
![Prisma](https://img.shields.io/badge/Prisma-6.8-2D3748?style=flat-square&logo=prisma)
![ISO](https://img.shields.io/badge/ISO_19650-Compliant-green?style=flat-square)

</div>

## ✨ Tính Năng Chính

### 📊 Dashboard — Real-time Analytics
- Stat cards kết nối PostgreSQL live (Tài liệu, Mô hình 3D, Issues, Thành viên)
- **Discipline progress bars** — Phân bổ theo bộ môn (ARC/STR/MEP)
- **Status breakdown** — Biểu đồ trạng thái WIP/PENDING/APPROVED/PUBLISHED
- **Activity feed** — Hoạt động gần đây (documents + issues merged)
- Tỷ lệ duyệt % tự động tính

### 📄 Quản lý Tài liệu ISO 19650
- 📝 **Auto-Naming Wizard** — Chọn dropdown → hệ thống tự tạo tên `PRJ01-ZN01-ARC-L01-MO-A-0001`
- 📤 **File Upload** — Multipart upload lưu file thật lên server (500MB max)
- 🔄 **Version Control** — Tự động nhảy revision (P01.01 → P01.02)
- ✅ **Approval Workflow** — 1-click Duyệt/Từ chối
- 📋 **Detail Drawer** — ISO 19650 breakdown + workflow timeline
- 🔍 **Search & Filter** — Theo bộ môn, trạng thái

### 🧊 BIM 3D Viewer (OpenBIM)
- **IFC 4.0** load trực tiếp trên trình duyệt (WebAssembly)
- 🔗 **Federation** — Gộp nhiều mô hình (ARC + STR + MEP)
- ✂️ **Clipping Planes** — Cắt theo X/Y/Z
- 📐 **Auto-zoom** — Box3-based camera fit
- 📸 **Screenshot export** — Chụp màn hình 3D
- 📋 **Properties Panel** — Click cấu kiện xem thuộc tính IFC
- Footer status bar (WebGL, model count, engine info)

### ⚠️ Issue Tracker & BCF
- ➕ **Create/Update/Delete** issues với description
- 🏷️ **Status workflow** — Mở → Đang xử lý → Đã xử lý → Đóng  
- 📊 **Stats dashboard** — 4 cards thống kê
- 📤 **BCF 2.1 Export** — File XML tương thích Revit, Navisworks, Tekla

### ⚙️ Settings & System
- 🏗️ **Project management** — ISO 19650 config, naming convention
- 👥 **Team members** — 5 roles (Admin, BIM Manager, Kỹ sư, Viewer)
- 🖥️ **System health** — PostgreSQL, Redis, API, WASM, Fragment (all live)
- 🔄 **Health check** — DB ping, uptime, version info

## 🚀 Quick Start

```bash
# 1. Clone
git clone https://github.com/Thang605/CDE-OpenBIM.git
cd CDE-OpenBIM

# 2. Install
npm install --workspaces

# 3. Start Database (Docker)
docker-compose up -d postgres redis

# 4. Configure .env
cp .env.example .env
# Edit .env with your settings

# 5. Run Migrations & Seed
cd server && npx prisma migrate dev && npm run db:seed

# 6. Start Development
cd .. && npm run dev
```

**Frontend:** http://localhost:5173  
**Backend:** http://localhost:3001  
**pgAdmin:** http://localhost:5050

### Demo Accounts
| Email | Password | Role |
|-------|----------|------|
| bim@abc-design.vn | password123 | BIM Manager |
| pham.mep@abc-design.vn | password123 | Kỹ sư MEP |
| le.str@abc-design.vn | password123 | Kỹ sư Kết cấu |

> 💡 Hoặc click "Truy cập Demo" trên login page để vào chế độ demo

## 🏗️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, Vite 7.3, TypeScript, Three.js, Lucide Icons |
| 3D Engine | @thatopen/components v3.4.6 (That Open Company) |
| 3D Format | web-ifc v0.0.77, IFC 4.0 (ADD2) |
| Backend | Node.js 24, Express, TypeScript |
| Database | PostgreSQL 16 (Prisma ORM 6.8) |
| Cache | Redis 7 |
| Auth | JWT + bcrypt |
| Upload | Multer (500MB max) |
| Standards | ISO 19650-2, BCF 2.1, OpenBIM |

## 📁 Project Structure

```
CDE-OpenBIM/
├── client/                        # React Frontend (Vite)
│   ├── src/
│   │   ├── pages/                # 5 pages
│   │   │   ├── LoginPage.tsx     # JWT auth + demo mode
│   │   │   ├── DashboardPage.tsx # Real-time stats
│   │   │   ├── DocumentsPage.tsx # ISO 19650 documents
│   │   │   ├── ViewerPage.tsx    # 3D BIM viewer
│   │   │   ├── IssuesPage.tsx    # Issue tracker + BCF
│   │   │   └── SettingsPage.tsx  # System config
│   │   ├── components/
│   │   │   ├── UploadDialog.tsx  # ISO naming wizard
│   │   │   └── Sidebar.tsx       # Navigation
│   │   ├── hooks/
│   │   │   └── useViewer.ts      # Three.js + IFC engine
│   │   ├── services/
│   │   │   └── api.ts            # REST client
│   │   └── index.css             # Design system
├── server/                        # Node.js Backend
│   ├── src/
│   │   ├── routes/               # 7 route modules
│   │   │   ├── auth.routes.ts    # Login/Register
│   │   │   ├── document.routes.ts # CRUD + Upload
│   │   │   ├── issue.routes.ts   # Issues CRUD
│   │   │   ├── fragment.routes.ts # IFC→Frag converter
│   │   │   ├── dashboard.routes.ts
│   │   │   └── project.routes.ts
│   │   ├── services/
│   │   │   ├── naming.service.ts # ISO 19650 naming
│   │   │   └── fragment-converter.service.ts
│   │   └── middleware/
│   │       └── auth.middleware.ts # JWT verification
│   └── prisma/
│       ├── schema.prisma         # Database schema
│       └── seed.ts               # Demo data
├── uploads/                       # Uploaded files storage
├── docker-compose.yml             # PostgreSQL + Redis + pgAdmin
├── .env.example                   # Environment template
└── package.json                   # Workspace config
```

## 🔧 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Health check + DB ping + uptime |
| POST | `/api/auth/login` | JWT login |
| POST | `/api/auth/register` | Create account |
| GET | `/api/documents` | List with filters |
| POST | `/api/documents/upload` | Upload file + create record |
| POST | `/api/documents/generate-name` | ISO 19650 naming |
| PATCH | `/api/documents/:id/status` | Approve/Reject |
| GET | `/api/documents/:id/download` | Download file |
| GET | `/api/issues` | List issues |
| POST | `/api/issues` | Create issue |
| PATCH | `/api/issues/:id` | Update status |
| GET | `/api/dashboard/stats` | Real-time statistics |
| GET | `/api/projects` | List projects |
| POST | `/api/fragments/convert` | IFC→Fragment conversion |

## 💰 Chi Phí Triển Khai

| Hạng mục | Chi phí |
|----------|---------|
| 3D Engine License | **0 VNĐ** (open source) |
| Server VPS (2CPU/4GB) | ~1-1.5 triệu/tháng |
| PostgreSQL | Included (Docker) |
| Redis | Included (Docker) |
| Domain + SSL | ~300K/năm |

## 📋 Roadmap

- [x] ISO 19650 naming convention
- [x] Document upload & approval workflow
- [x] BIM 3D Viewer (IFC 4.0)
- [x] Issue tracker with BCF export
- [x] Dashboard real-time analytics
- [x] System health monitoring
- [ ] Google Drive cloud storage
- [ ] Large file fragment optimization
- [ ] WebSocket real-time collaboration
- [ ] Mobile responsive design
- [ ] Production Docker deployment

---

<div align="center">

*Built with ❤️ for Vietnam's Construction Industry*

**v1.0.0-beta** · © 2026 CDE-OpenBIM · ISO 19650 Compliant

</div>
