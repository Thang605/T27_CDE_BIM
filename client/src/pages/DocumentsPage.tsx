import { useState, useEffect, useCallback } from 'react'
import { Upload, Search, Filter, Download, CheckCircle, XCircle, Eye, RefreshCw, Database, HardDrive, Box, X, Clock, FileText, GitBranch, Zap, FolderOpen, Archive, Send } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import UploadDialog from '../components/UploadDialog'
import FolderUploadDialog from '../components/FolderUploadDialog'
import { documentsApi } from '../services/api'

const MOCK_DOCS = [
  { id: '1', nameCode: 'PRJ01-ZN01-ARC-L01-MO-A-0001', discipline: 'ARC', revision: 'P01.03', status: 'APPROVED', fileName: 'KienTruc_Tang1.ifc', uploader: { name: 'Nguyễn Văn A' }, updatedAt: '2026-05-08', fileSize: 131072000 },
  { id: '2', nameCode: 'PRJ01-ZN01-STR-L01-MO-S-0001', discipline: 'STR', revision: 'P01.02', status: 'PENDING', fileName: 'KetCau_Tang1.ifc', uploader: { name: 'Trần Thị B' }, updatedAt: '2026-05-08', fileSize: 93323264 },
  { id: '3', nameCode: 'PRJ01-ZN01-MEP-L01-MO-M-0001', discipline: 'MEP', revision: 'P01.01', status: 'WIP', fileName: 'MEP_Tang1.ifc', uploader: { name: 'Lê Văn C' }, updatedAt: '2026-05-07', fileSize: 220200960 },
  { id: '4', nameCode: 'PRJ01-ZN01-ARC-L02-DR-A-0001', discipline: 'ARC', revision: 'P01.05', status: 'PUBLISHED', fileName: 'MatBang_Tang2.pdf', uploader: { name: 'Nguyễn Văn A' }, updatedAt: '2026-05-06', fileSize: 15728640 },
]

function formatSize(bytes: number): string {
  if (bytes > 1e9) return `${(bytes / 1e9).toFixed(1)} GB`
  if (bytes > 1e6) return `${(bytes / 1e6).toFixed(0)} MB`
  return `${(bytes / 1e3).toFixed(0)} KB`
}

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

export default function DocumentsPage() {
  const [search, setSearch] = useState('')
  const [filterDiscipline, setFilterDiscipline] = useState('')
  const [showUpload, setShowUpload] = useState(false)
  const [showFolderUpload, setShowFolderUpload] = useState(false)
  const [docs, setDocs] = useState<any[]>(MOCK_DOCS)
  const [isLive, setIsLive] = useState(false)
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null)
  const [selectedDoc, setSelectedDoc] = useState<any | null>(null)
  const [activeTab, setActiveTab] = useState<'WIP' | 'Shared' | 'Published' | 'Archived'>('WIP')
  const navigate = useNavigate()

  const user = JSON.parse(localStorage.getItem('user') || '{"name":"Demo User","role":"BIM_MANAGER"}')
  const userRole = user.role

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3000)
  }

  const fetchDocs = useCallback(() => {
    const token = localStorage.getItem('accessToken')
    if (!token || token === 'demo-token') return

    const activeProjectId = localStorage.getItem('activeProjectId') || undefined
    documentsApi.list({ projectId: activeProjectId }).then(data => {
      if (data.documents) {
        setDocs(data.documents)
        setIsLive(true)
      }
    }).catch(() => { /* fallback to mock */ })
  }, [])

  useEffect(() => { fetchDocs() }, [fetchDocs])

  const handleRequestReview = async (docId: string, nameCode: string) => {
    try {
      await documentsApi.updateStatus(docId, 'PENDING')
      showToast(`📤 Đã gửi yêu cầu duyệt: ${nameCode}`)
      fetchDocs()
    } catch (err: any) {
      showToast(err.message, 'error')
    }
  }

  const handleApprove = async (docId: string, nameCode: string) => {
    try {
      await documentsApi.updateStatus(docId, 'APPROVED')
      showToast(`✅ Đã duyệt: ${nameCode}`)
      fetchDocs()
    } catch (err: any) {
      showToast(err.message, 'error')
    }
  }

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
    try {
      await documentsApi.updateStatus(docId, 'ARCHIVED')
      showToast(`📦 Đã lưu trữ: ${nameCode}`)
      fetchDocs()
    } catch (err: any) {
      showToast(err.message, 'error')
    }
  }

  const filtered = docs.filter(d => {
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

    const matchSearch = !search || d.nameCode.toLowerCase().includes(search.toLowerCase()) || d.fileName.toLowerCase().includes(search.toLowerCase())
    const matchDisc = !filterDiscipline || d.discipline === filterDiscipline
    return matchTab && matchSearch && matchDisc
  })

  return (
    <>
      <header className="topbar">
        <h1 className="topbar-title">
          Quản lý Tài liệu
          {isLive && (
            <span style={{ fontSize: 11, color: 'var(--color-success)', marginLeft: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Database size={12} /> LIVE ({docs.length})
            </span>
          )}
          {!isLive && (
            <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <HardDrive size={12} /> Demo
            </span>
          )}
        </h1>
        <div className="topbar-actions">
          <button className="btn btn-secondary btn-sm" onClick={fetchDocs} title="Làm mới">
            <RefreshCw size={14} />
          </button>
          <button className="btn btn-primary" onClick={() => setShowUpload(true)}><Upload size={16} /> Upload tài liệu</button>
          <button className="btn btn-secondary" onClick={() => setShowFolderUpload(true)} title="Upload toàn bộ thư mục chứa file IFC"><FolderOpen size={16} /> Upload thư mục</button>
        </div>
      </header>
      <div className="page-content animate-fadeIn">
        {/* Folder-like Tabs */}
        <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--border-primary)', marginBottom: 20 }}>
          {[
            { id: 'WIP', label: 'WIP (Đang làm)', statuses: ['WIP', 'PENDING', 'REJECTED'], count: docs.filter(d => ['WIP', 'PENDING', 'REJECTED'].includes(d.status)).length, color: '#f59e0b', icon: '🔨' },
            { id: 'Shared', label: 'Shared (Đã duyệt)', statuses: ['APPROVED'], count: docs.filter(d => d.status === 'APPROVED').length, color: '#10b981', icon: '✅' },
            { id: 'Published', label: 'Published (Xuất bản)', statuses: ['PUBLISHED'], count: docs.filter(d => d.status === 'PUBLISHED').length, color: '#3b82f6', icon: '📤' },
            { id: 'Archived', label: 'Archived (Lưu trữ)', statuses: ['ARCHIVED'], count: docs.filter(d => d.status === 'ARCHIVED').length, color: '#a855f7', icon: '📁' },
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
                  padding: '12px 20px',
                  background: isActive ? 'var(--bg-secondary)' : 'transparent',
                  border: '1px solid ' + (isActive ? 'var(--border-primary)' : 'transparent'),
                  borderBottom: isActive ? '1px solid var(--bg-secondary)' : '1px solid var(--border-primary)',
                  borderTopLeftRadius: 'var(--radius-md)',
                  borderTopRightRadius: 'var(--radius-md)',
                  marginBottom: -1,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                  fontWeight: isActive ? 600 : 500,
                  fontSize: 13,
                }}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
                <span style={{
                  background: isActive ? tab.color + '30' : 'var(--bg-tertiary)',
                  color: isActive ? tab.color : 'var(--text-muted)',
                  padding: '2px 8px',
                  borderRadius: 10,
                  fontSize: 10,
                  fontWeight: 700,
                  marginLeft: 4,
                }}>
                  {tab.count}
                </span>
              </button>
            )
          })}
        </div>

        {/* Filter Bar */}
        <div style={{ display: 'flex', gap: 12, marginBottom: 20 }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input className="form-input" placeholder="Tìm theo mã tài liệu hoặc tên file..." value={search} onChange={e => setSearch(e.target.value)} style={{ paddingLeft: 36 }} />
          </div>
          <select className="form-select" value={filterDiscipline} onChange={e => setFilterDiscipline(e.target.value)} style={{ width: 180 }}>
            <option value="">Tất cả bộ môn</option>
            <option value="ARC">Kiến trúc (ARC)</option>
            <option value="STR">Kết cấu (STR)</option>
            <option value="MEP">Cơ điện (MEP)</option>
            <option value="ELE">Điện (ELE)</option>
          </select>
          <button className="btn btn-secondary"><Filter size={16} /> Bộ lọc</button>
        </div>

        {/* Documents Table */}
        <div className="card">
          <table className="data-table">
            <thead>
              <tr>
                <th>Mã tài liệu (ISO 19650)</th>
                <th>Bộ môn</th>
                <th>Revision</th>
                <th>Trạng thái</th>
                <th>Người upload</th>
                <th>Dung lượng</th>
                <th>Ngày</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(doc => (
                <tr key={doc.id}>
                  <td>
                    <div style={{ fontWeight: 600, fontSize: 13, fontFamily: 'monospace', color: 'var(--text-accent)' }}>{doc.nameCode}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{doc.fileName}</div>
                  </td>
                  <td>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ width: 10, height: 10, borderRadius: 2, background: DISCIPLINE_COLORS[doc.discipline] || '#666' }} />
                      {doc.discipline}
                    </span>
                  </td>
                  <td style={{ fontFamily: 'monospace', fontWeight: 600 }}>{doc.revision}</td>
                  <td><span className={`badge ${STATUS_MAP[doc.status]?.class}`}>{STATUS_MAP[doc.status]?.label}</span></td>
                  <td style={{ fontSize: 13 }}>{typeof doc.uploader === 'string' ? doc.uploader : doc.uploader?.name}</td>
                  <td style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{doc.fileSize ? formatSize(doc.fileSize) : ''}</td>
                  <td style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{(doc.updatedAt || '').slice(0, 10)}</td>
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
                      {userRole === 'ENGINEER' && ['WIP', 'REJECTED'].includes(doc.status) && (
                        <button className="btn btn-ghost btn-sm" title="Gửi duyệt" style={{ color: 'var(--color-primary)' }}
                          onClick={() => handleRequestReview(doc.id, doc.nameCode)}>
                          <Send size={14} />
                        </button>
                      )}
                      {['ADMIN', 'BIM_MANAGER'].includes(userRole) && doc.status === 'PENDING' && (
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
                      {['ADMIN', 'BIM_MANAGER'].includes(userRole) && doc.status === 'APPROVED' && (
                        <>
                          <button className="btn btn-ghost btn-sm" title="Xuất bản" style={{ color: 'var(--color-primary)' }}
                            onClick={() => handlePublish(doc.id, doc.nameCode)}>
                            <Send size={14} />
                          </button>
                          <button className="btn btn-ghost btn-sm" title="Lưu trữ" style={{ color: 'var(--status-archived)' }}
                            onClick={() => handleArchive(doc.id, doc.nameCode)}>
                            <Archive size={14} />
                          </button>
                        </>
                      )}
                      {['ADMIN', 'BIM_MANAGER'].includes(userRole) && doc.status === 'PUBLISHED' && (
                        <button className="btn btn-ghost btn-sm" title="Lưu trữ" style={{ color: 'var(--status-archived)' }}
                          onClick={() => handleArchive(doc.id, doc.nameCode)}>
                          <Archive size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <UploadDialog open={showUpload} onClose={() => setShowUpload(false)} onUploaded={fetchDocs} />
      <FolderUploadDialog open={showFolderUpload} onClose={() => setShowFolderUpload(false)} onUploaded={fetchDocs} projectId={localStorage.getItem('activeProjectId') || undefined} />

      {/* Document Detail Drawer */}
      {selectedDoc && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'flex', justifyContent: 'flex-end' }}
          onClick={() => setSelectedDoc(null)}>
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.4)' }} />
          <div style={{
            width: 480, background: 'var(--bg-secondary)', borderLeft: '1px solid var(--border-primary)',
            overflow: 'auto', position: 'relative', zIndex: 1,
          }} onClick={e => e.stopPropagation()} className="animate-slideIn">
            {/* Header */}
            <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 }}>Chi tiết tài liệu</div>
                <div style={{ fontSize: 16, fontWeight: 700, fontFamily: 'monospace', color: 'var(--text-accent)' }}>{selectedDoc.nameCode}</div>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => setSelectedDoc(null)}><X size={16} /></button>
            </div>

            <div style={{ padding: 24 }}>
              {/* Status & Badge */}
              <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
                <span className={`badge ${STATUS_MAP[selectedDoc.status]?.class}`}>{STATUS_MAP[selectedDoc.status]?.label}</span>
                <span style={{ padding: '3px 10px', borderRadius: 4, fontSize: 11, fontWeight: 600, background: `${DISCIPLINE_COLORS[selectedDoc.discipline] || '#666'}20`, color: DISCIPLINE_COLORS[selectedDoc.discipline] || '#666' }}>
                  {selectedDoc.discipline}
                </span>
                <span style={{ padding: '3px 10px', borderRadius: 4, fontSize: 11, fontWeight: 600, background: 'var(--bg-tertiary)', color: 'var(--text-secondary)' }}>
                  <GitBranch size={10} style={{ marginRight: 4, verticalAlign: 'middle' }} />{selectedDoc.revision}
                </span>
              </div>

              {/* Info Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 24 }}>
                {[
                  { label: 'Tên file', value: selectedDoc.fileName, icon: FileText },
                  { label: 'Dung lượng', value: selectedDoc.fileSize ? formatSize(selectedDoc.fileSize) : '—', icon: Database },
                  { label: 'Người upload', value: typeof selectedDoc.uploader === 'string' ? selectedDoc.uploader : selectedDoc.uploader?.name || '—', icon: Eye },
                  { label: 'Cập nhật', value: (selectedDoc.updatedAt || '').slice(0, 10), icon: Clock },
                ].map(item => (
                  <div key={item.label} style={{ padding: 12, background: 'var(--bg-glass)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-primary)' }}>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <item.icon size={10} />{item.label}
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 600, wordBreak: 'break-all' }}>{item.value}</div>
                  </div>
                ))}
              </div>

              {/* ISO 19650 Breakdown */}
              <div style={{ marginBottom: 24 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>Phân tích mã ISO 19650</div>
                <div style={{ padding: 16, background: 'var(--bg-glass)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)' }}>
                  {selectedDoc.nameCode.split('-').map((part: string, i: number) => {
                    const labels = ['Dự án', 'Phân khu', 'Bộ môn', 'Tầng', 'Loại', 'Vai trò', 'STT']
                    return (
                      <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: i < 6 ? '1px solid var(--border-secondary)' : 'none' }}>
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{labels[i] || `Segment ${i}`}</span>
                        <span style={{ fontSize: 13, fontWeight: 700, fontFamily: 'monospace', color: 'var(--text-accent)' }}>{part}</span>
                      </div>
                    )
                  })}
                </div>
              </div>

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
                {userRole === 'ENGINEER' && ['WIP', 'REJECTED'].includes(selectedDoc.status) && (
                  <button className="btn btn-sm" style={{ background: 'rgba(59,130,246,0.15)', color: '#3b82f6', border: 'none' }}
                    onClick={() => { handleRequestReview(selectedDoc.id, selectedDoc.nameCode); setSelectedDoc(null) }}>
                    <Send size={14} /> Gửi duyệt
                  </button>
                )}
                {['ADMIN', 'BIM_MANAGER'].includes(userRole) && selectedDoc.status === 'PENDING' && (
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
                {['ADMIN', 'BIM_MANAGER'].includes(userRole) && selectedDoc.status === 'APPROVED' && (
                  <>
                    <button className="btn btn-sm" style={{ background: 'rgba(59,130,246,0.15)', color: '#3b82f6', border: 'none' }}
                      onClick={() => { handlePublish(selectedDoc.id, selectedDoc.nameCode); setSelectedDoc(null) }}>
                      <Send size={14} /> Xuất bản
                    </button>
                    <button className="btn btn-sm" style={{ background: 'rgba(168,85,247,0.15)', color: '#a855f7', border: 'none' }}
                      onClick={() => { handleArchive(selectedDoc.id, selectedDoc.nameCode); setSelectedDoc(null) }}>
                      <Archive size={14} /> Lưu trữ
                    </button>
                  </>
                )}
                {['ADMIN', 'BIM_MANAGER'].includes(userRole) && selectedDoc.status === 'PUBLISHED' && (
                  <button className="btn btn-sm" style={{ background: 'rgba(168,85,247,0.15)', color: '#a855f7', border: 'none' }}
                    onClick={() => { handleArchive(selectedDoc.id, selectedDoc.nameCode); setSelectedDoc(null) }}>
                    <Archive size={14} /> Lưu trữ
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div style={{
          position: 'fixed', bottom: 24, right: 24, zIndex: 200,
          padding: '12px 20px', borderRadius: 'var(--radius-md)',
          background: toast.type === 'success' ? 'rgba(16,185,129,0.95)' : 'rgba(239,68,68,0.95)',
          color: 'white', fontSize: 14, fontWeight: 600,
          boxShadow: 'var(--shadow-lg)', animation: 'fadeIn 0.3s ease',
        }}>
          {toast.msg}
        </div>
      )}
    </>
  )
}
