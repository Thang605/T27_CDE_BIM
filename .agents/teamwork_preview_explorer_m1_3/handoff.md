# ISO 19650 Document Workflow Analysis Report & Proposal (Milestone 1)

## Observation

### 1. Database Schema (`server/prisma/schema.prisma`)
*   **DocumentStatus Enum (Lines 150-156)**:
    ```prisma
    enum DocumentStatus {
      WIP           // 🟡 Work in Progress
      PENDING       // 🟠 Pending Review
      APPROVED      // 🟢 Approved (Shared)
      PUBLISHED     // 🔵 Published
      REJECTED      // 🔴 Rejected
    }
    ```
    *Observation*: Currently there is no `ARCHIVED` status in the enum to support document archiving.

### 2. Workflow Service (`server/src/services/workflow.service.ts`)
*   **submitForReview (Lines 16-29)**:
    ```typescript
    async submitForReview(documentId: string, userId: string) {
      const doc = await prisma.document.findUnique({
        where: { id: documentId },
        include: { project: true },
      });

      if (!doc) throw new Error('Document not found');
      if (doc.status !== 'WIP') throw new Error('Document must be in WIP status to submit for review');

      return prisma.document.update({
        where: { id: documentId },
        data: { status: 'PENDING' },
      });
    }
    ```
    *Observation*: The workflow only allows submitting for review when a document is in `WIP` status. We must also allow it for `REJECTED` status to let engineers re-request review.
    *Observation*: There is no `archiveDocument` service method implemented.

### 3. Backend Routes (`server/src/routes/document.routes.ts`)
*   **Validation Schema (Lines 280-283)**:
    ```typescript
    const statusUpdateSchema = z.object({
      status: z.enum(['WIP', 'PENDING', 'APPROVED', 'PUBLISHED', 'REJECTED']),
      reason: z.string().optional(),
    });
    ```
*   **Permission Check (Line 285)**:
    ```typescript
    documentRouter.patch('/:id/status', requirePermission('document:approve') as any, async (req: AuthRequest, res) => {
    ```
    *Observation*: The entire `PATCH /api/documents/:id/status` route is guarded by `requirePermission('document:approve')` which blocks `ENGINEER` users (who only have `document:read`, `document:upload`, `document:edit`, and `document:convert` permissions as defined in `rbac.ts`) from performing *any* status change, including changing their own document's status to `PENDING`.

### 4. Frontend Component (`client/src/pages/DocumentsPage.tsx`)
*   **Mock Docs and Status Maps (Lines 8-27)**:
    ```typescript
    const MOCK_DOCS = [ ... ]
    const STATUS_MAP: Record<string, { label: string; class: string }> = {
      WIP: { label: 'Đang làm', class: 'badge-wip' },
      PENDING: { label: 'Chờ duyệt', class: 'badge-pending' },
      APPROVED: { label: 'Đã duyệt', class: 'badge-approved' },
      PUBLISHED: { label: 'Xuất bản', class: 'badge-published' },
      REJECTED: { label: 'Từ chối', class: 'badge-rejected' },
    }
    ```
*   **Filtering (Lines 86-90)**:
    ```typescript
    const filtered = docs.filter(d => {
      const matchSearch = !search || d.nameCode.toLowerCase().includes(search.toLowerCase()) || d.fileName.toLowerCase().includes(search.toLowerCase())
      const matchDisc = !filterDiscipline || d.discipline === filterDiscipline
      return matchSearch && matchDisc
    })
    ```
*   **Action Buttons (Lines 210-221)**:
    ```tsx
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
    ```
    *Observation*: There is no UI state or tabs to filter by WIP/Shared/Published/Archived folders. Also, the roles are not evaluated when rendering status action buttons.

---

## Logic Chain

1.  **Enabling archiving support**:
    *   To support document archiving in a Prisma-based backend, the status must first be added to the db schema's `DocumentStatus` enum, requiring database migration.
    *   The backend service must offer a validation-enforced method (`archiveDocument`) checking if a document is eligible for archiving (e.g. state must be `APPROVED` or `PUBLISHED`).
2.  **Supporting ENGINEER status requests**:
    *   The route-level middleware `requirePermission('document:approve')` must be removed so that `ENGINEER` roles can access the status update endpoint.
    *   We must perform dynamic validation inside the route handler: if the requested status is `PENDING`, we allow the request if the role is `ENGINEER`, `BIM_MANAGER`, or `ADMIN`. For other transitions (`APPROVED`, `PUBLISHED`, `REJECTED`, `ARCHIVED`), we enforce that the user role must have the `document:approve` permission (held by `BIM_MANAGER` and `ADMIN`).
3.  **Local state and tab mapping on frontend**:
    *   A state variable `activeTab` with values `'WIP' | 'Shared' | 'Published' | 'Archived'` will track the folder/tab view.
    *   The documents list will filter items according to the requested tab mapping:
        *   `WIP` Tab: `WIP`, `PENDING`, `REJECTED`
        *   `Shared` Tab: `APPROVED`
        *   `Published` Tab: `PUBLISHED`
        *   `Archived` Tab: `ARCHIVED`
4.  **Role-based Action Button Logic**:
    *   The frontend can read the user's role from `localStorage.getItem('user')` (defaulting to a fallback role in demo mode).
    *   Based on the role and document state:
        *   If role is `ADMIN` or `BIM_MANAGER`:
            *   `PENDING` state → Show `Approve` and `Reject` buttons
            *   `APPROVED` state → Show `Publish` and `Archive` buttons
            *   `PUBLISHED` state → Show `Archive` button
        *   If role is `ENGINEER`:
            *   `WIP` or `REJECTED` state → Show `Request Review` button (which triggers status change to `PENDING`).

---

## Caveats
*   **Permission definitions**: In `server/src/config/rbac.ts`, a specific permission for archiving could be defined (e.g. `document:archive`). However, reuse of `document:approve` (or simple role checking for `BIM_MANAGER` and `ADMIN`) is proposed to keep changes simple and inline with default permissions.
*   **Google Drive side effects**: In `workflowService.approveDocument`, files are simulated to move folders. If archiving also requires moving files on Google Drive, folder IDs for ARCHIVED would be needed, but currently Google Drive structure is mocked/stubbed and is not fully executed.

---

## Conclusion
To fully support the ISO 19650 workflow changes in Milestone 1, we must:
1. Modify `schema.prisma` to include `ARCHIVED` status.
2. Update the backend workflow service `workflow.service.ts` to support archiving and submit-for-review from `REJECTED`.
3. Update route validations and dynamic permission checks in `document.routes.ts`.
4. Modify `DocumentsPage.tsx` on the frontend to support folder tabs, role-based conditional actions, and proper transitions.

---

## Proposed Code Modifications

### 1. Database Schema Change
File: `server/prisma/schema.prisma`
```prisma
<<<<
enum DocumentStatus {
  WIP           // 🟡 Work in Progress
  PENDING       // 🟠 Pending Review
  APPROVED      // 🟢 Approved (Shared)
  PUBLISHED     // 🔵 Published
  REJECTED      // 🔴 Rejected
}
====
enum DocumentStatus {
  WIP           // 🟡 Work in Progress
  PENDING       // 🟠 Pending Review
  APPROVED      // 🟢 Approved (Shared)
  PUBLISHED     // 🔵 Published
  REJECTED      // 🔴 Rejected
  ARCHIVED      // 📦 Archived
}
>>>>
```
*Note: Run `npx prisma migrate dev --name add_archived_status` to update the SQLite database and regenerate client.*

### 2. Workflow Service Changes
File: `server/src/services/workflow.service.ts`
```typescript
<<<<
  async submitForReview(documentId: string, userId: string) {
    const doc = await prisma.document.findUnique({
      where: { id: documentId },
      include: { project: true },
    });

    if (!doc) throw new Error('Document not found');
    if (doc.status !== 'WIP') throw new Error('Document must be in WIP status to submit for review');

    return prisma.document.update({
      where: { id: documentId },
      data: { status: 'PENDING' },
    });
  },
====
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
   * Archive document (APPROVED or PUBLISHED → ARCHIVED)
   */
  async archiveDocument(documentId: string, userId: string) {
    const doc = await prisma.document.findUnique({ where: { id: documentId } });
    if (!doc) throw new Error('Document not found');
    if (doc.status !== 'APPROVED' && doc.status !== 'PUBLISHED') {
      throw new Error('Only approved or published documents can be archived');
    }

    // Verify user role
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || !['BIM_MANAGER', 'ADMIN'].includes(user.role)) {
      throw new Error('Only BIM Manager or Admin can archive documents');
    }

    return prisma.document.update({
      where: { id: documentId },
      data: { status: 'ARCHIVED' },
    });
  },
>>>>
```

### 3. Backend Routes Changes
File: `server/src/routes/document.routes.ts`
```typescript
<<<<
const statusUpdateSchema = z.object({
  status: z.enum(['WIP', 'PENDING', 'APPROVED', 'PUBLISHED', 'REJECTED']),
  reason: z.string().optional(),
});

documentRouter.patch('/:id/status', requirePermission('document:approve') as any, async (req: AuthRequest, res) => {
  try {
    const id = req.params.id as string;
    const parsed = statusUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid status', details: parsed.error.flatten() });
      return;
    }
    const { status, reason } = parsed.data;

    // Use workflow service for proper state validation + side effects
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
    } else {
      // Direct update for WIP
      document = await prisma.document.update({ where: { id }, data: { status } });
    }

    res.json(document);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});
====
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
    const userRole = req.user!.role;
    const userId = req.user!.userId;

    // Dynamically check permissions: Allow ENGINEER for PENDING, require document:approve for others
    if (status === 'PENDING') {
      if (!['ENGINEER', 'BIM_MANAGER', 'ADMIN'].includes(userRole)) {
        res.status(403).json({ error: 'Permission denied: cannot submit review' });
        return;
      }
    } else {
      const { hasPermission } = await import('../config/rbac.js');
      if (!hasPermission(userRole, 'document:approve')) {
        res.status(403).json({ error: 'Permission denied: administrator/BIM manager role required' });
        return;
      }
    }

    // Use workflow service for proper state validation + side effects
    let document;
    const doc = await prisma.document.findUnique({ where: { id }, select: { nameCode: true, uploaderId: true } });
    if (!doc) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }

    if (status === 'APPROVED') {
      document = await workflowService.approveDocument(id, userId);
      auditService.logDocumentApprove(userId, id, doc.nameCode);
      notificationService.notifyDocumentApproved(userId, { id, nameCode: doc.nameCode, uploaderId: doc.uploaderId });
    } else if (status === 'REJECTED') {
      document = await workflowService.rejectDocument(id, userId, reason || 'Không đạt yêu cầu');
      auditService.logDocumentReject(userId, id, doc.nameCode, reason || '');
      notificationService.notifyDocumentRejected(userId, { id, nameCode: doc.nameCode, uploaderId: doc.uploaderId }, reason || '');
    } else if (status === 'PENDING') {
      document = await workflowService.submitForReview(id, userId);
    } else if (status === 'PUBLISHED') {
      document = await workflowService.publishDocument(id);
    } else if (status === 'ARCHIVED') {
      document = await workflowService.archiveDocument(id, userId);
    } else {
      // Direct update for WIP
      document = await prisma.document.update({ where: { id }, data: { status } });
    }

    res.json(document);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});
>>>>
```

### 4. Frontend CSS Styles
File: `client/src/index.css` (around line 421)
```css
<<<<
.badge-rejected { background: rgba(239, 68, 68, 0.15); color: var(--status-rejected); }
====
.badge-rejected { background: rgba(239, 68, 68, 0.15); color: var(--status-rejected); }
.badge-archived { background: rgba(100, 116, 139, 0.15); color: var(--text-secondary); }
>>>>
```

### 5. Frontend Pages Changes
File: `client/src/pages/DocumentsPage.tsx`
```tsx
<<<<
const STATUS_MAP: Record<string, { label: string; class: string }> = {
  WIP: { label: 'Đang làm', class: 'badge-wip' },
  PENDING: { label: 'Chờ duyệt', class: 'badge-pending' },
  APPROVED: { label: 'Đã duyệt', class: 'badge-approved' },
  PUBLISHED: { label: 'Xuất bản', class: 'badge-published' },
  REJECTED: { label: 'Từ chối', class: 'badge-rejected' },
}

const DISCIPLINE_COLORS: Record<string, string> = {
  ARC: '#3b82f6', STR: '#10b981', MEP: '#f59e0b', ELE: '#8b5cf6',
}

export default function DocumentsPage() {
  const [search, setSearch] = useState('')
  const [filterDiscipline, setFilterDiscipline] = useState('')
  const [showUpload, setShowUpload] = useState(false)
  const [showFolderUpload, setShowFolderUpload] = useState(false)
  const [docs, setDocs] = useState<any[]>(MOCK_DOCS)
  const [isLive, setIsLive] = useState(false)
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null)
  const [selectedDoc, setSelectedDoc] = useState<any | null>(null)
  const navigate = useNavigate()
====
const STATUS_MAP: Record<string, { label: string; class: string }> = {
  WIP: { label: 'Đang làm', class: 'badge-wip' },
  PENDING: { label: 'Chờ duyệt', class: 'badge-pending' },
  APPROVED: { label: 'Đã duyệt', class: 'badge-approved' },
  PUBLISHED: { label: 'Xuất bản', class: 'badge-published' },
  REJECTED: { label: 'Từ chối', class: 'badge-rejected' },
  ARCHIVED: { label: 'Lưu trữ', class: 'badge-archived' },
}

const DISCIPLINE_COLORS: Record<string, string> = {
  ARC: '#3b82f6', STR: '#10b981', MEP: '#f59e0b', ELE: '#8b5cf6',
}

const TABS = [
  { id: 'WIP', label: 'WIP (Work in Progress)', statuses: ['WIP', 'PENDING', 'REJECTED'], color: '#f59e0b', icon: '🔨' },
  { id: 'Shared', label: 'Shared (Đã duyệt)', statuses: ['APPROVED'], color: '#10b981', icon: '✅' },
  { id: 'Published', label: 'Published (Xuất bản)', statuses: ['PUBLISHED'], color: '#8b5cf6', icon: '📤' },
  { id: 'Archived', label: 'Archived (Lưu trữ)', statuses: ['ARCHIVED'], color: '#6b7280', icon: '📦' }
]

export default function DocumentsPage() {
  const [activeTab, setActiveTab] = useState<'WIP' | 'Shared' | 'Published' | 'Archived'>('WIP')
  const [search, setSearch] = useState('')
  const [filterDiscipline, setFilterDiscipline] = useState('')
  const [showUpload, setShowUpload] = useState(false)
  const [showFolderUpload, setShowFolderUpload] = useState(false)
  const [docs, setDocs] = useState<any[]>(MOCK_DOCS)
  const [isLive, setIsLive] = useState(false)
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null)
  const [selectedDoc, setSelectedDoc] = useState<any | null>(null)
  const navigate = useNavigate()

  const currentUser = JSON.parse(localStorage.getItem('user') || '{"name":"Demo User","role":"BIM_MANAGER"}')
  const isAdminOrBimManager = ['ADMIN', 'BIM_MANAGER'].includes(currentUser.role)
  const isEngineer = currentUser.role === 'ENGINEER'
>>>>
```

```tsx
<<<<
  const handleReject = async (docId: string, nameCode: string) => {
    const reason = prompt('Lý do từ chối:')
    if (!reason) return
    try {
      await documentsApi.updateStatus(docId, 'REJECTED')
      showToast(`❌ Đã từ chối: ${nameCode}`)
      fetchDocs()
    } catch (err: any) {
      showToast(err.message, 'error')
    }
  }

  const filtered = docs.filter(d => {
    const matchSearch = !search || d.nameCode.toLowerCase().includes(search.toLowerCase()) || d.fileName.toLowerCase().includes(search.toLowerCase())
    const matchDisc = !filterDiscipline || d.discipline === filterDiscipline
    return matchSearch && matchDisc
  })
====
  const handleReject = async (docId: string, nameCode: string) => {
    const reason = prompt('Lý do từ chối:')
    if (!reason) return
    try {
      await documentsApi.updateStatus(docId, 'REJECTED', reason)
      showToast(`❌ Đã từ chối: ${nameCode}`)
      fetchDocs()
    } catch (err: any) {
      showToast(err.message, 'error')
    }
  }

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
      showToast(`📦 Đã lưu trữ: ${nameCode}`)
      fetchDocs()
    } catch (err: any) {
      showToast(err.message, 'error')
    }
  }

  const handleRequestReview = async (docId: string, nameCode: string) => {
    try {
      await documentsApi.updateStatus(docId, 'PENDING')
      showToast(`⏳ Đã yêu cầu duyệt: ${nameCode}`)
      fetchDocs()
    } catch (err: any) {
      showToast(err.message, 'error')
    }
  }

  const filtered = docs.filter(d => {
    const matchSearch = !search || d.nameCode.toLowerCase().includes(search.toLowerCase()) || d.fileName.toLowerCase().includes(search.toLowerCase())
    const matchDisc = !filterDiscipline || d.discipline === filterDiscipline
    
    // Filter by tab mapping
    const tab = TABS.find(t => t.id === activeTab)
    const matchTab = tab ? tab.statuses.includes(d.status) : true
    
    return matchSearch && matchDisc && matchTab
  })
>>>>
```

```tsx
<<<<
        {/* Status Summary */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12, marginBottom: 20 }}>
          {[
            { status: '', label: 'Tất cả', count: docs.length, color: '#3b82f6', icon: '📁' },
            { status: 'WIP', label: 'Đang làm', count: docs.filter(d => d.status === 'WIP').length, color: '#f59e0b', icon: '🔨' },
            { status: 'PENDING', label: 'Chờ duyệt', count: docs.filter(d => d.status === 'PENDING').length, color: '#f97316', icon: '⏳' },
            { status: 'APPROVED', label: 'Đã duyệt', count: docs.filter(d => d.status === 'APPROVED').length, color: '#10b981', icon: '✅' },
            { status: 'PUBLISHED', label: 'Xuất bản', count: docs.filter(d => d.status === 'PUBLISHED').length, color: '#8b5cf6', icon: '📤' },
          ].map(s => (
            <button key={s.label} onClick={() => setFilterDiscipline('')}
              style={{
                display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px',
                background: 'var(--bg-card)', border: '1px solid var(--border-primary)',
                borderRadius: 'var(--radius-md)', cursor: 'pointer', transition: 'all 0.2s',
              }}
              onMouseEnter={e => (e.currentTarget.style.borderColor = s.color)}
              onMouseLeave={e => (e.currentTarget.style.borderColor = 'var(--border-primary)')}
            >
              <span style={{ fontSize: 22 }}>{s.icon}</span>
              <div style={{ textAlign: 'left' }}>
                <div style={{ fontSize: 18, fontWeight: 700, color: s.color }}>{s.count}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 500 }}>{s.label}</div>
              </div>
            </button>
          ))}
        </div>
====
        {/* ISO 19650 Folder Tabs Selection */}
        <div style={{ display: 'flex', gap: 8, borderBottom: '1px solid var(--border-primary)', marginBottom: 20 }}>
          {TABS.map(tab => {
            const isActive = activeTab === tab.id
            const count = docs.filter(d => tab.statuses.includes(d.status)).length
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                style={{
                  padding: '12px 20px',
                  border: 'none',
                  borderBottom: isActive ? `3px solid ${tab.color}` : '3px solid transparent',
                  background: isActive ? 'var(--bg-glass)' : 'transparent',
                  color: isActive ? 'var(--text-primary)' : 'var(--text-muted)',
                  fontWeight: isActive ? 600 : 400,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 14,
                  transition: 'all 0.2s'
                }}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
                <span style={{
                  fontSize: 11,
                  background: isActive ? tab.color : 'var(--bg-tertiary)',
                  color: isActive ? 'white' : 'var(--text-secondary)',
                  padding: '2px 6px',
                  borderRadius: 10,
                  fontWeight: 600
                }}>
                  {count}
                </span>
              </button>
            )
          })}
        </div>
>>>>
```

```tsx
<<<<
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
====
                      {isAdminOrBimManager && doc.status === 'PENDING' && (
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

                      {isAdminOrBimManager && doc.status === 'APPROVED' && (
                        <button className="btn btn-ghost btn-sm" title="Xuất bản" style={{ color: 'var(--color-primary)' }}
                          onClick={() => handlePublish(doc.id, doc.nameCode)}>
                          <Zap size={14} />
                        </button>
                      )}

                      {isAdminOrBimManager && (doc.status === 'APPROVED' || doc.status === 'PUBLISHED') && (
                        <button className="btn btn-ghost btn-sm" title="Lưu trữ" style={{ color: 'var(--text-secondary)' }}
                          onClick={() => handleArchive(doc.id, doc.nameCode)}>
                          <Database size={14} />
                        </button>
                      )}

                      {isEngineer && (doc.status === 'WIP' || doc.status === 'REJECTED') && (
                        <button className="btn btn-ghost btn-sm" title="Yêu cầu duyệt" style={{ color: 'var(--color-warning)' }}
                          onClick={() => handleRequestReview(doc.id, doc.nameCode)}>
                          <Clock size={14} />
                        </button>
                      )}
>>>>
```

```tsx
<<<<
              {/* Status Timeline */}
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>Workflow Timeline</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                  {['WIP', 'PENDING', 'APPROVED', 'PUBLISHED'].map((s, i) => {
                    const statusOrder = ['WIP', 'PENDING', 'APPROVED', 'PUBLISHED']
                    const currentIdx = statusOrder.indexOf(selectedDoc.status)
                    const isCompleted = i <= currentIdx
                    const isCurrent = i === currentIdx
                    return (
                      <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                          <div style={{
                            width: 24, height: 24, borderRadius: '50%',
                            background: isCompleted ? '#10b981' : 'var(--bg-tertiary)',
                            border: isCurrent ? '2px solid #10b981' : '2px solid var(--border-primary)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: 11, fontWeight: 700, color: isCompleted ? 'white' : 'var(--text-muted)',
                          }}>
                            {isCompleted ? '✓' : i + 1}
                          </div>
                          {i < 3 && <div style={{ width: 2, height: 20, background: isCompleted ? '#10b981' : 'var(--border-primary)' }} />}
                        </div>
                        <span style={{ fontSize: 13, fontWeight: isCurrent ? 700 : 400, color: isCurrent ? '#10b981' : 'var(--text-secondary)' }}>
                          {STATUS_MAP[s]?.label}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>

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
                {selectedDoc.status === 'PENDING' && (
                  <button className="btn btn-sm" style={{ background: 'rgba(16,185,129,0.15)', color: '#10b981', border: 'none' }}
                    onClick={() => { handleApprove(selectedDoc.id, selectedDoc.nameCode); setSelectedDoc(null) }}>
                    <CheckCircle size={14} /> Duyệt
                  </button>
                )}
              </div>
====
              {/* Status Timeline */}
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>Workflow Timeline</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                  {['WIP', 'PENDING', 'APPROVED', 'PUBLISHED', ...(selectedDoc.status === 'ARCHIVED' ? ['ARCHIVED'] : [])].map((s, i) => {
                    const statusOrder = ['WIP', 'PENDING', 'APPROVED', 'PUBLISHED', 'ARCHIVED']
                    const currentIdx = statusOrder.indexOf(selectedDoc.status)
                    const isCompleted = i <= currentIdx
                    const isCurrent = i === currentIdx
                    return (
                      <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                          <div style={{
                            width: 24, height: 24, borderRadius: '50%',
                            background: isCompleted ? '#10b981' : 'var(--bg-tertiary)',
                            border: isCurrent ? '2px solid #10b981' : '2px solid var(--border-primary)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: 11, fontWeight: 700, color: isCompleted ? 'white' : 'var(--text-muted)',
                          }}>
                            {isCompleted ? '✓' : i + 1}
                          </div>
                          {i < (selectedDoc.status === 'ARCHIVED' ? 4 : 3) && <div style={{ width: 2, height: 20, background: isCompleted ? '#10b981' : 'var(--border-primary)' }} />}
                        </div>
                        <span style={{ fontSize: 13, fontWeight: isCurrent ? 700 : 400, color: isCurrent ? '#10b981' : 'var(--text-secondary)' }}>
                          {STATUS_MAP[s]?.label}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Actions */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 24, paddingTop: 20, borderTop: '1px solid var(--border-primary)' }}>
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

                {isAdminOrBimManager && selectedDoc.status === 'PENDING' && (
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

                {isAdminOrBimManager && selectedDoc.status === 'APPROVED' && (
                  <button className="btn btn-sm btn-primary"
                    onClick={() => { handlePublish(selectedDoc.id, selectedDoc.nameCode); setSelectedDoc(null) }}>
                    <Zap size={14} /> Xuất bản
                  </button>
                )}

                {isAdminOrBimManager && (selectedDoc.status === 'APPROVED' || selectedDoc.status === 'PUBLISHED') && (
                  <button className="btn btn-sm btn-secondary"
                    onClick={() => { handleArchive(selectedDoc.id, selectedDoc.nameCode); setSelectedDoc(null) }}>
                    <Database size={14} /> Lưu trữ
                  </button>
                )}

                {isEngineer && (selectedDoc.status === 'WIP' || selectedDoc.status === 'REJECTED') && (
                  <button className="btn btn-sm" style={{ background: 'rgba(245,158,11,0.15)', color: '#f59e0b', border: 'none' }}
                    onClick={() => { handleRequestReview(selectedDoc.id, selectedDoc.nameCode); setSelectedDoc(null) }}>
                    <Clock size={14} /> Yêu cầu duyệt
                  </button>
                )}
              </div>
>>>>
```

---

## Verification Method

1.  **Prisma & DB Verification**:
    *   Inspect `server/prisma/schema.prisma` to confirm the presence of `ARCHIVED` status.
    *   Verify by generating and running a migration: `npx prisma migrate dev --name add_archived_status --create-only`.
    *   Verify generated client files at `node_modules/@prisma/client` to contain `ARCHIVED` in the status enum type list.
2.  **API Status Transition Tests**:
    *   Start the server: `npm run dev` in `server/`.
    *   Authenticate as `ENGINEER` user and send `PATCH /api/documents/:id/status` with `status: "PENDING"`. Expect `200 OK` (if status was WIP or REJECTED) or `400 Bad Request` (if status was already APPROVED, etc.).
    *   Authenticate as `ENGINEER` and send `PATCH /api/documents/:id/status` with `status: "APPROVED"`. Expect `403 Forbidden`.
    *   Authenticate as `BIM_MANAGER` or `ADMIN` and send `PATCH /api/documents/:id/status` with `status: "ARCHIVED"`. Expect `200 OK` (if status was APPROVED or PUBLISHED) or `400 Bad Request` (otherwise).
3.  **Frontend Layout Compliance**:
    *   Confirm styling elements in `client/src/index.css` by verifying that `.badge-archived` color tokens are resolved.
    *   Load `client/` app via Vite: `npm run dev`.
    *   Log in as `ENGINEER` and check that WIP/REJECTED documents display a yellow "Yêu cầu duyệt" icon/button and other action buttons are hidden.
    *   Log in as `BIM_MANAGER` and check that APPROVED/PUBLISHED documents display "Xuất bản" or "Lưu trữ" buttons, and that clicking "Lưu trữ" moves the document to the "Archived" folder tab.
