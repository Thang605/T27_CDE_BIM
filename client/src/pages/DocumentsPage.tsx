import { useState, useEffect, useCallback } from 'react'
import { Upload, Search, Filter, Download, CheckCircle, XCircle, Eye, RefreshCw, Database, HardDrive, Box } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import UploadDialog from '../components/UploadDialog'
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
}

const DISCIPLINE_COLORS: Record<string, string> = {
  ARC: '#3b82f6', STR: '#10b981', MEP: '#f59e0b', ELE: '#8b5cf6',
}

export default function DocumentsPage() {
  const [search, setSearch] = useState('')
  const [filterDiscipline, setFilterDiscipline] = useState('')
  const [showUpload, setShowUpload] = useState(false)
  const [docs, setDocs] = useState<any[]>(MOCK_DOCS)
  const [isLive, setIsLive] = useState(false)
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null)
  const navigate = useNavigate()

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3000)
  }

  const fetchDocs = useCallback(() => {
    const token = localStorage.getItem('accessToken')
    if (!token || token === 'demo-token') return

    documentsApi.list().then(data => {
      if (data.documents?.length > 0) {
        setDocs(data.documents)
        setIsLive(true)
      }
    }).catch(() => { /* fallback to mock */ })
  }, [])

  useEffect(() => { fetchDocs() }, [fetchDocs])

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
        </div>
      </header>
      <div className="page-content animate-fadeIn">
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
                      <button className="btn btn-ghost btn-sm" title="Xem"><Eye size={14} /></button>
                      {(doc.fileName?.endsWith('.ifc') || doc.docType === 'MO') && (
                        <button className="btn btn-ghost btn-sm" title="Xem 3D" style={{ color: 'var(--color-primary)' }}
                          onClick={() => navigate('/viewer')}>
                          <Box size={14} />
                        </button>
                      )}
                      <button className="btn btn-ghost btn-sm" title="Download"><Download size={14} /></button>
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
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <UploadDialog open={showUpload} onClose={() => setShowUpload(false)} onUploaded={fetchDocs} />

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
