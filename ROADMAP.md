# CDE OpenBIM — Roadmap 🗺️

> Kế hoạch phát triển theo từng phase  
> Cập nhật: 2026-05-10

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

## 🔶 Phase 2A — Production Ready

> Mục tiêu: Deploy được cho team sử dụng thật

| # | Task | Mô tả | Effort | Priority |
|---|------|-------|--------|----------|
| 2A.1 | **Deploy lên VPS** | Docker Compose full-stack: Nginx reverse proxy + Let's Encrypt SSL + custom domain. Cấu hình production build cho client + server. | 1 ngày | 🔴 Cao |
| 2A.2 | **Fragment auto-convert** | Khi upload file .ifc → tự động trigger `fragment-converter.service.ts` → tạo file .frag → viewer load nhanh x50 lần. ✅ Đã wire vào upload pipeline + Viewer load fragments từ server. | 1 ngày | ✅ Done |
| 2A.3 | **Google Drive integration** | Thay local disk bằng Google Drive API (Service Account). File lưu trên Drive → team có thể truy cập từ bất kỳ đâu. Cần: tạo Service Account, chia sẻ folder. | 1-2 ngày | 🟠 TB |
| 2A.4 | **RBAC thật** | Phân quyền chi tiết: Admin (full access), BIM Manager (duyệt tài liệu), Engineer (upload + xem), Viewer (chỉ xem). Middleware check role trên mỗi endpoint. | 1 ngày | 🟠 TB |

### Kỹ thuật cần chuẩn bị:
- VPS 2CPU/4GB RAM (DigitalOcean/Vultr ~1.5 triệu/tháng)
- Domain name + Cloudflare DNS
- Google Cloud Service Account (free tier đủ dùng)

---

## 🔷 Phase 2B — Collaboration

> Mục tiêu: Team làm việc cùng nhau trên platform

| # | Task | Mô tả | Effort | Priority |
|---|------|-------|--------|----------|
| 2B.5 | **3D Issue pinning** | Double-click trên cấu kiện 3D → popup tạo issue kèm: screenshot tự động, camera position (viewpoint), element ID. Khi mở issue → viewer tự navigate đến vị trí đó. | 2 ngày | 🔴 Cao |
| 2B.6 | **Comment thread** | Hệ thống bình luận trên document và issue. Hiển thị thread với avatar, timestamp, reply. Real-time update qua polling hoặc SSE. | 1 ngày | 🟠 TB |
| 2B.7 | **Notification system** | Bell icon trên topbar + dropdown danh sách thông báo. Trigger khi: ai đó duyệt/từ chối tài liệu, tạo issue mới, assign issue cho mình, comment mới. | 1 ngày | 🟠 TB |
| 2B.8 | **Audit log** | Bảng ghi lại mọi hành động: ai upload gì, ai duyệt gì, ai sửa gì, lúc nào. ISO 19650 yêu cầu traceability. Hiển thị trên Settings hoặc page riêng. | 1 ngày | 🟡 Thấp |

### Database changes cần thiết:
```prisma
model Notification {
  id        String   @id @default(uuid())
  userId    String
  type      String   // "DOCUMENT_APPROVED", "ISSUE_ASSIGNED", "COMMENT_NEW"
  title     String
  message   String
  isRead    Boolean  @default(false)
  metadata  Json?    // { documentId, issueId, etc. }
  createdAt DateTime @default(now())
  user      User     @relation(fields: [userId], references: [id])
}

model AuditLog {
  id        String   @id @default(uuid())
  userId    String
  action    String   // "CREATE", "UPDATE", "DELETE", "APPROVE"
  entity    String   // "document", "issue", "user"
  entityId  String
  details   Json?
  createdAt DateTime @default(now())
  user      User     @relation(fields: [userId], references: [id])
}
```

---

## 🟣 Phase 2C — Advanced BIM

> Mục tiêu: Tính năng BIM chuyên sâu, cạnh tranh với BIM360

| # | Task | Mô tả | Effort | Priority |
|---|------|-------|--------|----------|
| 2C.9 | **Clash Detection** | Load 2 model (VD: ARC + MEP) → so sánh bounding box → highlight các cấu kiện va chạm. Hiển thị danh sách clash + navigate trên viewer. Dùng Three.js raycasting hoặc OBF.ClashDetector. | 3-5 ngày | 🟡 TB |
| 2C.10 | **BCF Import** | Parse file .bcfzip → tạo issues tự động với viewpoint, screenshot, element mapping. Tương thích output từ Revit, Navisworks, Tekla. | 1 ngày | 🟠 TB |
| 2C.11 | **Model comparison** | So sánh 2 revision cùng model → highlight: cấu kiện mới (xanh), đã xóa (đỏ), đã sửa (vàng). Giúp reviewer thấy thay đổi nhanh. | 3 ngày | 🟡 Thấp |
| 2C.12 | **IFC Properties search** | Thanh tìm kiếm trên viewer: nhập "dầm D1" → highlight tất cả dầm D1 trên model. Filter theo material, type, level. | 1 ngày | 🟠 TB |

### Thư viện cần thêm:
- `@thatopen/components-front` (đã cài) — ClashDetector, BCFTopics
- `jszip` — Parse .bcfzip files

---

## 🔮 Phase 3 — Enterprise

> Mục tiêu: Mở rộng quy mô, tích hợp hệ sinh thái

| # | Task | Mô tả | Effort |
|---|------|-------|--------|
| 3.13 | **Multi-project** | Dashboard hiển thị nhiều dự án, switch project, so sánh tiến độ giữa các dự án | 2-3 ngày |
| 3.14 | **Mobile app** | React Native app cho site inspection: chụp ảnh → tạo issue → GPS location | 1-2 tuần |
| 3.15 | **AI BIM assistant** | Chat prompt: "Tìm tất cả dầm tầng 3 có section > 300mm" → highlight trên viewer | 2-3 ngày |
| 3.16 | **Zalo Bot integration** | Kết nối Multi-Agent Zalo infrastructure sẵn có → thông báo duyệt/issue qua Zalo group | 1 ngày |
| 3.17 | **Email digest** | Báo cáo tuần/tháng tự động gửi email: bao nhiêu tài liệu mới, issues chưa xử lý | 1 ngày |
| 3.18 | **API public** | REST API cho third-party integration (Revit plugin, AutoCAD plugin) | 2-3 ngày |

---

## 📊 Timeline Tổng Quan

```
Phase 1 (MVP)        ████████████████████████ DONE ✅ (2 ngày)
Phase 2A (Production) ████████░░░░░░░░░░░░░░ ~4-5 ngày
Phase 2B (Collab)     ░░░░░░░░████████░░░░░░ ~5 ngày  
Phase 2C (BIM Pro)    ░░░░░░░░░░░░░░░░██████ ~8-10 ngày
Phase 3 (Enterprise)  ░░░░░░░░░░░░░░░░░░░░░░ Tương lai
```

### Gợi ý ưu tiên theo mục đích:

**🎯 Demo cho khách hàng:**
> 2A.1 (Deploy) → 2A.2 (Fragment) → 2B.5 (3D Issue pinning)

**🏢 Dùng nội bộ team BIM:**
> 2A.3 (Google Drive) → 2A.4 (RBAC) → 2B.7 (Notification)

**💼 Bán sản phẩm SaaS:**
> 2A (full) → 2B (full) → 2C.9 (Clash) → 3.13 (Multi-project)

---

*Tài liệu này sẽ được cập nhật khi hoàn thành từng phase.*
