# Handoff Report — ISO 19650 Document Workflow Analysis (Milestone 1)

## 1. Observation
We examined the backend and frontend code in `c:\Dropbox\CDE-OpenBIM`. The specific locations and content observed:
- **`server/prisma/schema.prisma` (lines 150-156)**:
  ```prisma
  enum DocumentStatus {
    WIP           // 🟡 Work in Progress
    PENDING       // 🟠 Pending Review
    APPROVED      // 🟢 Approved (Shared)
    PUBLISHED     // 🔵 Published
    REJECTED      // 🔴 Rejected
  }
  ```
- **`server/src/routes/document.routes.ts` (lines 280-285)**:
  ```typescript
  const statusUpdateSchema = z.object({
    status: z.enum(['WIP', 'PENDING', 'APPROVED', 'PUBLISHED', 'REJECTED']),
    reason: z.string().optional(),
  });

  documentRouter.patch('/:id/status', requirePermission('document:approve') as any, async (req: AuthRequest, res) => {
  ```
- **`server/src/services/workflow.service.ts` (lines 12-30, 98-111)**:
  ```typescript
  export const workflowService = {
    async submitForReview(documentId: string, userId: string) {
      ...
      if (doc.status !== 'WIP') throw new Error('Document must be in WIP status to submit for review');
      ...
    },
    ...
    async publishDocument(documentId: string) {
      ...
      if (doc.status !== 'APPROVED') throw new Error('Document must be APPROVED before publishing');
      ...
    },
  };
  ```
- **`client/src/pages/DocumentsPage.tsx` (lines 21-27, 210-221, 343-349)**:
  ```typescript
  const STATUS_MAP: Record<string, { label: string; class: string }> = {
    WIP: { label: 'Đang làm', class: 'badge-wip' },
    PENDING: { label: 'Chờ duyệt', class: 'badge-pending' },
    APPROVED: { label: 'Đã duyệt', class: 'badge-approved' },
    PUBLISHED: { label: 'Xuất bản', class: 'badge-published' },
    REJECTED: { label: 'Từ chối', class: 'badge-rejected' },
  }
  ```
  And row action buttons:
  ```typescript
  {doc.status === 'PENDING' && (
    <>
      <button className="btn btn-ghost btn-sm" title="Duyệt" ...>
      ...
  ```
- **`client/src/index.css` (lines 23-28, 416-420)**: Defines status colors (e.g. `--status-wip`) and badge classes (e.g. `.badge-wip`).

---

## 2. Logic Chain
1. **Database Schema Support**: To support the `ARCHIVED` status, we must add `ARCHIVED` to the `DocumentStatus` enum in `schema.prisma`.
2. **Workflow Transitions**:
   - Transitioning `WIP` or `REJECTED` documents to `PENDING` requires editing `workflowService.submitForReview` to allow either status.
   - Archiving requires a new service method `workflowService.archiveDocument(documentId)` which transitions any non-ARCHIVED status to `ARCHIVED`.
   - Logging audit actions for archiving requires a new method `auditService.logDocumentArchive`.
3. **API Access Control**:
   - Placing `requirePermission('document:approve')` at the route middleware restricts the entire endpoint to `BIM_MANAGER` and `ADMIN`.
   - Since `ENGINEER` needs to transition status to `PENDING`, we must remove the route-level middleware and check permissions dynamically inside the PATCH handler:
     - Transition to `PENDING`: Allow `ENGINEER`, `BIM_MANAGER`, `ADMIN`.
     - Transition to `APPROVED`, `REJECTED`, `PUBLISHED`, `ARCHIVED`: Restrict to `BIM_MANAGER`, `ADMIN`.
4. **Frontend Tab Mapping & Filtering**:
   - Tab WIP maps to `WIP`, `PENDING`, `REJECTED`.
   - Tab Shared maps to `APPROVED`.
   - Tab Published maps to `PUBLISHED`.
   - Tab Archived maps to `ARCHIVED`.
   - A folder-styled tab bar UI must set `activeTab`, which filters `docs` array matching the exact mapping.
5. **Action Buttons**:
   - Read the user object from `localStorage` (`localStorage.getItem('user')`) to obtain their role.
   - Display actions (Approve, Reject, Publish, Archive, Request Review) in both the table rows and document detail drawer depending on the user's role and document status.

---

## 3. Caveats
- Direct folder operations in Google Drive were not implemented/mocked during this phase; the `driveFileId` transition logic should be updated in Milestone 2 when actual Drive directory mappings are configured.
- The `UserRole` configuration was assumed to be persistent and correct in `localStorage`.

---

## 4. Conclusion & Proposed Code Modifications
We propose modifying 6 files. Below are the precise details of these proposed changes.

### Files to Modify
1. `server/prisma/schema.prisma`
2. `server/src/services/workflow.service.ts`
3. `server/src/services/audit.service.ts`
4. `server/src/routes/document.routes.ts`
5. `client/src/pages/DocumentsPage.tsx`
6. `client/src/index.css`

### Proposed Code Modifications

#### 1) `server/prisma/schema.prisma`
Add `ARCHIVED` to the `DocumentStatus` enum:
```prisma
// server/prisma/schema.prisma (Lines 150-156)
enum DocumentStatus {
  WIP           // 🟡 Work in Progress
  PENDING       // 🟠 Pending Review
  APPROVED      // 🟢 Approved (Shared)
  PUBLISHED     // 🔵 Published
  REJECTED      // 🔴 Rejected
  ARCHIVED      // 📁 Archived
}
```

#### 2) `server/src/services/workflow.service.ts`
Add support for `REJECTED` in `submitForReview` and add `archiveDocument` method:
```typescript
// server/src/services/workflow.service.ts (Replace submitForReview starting at line 16)
  async submitForReview(documentId: string, userId: string) {
    const doc = await prisma.document.findUnique({
      where: { id: documentId },
      include: { project: true },
    });

    if (!doc) throw new Error('Document not found');
    if (doc.status !== 'WIP' && doc.status !== 'REJECTED') {
      throw new Error('Document must be in WIP or REJECTED status to submit for review');
    }

    return prisma.document.update({
      where: { id: documentId },
      data: { status: 'PENDING' },
    });
  },

// Add archiveDocument method inside workflowService (e.g. before line 111)
  async archiveDocument(documentId: string) {
    const doc = await prisma.document.findUnique({ where: { id: documentId } });
    if (!doc) throw new Error('Document not found');
    if (doc.status === 'ARCHIVED') throw new Error('Document is already archived');

    return prisma.document.update({
      where: { id: documentId },
      data: { status: 'ARCHIVED' },
    });
  },
```

#### 3) `server/src/services/audit.service.ts`
Add convenience logging method for archiving:
```typescript
// server/src/services/audit.service.ts (Add after line 54)
  async logDocumentArchive(userId: string, docId: string, nameCode: string, ip?: string) {
    return this.logAction({ userId, action: 'ARCHIVE', entity: 'document', entityId: docId, details: { nameCode }, ipAddress: ip });
  }
```

#### 4) `server/src/routes/document.routes.ts`
Modify schema validation and permission checks in PATCH `/api/documents/:id/status`:
```typescript
// server/src/routes/document.routes.ts (Replace statusUpdateSchema starting at line 280)
const statusUpdateSchema = z.object({
  status: z.enum(['WIP', 'PENDING', 'APPROVED', 'PUBLISHED', 'REJECTED', 'ARCHIVED']),
  reason: z.string().optional(),
});

// Remove requirePermission middleware and handle dynamically
documentRouter.patch('/:id/status', async (req: AuthRequest, res) => {
  try {
    const id = req.params.id as string;
    const parsed = statusUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid status', details: parsed.error.flatten() });
      return;
    }
    const { status, reason } = parsed.data;
    const userRole = req.user!.role;

    // Check permissions dynamically
    if (status === 'PENDING') {
      if (userRole !== 'ENGINEER' && userRole !== 'BIM_MANAGER' && userRole !== 'ADMIN') {
        res.status(403).json({ error: 'Permission denied: cannot request review' });
        return;
      }
    } else {
      if (userRole !== 'BIM_MANAGER' && userRole !== 'ADMIN') {
        res.status(403).json({ error: 'Permission denied: insufficient role to update status' });
        return;
      }
    }

    let document;
    const doc = await prisma.document.findUnique({ where: { id }, select: { nameCode: true, uploaderId: true } });
    if (status === 'APPROVED') {
      document = await workflowService.approveDocument(id, req.user!.userId);
      auditService.logDocumentApprove(req.user!.userId, id, doc?.nameCode || '');
      if (doc) notificationService.notifyDocumentApproved(req.user!.userId, { id, nameCode: doc.nameCode, uploaderId: doc.uploaderId });
    } else if (status === 'REJECTED') {
      document = await workflowService.rejectDocument(id, req.user!.userId, reason || 'Không đạt yêu cầu');
      auditService.logDocumentReject(req.user!.userId, id, doc?.nameCode || '', reason || '');
      if (doc) notificationService.notifyDocumentRejected(req.user!.userId, { id, nameCode: doc.nameCode, uploaderId: doc.uploaderId }, reason || '');
    } else if (status === 'PENDING') {
      document = await workflowService.submitForReview(id, req.user!.userId);
    } else if (status === 'PUBLISHED') {
      document = await workflowService.publishDocument(id);
    } else if (status === 'ARCHIVED') {
      document = await workflowService.archiveDocument(id);
      auditService.logDocumentArchive(req.user!.userId, id, doc?.nameCode || '');
    } else {
      document = await prisma.document.update({ where: { id }, data: { status } });
    }

    res.json(document);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});
```

#### 5) `client/src/pages/DocumentsPage.tsx`
Update frontend tabs, status map, filters, and actions:
```typescript
// Add ARCHIVED to STATUS_MAP (around line 21)
const STATUS_MAP: Record<string, { label: string; class: string }> = {
  WIP: { label: 'Đang làm', class: 'badge-wip' },
  PENDING: { label: 'Chờ duyệt', class: 'badge-pending' },
  APPROVED: { label: 'Đã duyệt', class: 'badge-approved' },
  PUBLISHED: { label: 'Xuất bản', class: 'badge-published' },
  REJECTED: { label: 'Từ chối', class: 'badge-rejected' },
  ARCHIVED: { label: 'Lưu trữ', class: 'badge-archived' },
}

// Add state for active tab and map statuses inside DocumentsPage (around line 34)
export default function DocumentsPage() {
  const [activeTab, setActiveTab] = useState<'WIP' | 'SHARED' | 'PUBLISHED' | 'ARCHIVED'>('WIP')
  // ... other states ...

  const currentUser = JSON.parse(localStorage.getItem('user') || '{"name":"Demo User","role":"BIM_MANAGER"}')
  const isApprover = ['ADMIN', 'BIM_MANAGER'].includes(currentUser.role)
  const isEngineer = currentUser.role === 'ENGINEER'

  const TAB_STATUSES: Record<string, string[]> = {
    WIP: ['WIP', 'PENDING', 'REJECTED'],
    SHARED: ['APPROVED'],
    PUBLISHED: ['PUBLISHED'],
    ARCHIVED: ['ARCHIVED'],
  }

  // Update handlers
  const handlePublish = async (docId: string, nameCode: string) => {
    try {
      await documentsApi.updateStatus(docId, 'PUBLISHED')
      showToast(`📤 Đã xuất bản: ${nameCode}`)
      fetchDocs()
    } catch (err: any) {
      showToast(err.message, 'error')
    }
  }

  const handleArchive = async (docId: string, nameCode: string) => {
    if (!confirm(`Bạn có chắc chắn muốn lưu trữ tài liệu ${nameCode}?`)) return
    try {
      await documentsApi.updateStatus(docId, 'ARCHIVED')
      showToast(`🗄️ Đã lưu trữ: ${nameCode}`)
      fetchDocs()
    } catch (err: any) {
      showToast(err.message, 'error')
    }
  }

  const handleRequestReview = async (docId: string, nameCode: string) => {
    try {
      await documentsApi.updateStatus(docId, 'PENDING')
      showToast(`⏳ Đã gửi yêu cầu duyệt: ${nameCode}`)
      fetchDocs()
    } catch (err: any) {
      showToast(err.message, 'error')
    }
  }

  // Update filtered list (around line 86)
  const filtered = docs.filter(d => {
    const matchSearch = !search || d.nameCode.toLowerCase().includes(search.toLowerCase()) || d.fileName.toLowerCase().includes(search.toLowerCase())
    const matchDisc = !filterDiscipline || d.discipline === filterDiscipline
    const matchTab = TAB_STATUSES[activeTab].includes(d.status)
    return matchSearch && matchDisc && matchTab
  })
```

Add Tab Selection UI above the Filter Bar:
```tsx
        {/* Tab Selection */}
        <div style={{ display: 'flex', borderBottom: '1px solid var(--border-primary)', marginBottom: 20, gap: 8 }}>
          {[
            { id: 'WIP', label: 'Work in Progress (WIP)', count: docs.filter(d => ['WIP', 'PENDING', 'REJECTED'].includes(d.status)).length, color: '#f59e0b', icon: '🔨' },
            { id: 'SHARED', label: 'Shared (Đã duyệt)', count: docs.filter(d => d.status === 'APPROVED').length, color: '#10b981', icon: '🤝' },
            { id: 'PUBLISHED', label: 'Published (Xuất bản)', count: docs.filter(d => d.status === 'PUBLISHED').length, color: '#8b5cf6', icon: '📤' },
            { id: 'ARCHIVED', label: 'Archived (Lưu trữ)', count: docs.filter(d => d.status === 'ARCHIVED').length, color: '#6b7280', icon: '🗄️' },
          ].map(tab => {
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '12px 16px',
                  background: isActive ? 'var(--bg-card)' : 'transparent',
                  border: 'none',
                  borderBottom: isActive ? `3px solid ${tab.color}` : '3px solid transparent',
                  cursor: 'pointer',
                  fontSize: 14,
                  fontWeight: isActive ? 700 : 500,
                  color: isActive ? 'var(--text-primary)' : 'var(--text-muted)',
                  transition: 'all 0.2s',
                  borderRadius: '4px 4px 0 0',
                }}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
                <span style={{
                  background: isActive ? `${tab.color}20` : 'var(--bg-tertiary)',
                  color: isActive ? tab.color : 'var(--text-muted)',
                  fontSize: 11,
                  padding: '2px 8px',
                  borderRadius: 10,
                  fontWeight: 600,
                }}>
                  {tab.count}
                </span>
              </button>
            )
          })}
        </div>
```

Update actions column in the main table:
```tsx
                  <td>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button className="btn btn-ghost btn-sm" title="Xem" onClick={() => setSelectedDoc(doc)}><Eye size={14} /></button>
                      {(doc.fileName?.endsWith('.ifc') || doc.docType === 'MO') && (
                        doc.isFragReady ? (
                          <button className="btn btn-ghost btn-sm" title="Xem 3D (Fragment sẵn sàng)" style={{ color: 'var(--color-success)' }}
                            onClick={() => navigate(`/viewer?model=${encodeURIComponent(doc.nameCode)}`)}>
                            <Zap size={14} />
                          </button>
                        ) : (
                          <button className="btn btn-ghost btn-sm" title="Xem 3D (Load IFC trực tiếp)" style={{ color: 'var(--color-primary)' }}
                            onClick={() => navigate(`/viewer?doc=${doc.id}&name=${encodeURIComponent(doc.nameCode)}`)}>
                            <Box size={14} />
                          </button>
                        )
                      )}
                      <button className="btn btn-ghost btn-sm" title="Download"><Download size={14} /></button>
                      
                      {/* Role-based action buttons */}
                      {isApprover && (
                        <>
                          {doc.status === 'PENDING' && (
                            <>
                              <button className="btn btn-ghost btn-sm" title="Duyệt" style={{ color: 'var(--color-success)' }}
                                onClick={() => handleApprove(doc.id, doc.nameCode)}>
                                <CheckCircle size={14} />
                              </button>
                              <button className="btn btn-ghost btn-sm" title="Từ chối" style={{ color: 'var(--color-danger)' }}
                                onClick={() => handleReject(doc.id, doc.nameCode)}>
                                <XCircle size={14} />
                              </button>
                            </>
                          )}
                          {doc.status === 'APPROVED' && (
                            <button className="btn btn-ghost btn-sm" title="Xuất bản" style={{ color: 'var(--color-primary)' }}
                              onClick={() => handlePublish(doc.id, doc.nameCode)}>
                              <Upload size={14} />
                            </button>
                          )}
                          {doc.status !== 'ARCHIVED' && (
                            <button className="btn btn-ghost btn-sm" title="Lưu trữ" style={{ color: 'var(--text-muted)' }}
                              onClick={() => handleArchive(doc.id, doc.nameCode)}>
                              <HardDrive size={14} />
                            </button>
                          )}
                        </>
                      )}

                      {isEngineer && ['WIP', 'REJECTED'].includes(doc.status) && (
                        <button className="btn btn-ghost btn-sm" title="Yêu cầu duyệt" style={{ color: 'var(--color-warning)' }}
                          onClick={() => handleRequestReview(doc.id, doc.nameCode)}>
                          <Clock size={14} />
                        </button>
                      )}
                    </div>
                  </td>
```

Update Drawer actions (around line 343):
```tsx
              {/* Actions */}
              <div style={{ display: 'flex', gap: 8, marginTop: 24, paddingTop: 20, borderTop: '1px solid var(--border-primary)' }}>
                {(selectedDoc.fileName?.endsWith('.ifc') || selectedDoc.docType === 'MO') && (
                  selectedDoc.isFragReady ? (
                    <button className="btn btn-primary btn-sm" onClick={() => { setSelectedDoc(null); navigate(`/viewer?model=${encodeURIComponent(selectedDoc.nameCode)}`) }}>
                      <Zap size={14} /> Xem 3D (Fragment)
                    </button>
                  ) : (
                    <button className="btn btn-primary btn-sm" onClick={() => { setSelectedDoc(null); navigate('/viewer') }}>
                      <Box size={14} /> Xem 3D
                    </button>
                  )
                )}
                <button className="btn btn-secondary btn-sm"><Download size={14} /> Tải xuống</button>
                
                {/* Role-based Drawer actions */}
                {isApprover && (
                  <>
                    {selectedDoc.status === 'PENDING' && (
                      <>
                        <button className="btn btn-sm" style={{ background: 'rgba(16,185,129,0.15)', color: '#10b981', border: 'none' }}
                          onClick={() => { handleApprove(selectedDoc.id, selectedDoc.nameCode); setSelectedDoc(null) }}>
                          <CheckCircle size={14} style={{ marginRight: 4 }} /> Duyệt
                        </button>
                        <button className="btn btn-sm" style={{ background: 'rgba(239,68,68,0.15)', color: '#ef4444', border: 'none' }}
                          onClick={() => { handleReject(selectedDoc.id, selectedDoc.nameCode); setSelectedDoc(null) }}>
                          <XCircle size={14} style={{ marginRight: 4 }} /> Từ chối
                        </button>
                      </>
                    )}
                    {selectedDoc.status === 'APPROVED' && (
                      <button className="btn btn-sm" style={{ background: 'rgba(59,130,246,0.15)', color: '#3b82f6', border: 'none' }}
                        onClick={() => { handlePublish(selectedDoc.id, selectedDoc.nameCode); setSelectedDoc(null) }}>
                        <Upload size={14} style={{ marginRight: 4 }} /> Xuất bản
                      </button>
                    )}
                    {selectedDoc.status !== 'ARCHIVED' && (
                      <button className="btn btn-sm" style={{ background: 'rgba(107,114,128,0.15)', color: '#6b7280', border: 'none' }}
                        onClick={() => { handleArchive(selectedDoc.id, selectedDoc.nameCode); setSelectedDoc(null) }}>
                        <HardDrive size={14} style={{ marginRight: 4 }} /> Lưu trữ
                      </button>
                    )}
                  </>
                )}

                {isEngineer && ['WIP', 'REJECTED'].includes(selectedDoc.status) && (
                  <button className="btn btn-sm" style={{ background: 'rgba(245,158,11,0.15)', color: '#f59e0b', border: 'none' }}
                    onClick={() => { handleRequestReview(selectedDoc.id, selectedDoc.nameCode); setSelectedDoc(null) }}>
                    <Clock size={14} style={{ marginRight: 4 }} /> Yêu cầu duyệt
                  </button>
                )}
              </div>
```

Update workflow timeline:
```typescript
              {/* Status Timeline */}
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>Workflow Timeline</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                  {['WIP', 'PENDING', 'APPROVED', 'PUBLISHED', 'ARCHIVED'].map((s, i) => {
                    const statusOrder = ['WIP', 'PENDING', 'APPROVED', 'PUBLISHED', 'ARCHIVED']
                    const currentIdx = selectedDoc.status === 'REJECTED' ? 0 : statusOrder.indexOf(selectedDoc.status)
                    const isCompleted = i <= currentIdx
                    const isCurrent = i === currentIdx
```

#### 6) `client/src/index.css`
Add archived design tokens and badge style:
```css
/* client/src/index.css (Add to :root around line 29) */
  --status-archived: #6b7280;

/* client/src/index.css (Add to badges section around line 421) */
.badge-archived { background: rgba(107, 114, 128, 0.15); color: var(--status-archived); }
```

---

## 5. Verification Method
1. **Prisma Schema & DB Migration**:
   - Run `npx prisma migrate dev --name add_archived_status` to apply enum changes.
   - Run `npx prisma generate` to update client types.
2. **Backend Unit Tests**:
   - Run tests using `npm test` or `jest` on the backend package to verify status changes.
   - Send mock requests using client UI or Postman to test role authorization:
     - Request from an ENGINEER account calling `PATCH /api/documents/:id/status` with `status: "PENDING"`. Expect `200 OK`.
     - Request from an ENGINEER account calling `PATCH /api/documents/:id/status` with `status: "APPROVED"`. Expect `403 Forbidden`.
     - Request from a BIM_MANAGER account calling `PATCH /api/documents/:id/status` with `status: "ARCHIVED"`. Expect `200 OK` and audit log insertion.
3. **Frontend Integration**:
   - Launch application, navigate to Documents Page.
   - Log in as Engineer: verify "Request Review" button appears for WIP documents and transitions state to PENDING. Verify tabs correctly filter list.
   - Log in as BIM Manager/Admin: verify "Approve", "Reject", "Publish", and "Archive" buttons appear and execute correctly. Verify "Archived" tab filters only ARCHIVED documents.
