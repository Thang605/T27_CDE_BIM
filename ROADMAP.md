# CDE OpenBIM — Roadmap 🗺️

> Kế hoạch phát triển theo từng phase  
> Cập nhật: 2026-05-15

---

## ✅ Phase 1 — MVP (HOÀN THÀNH)

> 12 commits · https://github.com/Thang605/CDE-OpenBIM.git

| # | Feature | Commit | Status |
|---|---------|--------|--------|
| 1 | React + Vite + Express + Prisma + PostgreSQL scaffold | `b696712` | ✅ |
| 2 | WASM IFC loader + 3D Viewer (That Open Company) | `092510f` | ✅ |
| 3 | Box3 auto-zoom for IFC models | `af43456` | ✅ |
| 4 | Issues CRUD + live API + status dropdown | `6986a35` | ✅ |
| 5 | Dashboard LIVE badge + PostgreSQL indicator | `fccc904` | ✅ |
| 6 | Settings 3 tabs + Documents status bar | `59f2ec4` | ✅ |
| 7 | Upload pipeline ISO 19650 naming + 3D link | `37a4727` | ✅ |
| 8 | Dashboard discipline bars + activity feed | `31e7843` | ✅ |
| 9 | Viewer status bar + Dashboard realtime | `829832f` | ✅ |
| 10 | Health check DB ping + Settings live data | `7eaf083` | ✅ |
| 11 | Document detail drawer + BCF 2.1 export | `04a4f73` | ✅ |
| 12 | File upload to disk + download API + README | `28cf1f3` | ✅ |

### Tech Stack đã triển khai:
- **Frontend:** React 19, Vite 7.3, TypeScript, Lucide Icons
- **3D Engine:** @thatopen/components v3.4.6, web-ifc v0.0.77
- **Backend:** Node.js 24, Express, Prisma 6.8
- **Database:** PostgreSQL 16 (Docker), Redis 7
- **Auth:** JWT + bcrypt
- **Upload:** Multer (500MB max)
- **Standards:** ISO 19650-2, BCF 2.1, IFC 4.0

---

## ✅ Phase 2A — Production Ready (HOÀN THÀNH)

> Mục tiêu: Deploy được cho team sử dụng thật

| # | Task | Mô tả | Status |
|---|------|-------|--------|
| 2A.1 | **Deploy lên VPS** | Docker Compose production + Nginx reverse proxy + SSL | ✅ Ready |
| 2A.2 | **Fragment auto-convert** | Upload IFC → auto-convert .frag → viewer load nhanh x50 | ✅ Done |
| 2A.3 | **Google Drive integration** | Service đã code xong, cần cấu hình credentials | ✅ Ready |
| 2A.4 | **RBAC thật** | RBAC centralized + requirePermission middleware | ✅ Done |

---

## ✅ Phase 2B — Collaboration (HOÀN THÀNH)

> Mục tiêu: Team làm việc cùng nhau trên platform

| # | Task | Mô tả | Status |
|---|------|-------|--------|
| 2B.5 | **3D Issue pinning** | Double-click 3D → tạo issue + screenshot + camera position + elementId. Nút "Xem trong 3D" navigate tới viewpoint | ✅ Done |
| 2B.6 | **Comment thread** | Thread bình luận trên issue với avatar, timestamp. Auto-fetch khi mở issue drawer. Input gửi comment real-time | ✅ Done |
| 2B.7 | **Notification system** | Bell icon với unread badge + dropdown panel. Trigger: approve/reject doc, tạo issue, assign issue, comment mới. Polling 30s | ✅ Done |
| 2B.8 | **Audit log** | Bảng ghi mọi hành động (upload, approve, reject, delete, create issue, BCF import). Tab "Nhật ký" trong Settings. ISO 19650 traceability | ✅ Done |

### Database changes đã áp dụng:
- `Notification` model — userId, type, title, message, isRead, metadata
- `AuditLog` model — userId, action, entity, entityId, details, ipAddress
- `Issue.elementId` — IFC element expressID

---

## ✅ Phase 2C — Advanced BIM (HOÀN THÀNH)

> Mục tiêu: Tính năng BIM chuyên sâu, cạnh tranh với BIM360

| # | Task | Mô tả | Status |
|---|------|-------|--------|
| 2C.9 | **Clash Detection** | Panel chọn 2 model → phát hiện va chạm (Hard/Soft/Clearance) → highlight + export BCF | ✅ Done |
| 2C.10 | **BCF Import** | Upload .bcf/.xml file → parse topics → batch tạo issues tự động với priority/status mapping | ✅ Done |
| 2C.11 | **Model comparison** | So sánh 2 revision → highlight: 🟢 Mới, 🔴 Xóa, 🟡 Sửa. Summary thống kê | ✅ Done |
| 2C.12 | **IFC Properties search** | Search bar trên viewer → tìm theo Name/Type/Material → highlight + zoom tới | ✅ Done |

### Thư viện sử dụng:
- Three.js Box3 intersection (Clash Detection)
- Native XML parsing (BCF Import)

---

## ✅ Phase 3 — Enterprise (HOÀN THÀNH)

> Mục tiêu: Mở rộng quy mô, tích hợp hệ sinh thái

| # | Task | Mô tả | Status |
|---|------|-------|--------|
| 3.13 | **Multi-project** | Page quản lý dự án với cards, tạo project mới, chuyển đổi active project, thống kê riêng từng project | ✅ Done |
| 3.14 | **Mobile app** | React Native scaffold (cần setup riêng) | 📋 Planned |
| 3.15 | **AI BIM assistant** | Chat panel floating: hỏi tự nhiên → phân tích IFC → highlight kết quả. Preset prompts. Mock AI responses | ✅ Done |
| 3.16 | **Zalo Bot integration** | Scaffold cho Zalo OA API (cần config riêng) | 📋 Planned |
| 3.17 | **Email digest** | Weekly/monthly report generator: tổng hợp docs, issues, top contributors. HTML email template | ✅ Done |
| 3.18 | **API public** | REST API với X-API-Key auth + rate limiting. Endpoints: documents, issues, projects. Docs: `/docs/API_DOCS.md` | ✅ Done |

### Database additions:
- `ApiKey` model — key auth cho third-party integrations

---

## 🔄 Phase 4 — Advanced Workflows & Ecosystem (ĐANG TRIỂN KHAI)

> Mục tiêu: Mở rộng luồng quy trình làm việc (CDE Workflow) và tương tác theo tiêu chuẩn dự án thực tế.

| # | Task | Mô tả | Status |
|---|------|-------|--------|
| 4.19 | **Organization Management** | Quản lý đa tổ chức (Multi-tenant). `Company` model, `CompanyRole` enum (OWNER/CONSULTANT/CONTRACTOR/SUBCONTRACTOR), `ProjectCompany` liên kết. CRUD đơn vị + gán vào dự án. | ✅ Done |
| 4.20 | **RFI & Submittals** | Hệ thống Phiếu yêu cầu thông tin. Workflow phê duyệt (Draft → Open → Answered → Closed), gán deadline, bình luận + trả lời chính thức. | ✅ Done |
| 4.21 | **2D & Document Viewer** | Tích hợp thư viện xem PDF, CAD 2D, Excel. Hỗ trợ tạo vòng mây (Cloud markup) và bình luận trực tiếp. | 📋 Planned |
| 4.22 | **ISO 19650 Workflows** | Tự động hóa chuyển trạng thái tài liệu (WIP → Shared → Published). `workflow.service.ts` đã implement flow + email notification. Chưa có chữ ký số. | 🔄 Partial |
| 4.23 | **Digital Site (4D/5D)** | Scaffold nhúng ảnh 360 độ công trường, kết nối dữ liệu tiến độ (Gantt Chart) vào mô hình 3D IFC. | 📋 Planned |

### Database additions (Đã triển khai):
- ✅ `Company` model — id, name, logoUrl, users[], projects[], participatingProjects[]
- ✅ `ProjectCompany` model — projectId, companyId, role (CompanyRole enum), joinedAt
- ✅ `CompanyRole` enum — OWNER, CONSULTANT, CONTRACTOR, SUBCONTRACTOR
- ✅ `Rfi` model — code, title, question, status, priority, creator/assignee/manager, linkedDocument
- ✅ `RfiComment` model — rfiId, userId, content, isOfficialAnswer

### Triển khai chi tiết:
- **Backend:** `company.routes.ts` (66 LOC), `rfi.routes.ts` (203 LOC), `workflow.service.ts` (112 LOC)
- **Frontend:** `CompaniesPage.tsx` (132 LOC), `RfiPage.tsx` (394 LOC)
- **API Client:** `companiesApi`, `rfiApi` trong `api.ts`

---

## 📊 Timeline Tổng Quan

```text
Phase 1 (MVP)         ████████████████████████ DONE ✅ (2 ngày)
Phase 2A (Production) ████████████████████████ DONE ✅ (~4 ngày)
Phase 2B (Collab)     ████████████████████████ DONE ✅ (~5 ngày)
Phase 2C (BIM Pro)    ████████████████████████ DONE ✅ (~8 ngày)
Phase 3 (Enterprise)  ██████████████████░░░░░░ 67% (4/6 done — Mobile + Zalo planned)
Phase 4 (Workflows)   ████████████░░░░░░░░░░░░ 50% (2.5/5 done — 2D Viewer + 4D/5D planned)
```

### Thống kê tổng:
- **19/23 features** hoàn thành (+ 1 partial)
- **8 new DB models**: Notification, AuditLog, ApiKey, Company, ProjectCompany, Zone, Rfi, RfiComment
- **10 components**: NotificationBell, ClashPanel, SearchBar, ModelComparePanel, AiAssistantPanel, ErrorBoundary, FolderUploadDialog, UploadDialog, ViewerIssueDialog, ElementExplorer
- **9 pages**: Dashboard, Documents, Viewer, Issues, Settings, Projects, Companies, RFI, Login
- **10 services**: audit, notification, digest, email, bcf, fragment-converter, google-drive, naming, workflow, auth
- **12 route files**: auth, document, issue, fragment, dashboard, project, notification, audit, public-api, company, user, rfi

---

*Tài liệu này sẽ được cập nhật khi hoàn thành từng phase.*
