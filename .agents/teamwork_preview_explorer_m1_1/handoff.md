# Investigation Handoff Report: ISO 19650 Document Workflow (Milestone 1)

## 1. Observation

During my investigation of the workspace `c:\Dropbox\CDE-OpenBIM`, I examined the following files:
*   **Database Schema**: `server/prisma/schema.prisma`
*   **Backend Routes**: `server/src/routes/document.routes.ts`
*   **Backend Services**: `server/src/services/workflow.service.ts`
*   **Frontend Components**: `client/src/pages/DocumentsPage.tsx`
*   **Global Styles**: `client/src/index.css`

Key observations:
1.  **`server/prisma/schema.prisma` (lines 150-156)**:
    ```prisma
    enum DocumentStatus {
      WIP           // 🟡 Work in Progress
      PENDING       // 🟠 Pending Review
      APPROVED      // 🟢 Approved (Shared)
      PUBLISHED     // 🔵 Published
      REJECTED      // 🔴 Rejected
    }
    ```
    The `DocumentStatus` enum contains only 5 statuses; it lacks the `ARCHIVED` status.
2.  **`server/src/routes/document.routes.ts` (lines 278-320)**:
    *   The `PATCH /api/documents/:id/status` endpoint currently requires `'document:approve'` permission, meaning only `ADMIN` and `BIM_MANAGER` roles can reach it:
        ```typescript
        documentRouter.patch('/:id/status', requirePermission('document:approve') as any, async (req: AuthRequest, res) => {
        ```
    *   The schema validation `statusUpdateSchema` does not include `ARCHIVED`.
    *   The handler maps transitions to `APPROVED`, `REJECTED`, `PENDING`, and `PUBLISHED` states, but lacks `ARCHIVED`.
3.  **`server/src/services/workflow.service.ts` (lines 16-29)**:
    *   `submitForReview` only allows transitioning from `WIP` to `PENDING`:
        ```typescript
        if (doc.status !== 'WIP') throw new Error('Document must be in WIP status to submit for review');
        ```
    *   The service does not yet have an `archiveDocument` workflow method.
4.  **`client/src/pages/DocumentsPage.tsx` (lines 21-27)**:
    *   `STATUS_MAP` does not define `ARCHIVED`.
    *   The page does not use `activeTab` or filter documents by folder/tabs (it lists all documents matching Search/Discipline).
    *   Actions cell in table (lines 210-221) and Drawer (lines 343-349) only display approve/reject controls when status is `PENDING`, without role-based restriction.
5.  **`client/src/index.css` (lines 24-28 & 416-420)**:
    *   Status colors variables and badge CSS classes are missing `ARCHIVED` support.

---

## 2. Logic Chain

Based on the observations:
*   To support the **ARCHIVED** container/status in ISO 19650, we must add `ARCHIVED` to the database enum `DocumentStatus` in `schema.prisma`.
*   Since `ENGINEER` needs to transition documents to `PENDING` (Request Review) from both `WIP` and `REJECTED` states:
    1.  The backend route `PATCH /api/documents/:id/status` must not be restricted at the route-level using `requirePermission('document:approve')`. It must perform role validation inside the handler.
    2.  The backend workflow service `submitForReview` must accept both `WIP` and `REJECTED` statuses.
*   To implement role-based controls, the backend must verify `req.user.role` so that `ENGINEER` can only update status to `PENDING`, while `ADMIN` and `BIM_MANAGER` can transition status to `APPROVED`, `PUBLISHED`, `REJECTED`, or `ARCHIVED`.
*   On the frontend `DocumentsPage.tsx`, we must define tab filters to segment documents into WIP (WIP, PENDING, REJECTED), Shared (APPROVED), Published (PUBLISHED), and Archived (ARCHIVED). We should display role-based controls based on the current user's role obtained from local storage.

---

## 3. Caveats

*   **Database Migrations**: Changing the Prisma enum requires executing `prisma migrate dev` to generate a database migration. Since we are in a read-only exploration role, we do not run migrations or write code.
*   **Third-party Storage Sync**: Archiving a document does not currently call third-party storage APIs (e.g., Google Drive) to move files, though a placeholder comment is suggested in the workflow service.

---

## 4. Conclusion

To implement the requirements, the following list of files must be modified, with the proposed changes detailed below:

### Affected Files
1.  `server/prisma/schema.prisma`
2.  `server/src/services/workflow.service.ts`
3.  `server/src/routes/document.routes.ts`
4.  `client/src/pages/DocumentsPage.tsx`
5.  `client/src/index.css` (optional for styling)

---

### Proposed Code Modifications

#### 1. Database Schema
File: `server/prisma/schema.prisma`

Add `ARCHIVED` to `DocumentStatus` enum:
```prisma
// Target: line 150-156
enum DocumentStatus {
  WIP           // 🟡 Work in Progress
  PENDING       // 🟠 Pending Review
  APPROVED      // 🟢 Approved (Shared)
  PUBLISHED     // 🔵 Published
  REJECTED      // 🔴 Rejected
  ARCHIVED      // 📦 Archived
}
```

#### 2. Workflow Service
File: `server/src/services/workflow.service.ts`

Modify `submitForReview` to allow transitioning from `REJECTED` to `PENDING`, and add `archiveDocument` method:
```typescript
// Target: lines 16-29 (submitForReview) and end of object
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

  /**
   * Archive document (Any status except ARCHIVED → ARCHIVED)
   */
  async archiveDocument(documentId: string, userId: string) {
    const doc = await prisma.document.findUnique({ where: { id: documentId } });
    if (!doc) throw new Error('Document not found');
    if (doc.status === 'ARCHIVED') throw new Error('Document is already archived');

    // Verify user has BIM_MANAGER or ADMIN role
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || !['BIM_MANAGER', 'ADMIN'].includes(user.role)) {
      throw new Error('Only BIM Manager or Admin can archive documents');
    }

    return prisma.document.update({
      where: { id: documentId },
      data: { status: 'ARCHIVED' },
    });
  },
```

#### 3. Backend Routes
File: `server/src/routes/document.routes.ts`

Modify the status validation schema, change route protection, and implement status transition permission checking inside the controller:
```typescript
// Target: lines 278-320
const statusUpdateSchema = z.object({
  status: z.enum(['WIP', 'PENDING', 'APPROVED', 'PUBLISHED', 'REJECTED', 'ARCHIVED']),
  reason: z.string().optional(),
});

documentRouter.patch('/:id/status', async (req: AuthRequest, res) => {
  try {
    const id = req.params.id as string;
    const parsed = statusUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid status', details: parsed.error.flatten() });
      return;
    }
    const { status, reason } = parsed.data;

    // Retrieve and verify user role permissions
    const userRole = req.user?.role;
    if (!userRole || userRole === 'VIEWER') {
      res.status(403).json({ error: 'Permission denied: VIEWER cannot change document status' });
      return;
    }

    // ENGINEER can only transition to PENDING (Request Review)
    if (userRole === 'ENGINEER' && status !== 'PENDING') {
      res.status(403).json({ error: 'Permission denied: ENGINEER can only change status to PENDING' });
      return;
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
      document = await workflowService.archiveDocument(id, req.user!.userId);
    } else {
      document = await prisma.document.update({ where: { id }, data: { status } });
    }

    res.json(document);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});
```

#### 4. Frontend Documents Page
File: `client/src/pages/DocumentsPage.tsx`

Apply active tab filter state, update status mapping, implement custom status handlers, display folder-like tabs, and render action buttons conditionally by role:
```typescript
// Add ARCHIVED to STATUS_MAP (line 21-27)
const STATUS_MAP: Record<string, { label: string; class: string }> = {
  WIP: { label: 'Đang làm', class: 'badge-wip' },
  PENDING: { label: 'Chờ duyệt', class: 'badge-pending' },
  APPROVED: { label: 'Đã duyệt', class: 'badge-approved' },
  PUBLISHED: { label: 'Xuất bản', class: 'badge-published' },
  REJECTED: { label: 'Từ chối', class: 'badge-rejected' },
  ARCHIVED: { label: 'Lưu trữ', class: 'badge-archived' },
}

// Inside DocumentsPage component (line 33+)
export default function DocumentsPage() {
  const [search, setSearch] = useState('')
  const [filterDiscipline, setFilterDiscipline] = useState('')
  const [showUpload, setShowUpload] = useState(false)
  const [showFolderUpload, setShowFolderUpload] = useState(false)
  const [docs, setDocs] = useState<any[]>(MOCK_DOCS)
  const [isLive, setIsLive] = useState(false)
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null)
  const [selectedDoc, setSelectedDoc] = useState<any | null>(null)
  
  // New States for ISO 19650 Folders and Roles
  const [activeTab, setActiveTab] = useState<'WIP' | 'Shared' | 'Published' | 'Archived'>('WIP')
  const currentUser = JSON.parse(localStorage.getItem('user') || '{"name":"Demo User","role":"BIM_MANAGER"}')
  const userRole = currentUser.role

  const navigate = useNavigate()

  // New action handlers
  const handlePublish = async (docId: string, nameCode: string) => {
    try {
      await documentsApi.updateStatus(docId, 'PUBLISHED')
      showToast(`✅ Đã xuất bản: ${nameCode}`)
      fetchDocs()
    } catch (err: any) {
      showToast(err.message, 'error')
    }
  }

  const handleArchive = async (docId: string, nameCode: string) => {
    if (!confirm(`Bạn có chắc muốn lưu trữ tài liệu ${nameCode}?`)) return
    try {
      await documentsApi.updateStatus(docId, 'ARCHIVED')
      showToast(`📦 Đã lưu trữ: ${nameCode}`)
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

  // Update filtered list computation
  const filtered = docs.filter(d => {
    const matchSearch = !search || d.nameCode.toLowerCase().includes(search.toLowerCase()) || d.fileName.toLowerCase().includes(search.toLowerCase())
    const matchDisc = !filterDiscipline || d.discipline === filterDiscipline
    
    let matchTab = false
    if (activeTab === 'WIP') {
      matchTab = ['WIP', 'PENDING', 'REJECTED'].includes(d.status)
    } else if (activeTab === 'Shared') {
      matchTab = d.status === 'APPROVED'
    } else if (activeTab === 'Published') {
      matchTab = d.status === 'PUBLISHED'
    } else if (activeTab === 'Archived') {
      matchTab = d.status === 'ARCHIVED'
    }
    
    return matchSearch && matchDisc && matchTab
  })

  // In return JSX, replace "Status Summary" grid (lines 117-142) with:
  {/* CDE Folder/Tab Selection */}
  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 20 }}>
    {[
      { id: 'WIP', label: '1. Work in Progress (WIP)', statuses: ['WIP', 'PENDING', 'REJECTED'], color: '#f59e0b', icon: '🔨' },
      { id: 'Shared', label: '2. Shared (APPROVED)', statuses: ['APPROVED'], color: '#10b981', icon: '🤝' },
      { id: 'Published', label: '3. Published', statuses: ['PUBLISHED'], color: '#3b82f6', icon: '📤' },
      { id: 'Archived', label: '4. Archived', statuses: ['ARCHIVED'], color: '#6b7280', icon: '🗄️' },
    ].map(tab => {
      const count = docs.filter(d => tab.statuses.includes(d.status)).length
      const isActive = activeTab === tab.id
      return (
        <button
          key={tab.id}
          onClick={() => setActiveTab(tab.id as any)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            padding: '16px 20px',
            background: isActive ? 'var(--bg-tertiary)' : 'var(--bg-card)',
            border: isActive ? `2px solid ${tab.color}` : '1px solid var(--border-primary)',
            borderRadius: 'var(--radius-md)',
            cursor: 'pointer',
            transition: 'all 0.2s',
            boxShadow: isActive ? 'var(--shadow-md)' : 'none',
          }}
        >
          <span style={{ fontSize: 24 }}>{tab.icon}</span>
          <div style={{ textAlign: 'left', flex: 1 }}>
            <div style={{ fontSize: 18, fontWeight: 700, color: isActive ? tab.color : 'var(--text-primary)' }}>{count}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 500 }}>{tab.label}</div>
          </div>
        </button>
      )
    })}
  </div>

  // Update actions column in table (lines 210-221) with:
  {/* Role-based action buttons */}
  {(userRole === 'ADMIN' || userRole === 'BIM_MANAGER') && (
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
          <Box size={14} />
        </button>
      )}
    </>
  )}

  {userRole === 'ENGINEER' && (doc.status === 'WIP' || doc.status === 'REJECTED') && (
    <button className="btn btn-ghost btn-sm" title="Yêu cầu duyệt" style={{ color: 'var(--color-warning)' }}
      onClick={() => handleRequestReview(doc.id, doc.nameCode)}>
      <Clock size={14} />
    </button>
  )}

  // Similarly, update the Drawer details footer (lines 343-349) with:
  {/* Role-based action buttons in Drawer */}
  {(userRole === 'ADMIN' || userRole === 'BIM_MANAGER') && (
    <>
      {selectedDoc.status === 'PENDING' && (
        <>
          <button className="btn btn-sm" style={{ background: 'rgba(16,185,129,0.15)', color: '#10b981', border: 'none' }}
            onClick={() => { handleApprove(selectedDoc.id, selectedDoc.nameCode); setSelectedDoc(null) }}>
            <CheckCircle size={14} /> Duyệt
          </button>
          <button className="btn btn-sm" style={{ background: 'rgba(239,68,68,0.15)', color: '#ef4444', border: 'none' }}
            onClick={() => { handleReject(selectedDoc.id, selectedDoc.nameCode); setSelectedDoc(null) }}>
            <XCircle size={14} /> Từ chối
          </button>
        </>
      )}
      {selectedDoc.status === 'APPROVED' && (
        <button className="btn btn-sm" style={{ background: 'rgba(59,130,246,0.15)', color: '#3b82f6', border: 'none' }}
          onClick={() => { handlePublish(selectedDoc.id, selectedDoc.nameCode); setSelectedDoc(null) }}>
          <Upload size={14} /> Xuất bản
        </button>
      )}
      {selectedDoc.status !== 'ARCHIVED' && (
        <button className="btn btn-sm" style={{ background: 'rgba(107,114,128,0.15)', color: '#6b7280', border: 'none' }}
          onClick={() => { handleArchive(selectedDoc.id, selectedDoc.nameCode); setSelectedDoc(null) }}>
          <Box size={14} /> Lưu trữ
        </button>
      )}
    </>
  )}
  {userRole === 'ENGINEER' && (selectedDoc.status === 'WIP' || selectedDoc.status === 'REJECTED') && (
    <button className="btn btn-sm" style={{ background: 'rgba(245,158,11,0.15)', color: '#f59e0b', border: 'none' }}
      onClick={() => { handleRequestReview(selectedDoc.id, selectedDoc.nameCode); setSelectedDoc(null) }}>
      <Clock size={14} /> Yêu cầu duyệt
    </button>
  )}
```

#### 5. Badge CSS Styling
File: `client/src/index.css`

Define colors and badge styles for the `ARCHIVED` status:
```css
/* Under CSS Variables (:root) */
--status-archived: #6b7280;

/* Under Status Badges */
.badge-archived { background: rgba(107, 114, 128, 0.15); color: var(--status-archived); }
```

---

## 5. Verification Method

To verify the proposed implementation, execute the following commands and verification tasks:

1.  **Backend Verification**:
    *   **Prisma Migration**: Run `npx prisma migrate dev --name add_archived_status` to ensure database changes are applied.
    *   **Automated Tests**: Run `npm run test` (or the defined project test script) in the `server` directory to check backend route and database integration.
    *   **REST API Integration Check**: Run a manual check using a HTTP client (or `curl` inside the terminal):
        *   Log in as an `ENGINEER`, issue `PATCH /api/documents/:id/status` with body `{"status": "PENDING"}`. Confirm it returns `200 OK`.
        *   Log in as an `ENGINEER`, issue `PATCH /api/documents/:id/status` with body `{"status": "APPROVED"}`. Confirm it returns `403 Forbidden`.
        *   Log in as `BIM_MANAGER` or `ADMIN`, issue the same status update to `APPROVED`, `PUBLISHED`, or `ARCHIVED`. Confirm they all succeed (`200 OK`).
2.  **Frontend UI Check**:
    *   **Tab Layout**: Verify the Documents page displays exactly 4 tabs (WIP, Shared, Published, Archived). Click each tab and confirm the table is filtered correctly.
    *   **Action Visibility**:
        *   Log in as a user with the `ENGINEER` role. Verify that you only see the "Request Review" (Yêu cầu duyệt) button when document status is `WIP` or `REJECTED`, and no approval buttons.
        *   Log in as a user with `ADMIN` or `BIM_MANAGER` role. Verify that the table action buttons and detail drawer display "Approve", "Reject", "Publish", and "Archive" according to the current document state.
