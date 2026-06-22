import { useState, useEffect, useCallback } from 'react'
import { AlertTriangle, Plus, Download, MessageSquare, X, Send, RefreshCw, ChevronDown, Upload, Eye, Trash2 } from 'lucide-react'
import { issuesApi, projectsApi } from '../services/api'
import { useNavigate } from 'react-router-dom'
import Footer from '../components/Footer'

interface Issue {
  id: string
  title: string
  description: string | null
  status: string
  priority: string
  createdAt: string
  dueDate: string | null
  creator: { id: string; name: string } | null
  assignee: { id: string; name: string } | null
  _count?: { comments: number }
  cameraX?: number | null
  cameraY?: number | null
  cameraZ?: number | null
  targetX?: number | null
  targetY?: number | null
  targetZ?: number | null
  elementId?: string | null
  screenshotUrl?: string | null
}

const PRI_MAP: Record<string, { label: string; color: string }> = {
  CRITICAL: { label: '🔴 Nghiêm trọng', color: '#ef4444' },
  HIGH: { label: '🟠 Cao', color: '#f97316' },
  MEDIUM: { label: '🟡 Trung bình', color: '#eab308' },
  LOW: { label: '🟢 Thấp', color: '#22c55e' },
}

const STS_MAP: Record<string, { label: string; cls: string }> = {
  OPEN: { label: 'Mở', cls: 'badge-pending' },
  IN_PROGRESS: { label: 'Đang xử lý', cls: 'badge-wip' },
  RESOLVED: { label: 'Đã xử lý', cls: 'badge-approved' },
  CLOSED: { label: 'Đóng', cls: 'badge-published' },
}

// Fallback mock data when API is unreachable
const MOCK_ISSUES: Issue[] = [
  { id: '1', title: 'Va chạm ống HVAC với dầm D1-Tầng 3', description: 'Ống HVAC xuyên qua dầm D1 tầng 3, cần điều chỉnh cao độ.', status: 'OPEN', priority: 'HIGH', createdAt: '2026-05-08', dueDate: '2026-05-15', creator: { id: '1', name: 'Nguyễn Văn A' }, assignee: { id: '3', name: 'Lê Văn C' }, _count: { comments: 3 } },
  { id: '2', title: 'Ống nước xuyên qua cột C5', description: 'Ống nước DN100 cắt xuyên cột C5 tầng 2.', status: 'IN_PROGRESS', priority: 'CRITICAL', createdAt: '2026-05-07', dueDate: '2026-05-12', creator: { id: '1', name: 'Nguyễn Văn A' }, assignee: { id: '4', name: 'Phạm Thị D' }, _count: { comments: 7 } },
  { id: '3', title: 'Thiếu khoảng trống bảo trì AHU tầng kỹ thuật', description: null, status: 'OPEN', priority: 'MEDIUM', createdAt: '2026-05-06', dueDate: null, creator: { id: '2', name: 'Trần Thị B' }, assignee: { id: '1', name: 'Nguyễn Văn A' }, _count: { comments: 1 } },
  { id: '4', title: 'Sàn hạ cốt WC không đúng cao độ', description: 'Cao độ sàn WC chênh 50mm so với thiết kế.', status: 'RESOLVED', priority: 'LOW', createdAt: '2026-05-04', dueDate: '2026-05-10', creator: { id: '3', name: 'Lê Văn C' }, assignee: { id: '2', name: 'Trần Thị B' }, _count: { comments: 5 } },
]

function generateBcfXml(issues: Issue[]): string {
  const header = `<?xml version="1.0" encoding="UTF-8"?>
<Markup xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">`
  const topics = issues.map(issue => `
  <Topic Guid="${issue.id}" TopicType="Clash" TopicStatus="${issue.status}">
    <Title>${escapeXml(issue.title)}</Title>
    <Description>${escapeXml(issue.description || '')}</Description>
    <Priority>${issue.priority}</Priority>
    <CreationDate>${issue.createdAt}</CreationDate>
    <CreationAuthor>${escapeXml(issue.creator?.name || 'Unknown')}</CreationAuthor>
    ${issue.assignee ? `<AssignedTo>${escapeXml(issue.assignee.name)}</AssignedTo>` : ''}
    ${issue.dueDate ? `<DueDate>${issue.dueDate}</DueDate>` : ''}
  </Topic>`).join('')
  return header + topics + '\n</Markup>'
}

function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

export default function IssuesPage() {
  const currentUser = JSON.parse(localStorage.getItem('user') || '{"name":"Demo User","role":"BIM_MANAGER"}')
  const [issues, setIssues] = useState<Issue[]>([])
  const [filter, setFilter] = useState('')
  const [isLive, setIsLive] = useState(false)
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState<string | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [selectedIssue, setSelectedIssue] = useState<Issue | null>(null)
  const [statusMenu, setStatusMenu] = useState<string | null>(null)
  const [defaultProjectId, setDefaultProjectId] = useState<string | null>(null)
  const [comments, setComments] = useState<any[]>([])
  const [commentInput, setCommentInput] = useState('')
  const navigate = useNavigate()

  // Fetch default project on mount
  useEffect(() => {
    projectsApi.list().then(projects => {
      if (projects.length > 0) setDefaultProjectId(projects[0].id)
    }).catch(() => {})
  }, [])

  // Fetch issues from API
  const fetchIssues = useCallback(async () => {
    setLoading(true)
    try {
      const activeProjectId = localStorage.getItem('activeProjectId')
      const params: any = { projectId: activeProjectId || undefined }
      if (filter) params.status = filter
      const data = await issuesApi.list(params)
      setIssues(data.issues)
      setIsLive(true)
    } catch {
      setIssues(MOCK_ISSUES.filter(i => !filter || i.status === filter))
      setIsLive(false)
    }
    setLoading(false)
  }, [filter])

  useEffect(() => { fetchIssues() }, [fetchIssues])

  // Fetch comments when issue is selected
  useEffect(() => {
    if (!selectedIssue) { setComments([]); return }
    issuesApi.getComments(selectedIssue.id)
      .then(data => setComments(data))
      .catch(() => setComments([]))
  }, [selectedIssue?.id])

  // Update issue status
  const updateStatus = async (issueId: string, newStatus: string) => {
    setStatusMenu(null)
    try {
      await issuesApi.update(issueId, { status: newStatus })
      setIssues(prev => prev.map(i => i.id === issueId ? { ...i, status: newStatus } : i))
      setToast(`✅ Đã cập nhật trạng thái → ${STS_MAP[newStatus]?.label}`)
    } catch {
      setToast('❌ Không thể cập nhật trạng thái')
    }
    setTimeout(() => setToast(null), 3000)
  }

  // Delete issue
  const deleteIssue = async (issueId: string) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa issue này không?')) return
    try {
      await issuesApi.delete(issueId)
      setIssues(prev => prev.filter(i => i.id !== issueId))
      setSelectedIssue(null)
      setToast('✅ Đã xóa issue thành công')
    } catch {
      setToast('❌ Không thể xóa issue')
    }
    setTimeout(() => setToast(null), 3000)
  }

  // Create new issue
  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    try {
      await issuesApi.create({
        projectId: defaultProjectId,
        title: form.get('title'),
        description: form.get('description'),
        priority: form.get('priority') || 'MEDIUM',
      })
      setShowCreate(false)
      setToast('✅ Tạo issue thành công')
      fetchIssues()
    } catch {
      setToast('❌ Không thể tạo issue')
    }
    setTimeout(() => setToast(null), 3000)
  }

  const filtered = issues
  const stats = {
    total: issues.length,
    open: issues.filter(i => i.status === 'OPEN').length,
    progress: issues.filter(i => i.status === 'IN_PROGRESS').length,
    resolved: issues.filter(i => ['RESOLVED', 'CLOSED'].includes(i.status)).length,
  }

  return (
    <>
      <header className="topbar">
        <h1 className="topbar-title">
          <AlertTriangle size={20} style={{ marginRight: 8, verticalAlign: 'middle' }} />
          Quản lý Va chạm & Issues
          <span style={{
            marginLeft: 12, fontSize: 11, padding: '3px 10px', borderRadius: 100,
            background: isLive ? 'rgba(16,185,129,0.15)' : 'rgba(245,158,11,0.15)',
            color: isLive ? '#10b981' : '#f59e0b', fontWeight: 600,
          }}>
            {isLive ? '● LIVE' : '◌ DEMO'}
          </span>
        </h1>
        <div className="topbar-actions">
          <button className="btn btn-ghost btn-sm" onClick={fetchIssues} title="Refresh">
            <RefreshCw size={14} />
          </button>
          <button className="btn btn-secondary btn-sm" onClick={async () => {
            // BCF 2.1 ZIP from server (with viewpoints + snapshots); plain XML fallback in demo mode
            let blob: Blob
            const exportProjectId = localStorage.getItem('activeProjectId') || defaultProjectId
            try {
              if (!isLive || !exportProjectId) throw new Error('demo')
              blob = await issuesApi.exportBcf(exportProjectId)
            } catch {
              blob = new Blob([generateBcfXml(issues)], { type: 'application/xml' })
            }
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = `CDE-Issues-BCF-${new Date().toISOString().slice(0,10)}.bcf`
            a.click()
            URL.revokeObjectURL(url)
            setToast('✅ BCF exported successfully')
            setTimeout(() => setToast(null), 3000)
          }}><Download size={14} /> Export BCF</button>
          <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
            <Upload size={14} /> Import BCF
            <input type="file" accept=".bcf,.bcfzip,.xml" style={{ display: 'none' }} onChange={async (e) => {
              const file = e.target.files?.[0]; if (!file || !defaultProjectId) return
              try {
                const result = await issuesApi.importBcf(file, defaultProjectId)
                setToast(`✅ Imported ${result.imported} issues from BCF`)
                fetchIssues()
              } catch { setToast('❌ BCF import failed') }
              setTimeout(() => setToast(null), 3000)
            }} />
          </label>
          <button className="btn btn-primary btn-sm" onClick={() => setShowCreate(true)}>
            <Plus size={14} /> Tạo Issue
          </button>
        </div>
      </header>

      <div className="page-content animate-fadeIn">
        {/* Stats cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16, marginBottom: 24 }}>
          {[
            { label: 'Tổng Issues', value: stats.total, color: '#3b82f6', icon: '📋' },
            { label: 'Đang mở', value: stats.open, color: '#f97316', icon: '🔓' },
            { label: 'Đang xử lý', value: stats.progress, color: '#8b5cf6', icon: '⚙️' },
            { label: 'Đã giải quyết', value: stats.resolved, color: '#10b981', icon: '✅' },
          ].map(s => (
            <div key={s.label} className="card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ fontSize: 28 }}>{s.icon}</div>
              <div>
                <div style={{ fontSize: 22, fontWeight: 700, color: s.color }}>{s.value}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 500 }}>{s.label}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Filter tabs */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
          {['', 'OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'].map(s => (
            <button key={s} className={`btn btn-sm ${filter === s ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setFilter(s)}>
              {s ? STS_MAP[s]?.label : 'Tất cả'}
            </button>
          ))}
        </div>

        {/* Issues table */}
        <div className="card">
          {loading ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
              <RefreshCw size={24} style={{ animation: 'spin 1s linear infinite', marginBottom: 8 }} />
              <div>Đang tải issues...</div>
            </div>
          ) : filtered.length === 0 ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
              <AlertTriangle size={32} style={{ opacity: 0.3, marginBottom: 8 }} />
              <div>Không có issue nào</div>
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr><th>Issue</th><th>Mức độ</th><th>Trạng thái</th><th>Phụ trách</th><th>💬</th><th>Ngày</th></tr>
              </thead>
              <tbody>
                {filtered.map(issue => (
                  <tr key={issue.id} style={{ cursor: 'pointer' }} onClick={() => setSelectedIssue(issue)}>
                    <td>
                      <div style={{ fontWeight: 600, fontSize: 14 }}>{issue.title}</div>
                      {issue.description && (
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2, maxWidth: 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {issue.description}
                        </div>
                      )}
                    </td>
                    <td><span style={{ color: PRI_MAP[issue.priority]?.color, fontSize: 13 }}>{PRI_MAP[issue.priority]?.label}</span></td>
                    <td style={{ position: 'relative' }}>
                      <span
                        className={`badge ${STS_MAP[issue.status]?.cls}`}
                        style={{ cursor: 'pointer' }}
                        onClick={(e) => { e.stopPropagation(); setStatusMenu(statusMenu === issue.id ? null : issue.id) }}
                      >
                        {STS_MAP[issue.status]?.label} <ChevronDown size={10} style={{ marginLeft: 2 }} />
                      </span>
                      {statusMenu === issue.id && (
                        <div style={{
                          position: 'absolute', top: '100%', left: 0, zIndex: 50,
                          background: 'var(--bg-card)', border: '1px solid var(--border-primary)',
                          borderRadius: 'var(--radius-sm)', padding: 4, minWidth: 140,
                          boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
                        }}>
                          {Object.entries(STS_MAP).map(([key, val]) => (
                            <button
                              key={key}
                              onClick={(e) => { e.stopPropagation(); updateStatus(issue.id, key) }}
                              style={{
                                display: 'block', width: '100%', padding: '6px 12px', fontSize: 13,
                                background: issue.status === key ? 'var(--bg-hover)' : 'transparent',
                                border: 'none', color: 'var(--text-primary)', cursor: 'pointer',
                                textAlign: 'left', borderRadius: 4,
                              }}
                              onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-hover)')}
                              onMouseLeave={e => (e.currentTarget.style.background = issue.status === key ? 'var(--bg-hover)' : 'transparent')}
                            >
                              {val.label} {issue.status === key && '✓'}
                            </button>
                          ))}
                        </div>
                      )}
                    </td>
                    <td style={{ fontSize: 13 }}>{issue.assignee?.name || '—'}</td>
                    <td>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, color: 'var(--text-secondary)' }}>
                        <MessageSquare size={14} />{issue._count?.comments ?? 0}
                      </span>
                    </td>
                    <td style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                      {new Date(issue.createdAt).toLocaleDateString('vi-VN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <Footer />
      </div>

      {/* Create Issue Modal */}
      {showCreate && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 100,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }} onClick={() => setShowCreate(false)}>
          <div className="card animate-fadeIn" style={{ width: 500, maxHeight: '80vh', padding: 0 }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>🆕 Tạo Issue mới</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowCreate(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleCreate} style={{ padding: 20 }}>
              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6, color: 'var(--text-secondary)' }}>Tiêu đề *</label>
                <input name="title" required placeholder="Mô tả vấn đề va chạm..." style={{
                  width: '100%', padding: '10px 14px', borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-primary)', background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)', fontSize: 14,
                }} />
              </div>
              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6, color: 'var(--text-secondary)' }}>Mô tả</label>
                <textarea name="description" rows={3} placeholder="Chi tiết vấn đề..." style={{
                  width: '100%', padding: '10px 14px', borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-primary)', background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)', fontSize: 14, resize: 'vertical',
                }} />
              </div>
              <div style={{ marginBottom: 20 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6, color: 'var(--text-secondary)' }}>Mức độ ưu tiên</label>
                <select name="priority" defaultValue="MEDIUM" style={{
                  width: '100%', padding: '10px 14px', borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-primary)', background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)', fontSize: 14,
                }}>
                  {Object.entries(PRI_MAP).map(([k, v]) => (
                    <option key={k} value={k}>{v.label}</option>
                  ))}
                </select>
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowCreate(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary btn-sm"><Send size={14} /> Tạo Issue</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Issue Detail Drawer */}
      {selectedIssue && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 100,
          display: 'flex', justifyContent: 'flex-end',
        }} onClick={() => setSelectedIssue(null)}>
          <div className="animate-slideIn" style={{
            width: 420, height: '100%', background: 'var(--bg-card)',
            borderLeft: '1px solid var(--border-primary)', padding: 24, overflowY: 'auto',
          }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
              <h3 style={{ margin: 0, fontSize: 16, lineHeight: 1.4, paddingRight: 12 }}>{selectedIssue.title}</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setSelectedIssue(null)}><X size={16} /></button>
            </div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
              <span className={`badge ${STS_MAP[selectedIssue.status]?.cls}`}>{STS_MAP[selectedIssue.status]?.label}</span>
              <span style={{ color: PRI_MAP[selectedIssue.priority]?.color, fontSize: 13, fontWeight: 600 }}>
                {PRI_MAP[selectedIssue.priority]?.label}
              </span>
            </div>
            {selectedIssue.description && (
              <div style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 20, lineHeight: 1.6 }}>
                {selectedIssue.description}
              </div>
            )}
            {selectedIssue.screenshotUrl && (
              <div style={{ marginBottom: 20, borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid var(--border-primary)' }}>
                <img
                  src={selectedIssue.screenshotUrl}
                  alt="Issue Screenshot"
                  style={{ width: '100%', height: 'auto', display: 'block' }}
                />
              </div>
            )}
            <div style={{ borderTop: '1px solid var(--border-primary)', paddingTop: 16 }}>
              {[
                { label: 'Người tạo', value: selectedIssue.creator?.name || '—' },
                { label: 'Phụ trách', value: selectedIssue.assignee?.name || 'Chưa giao' },
                { label: 'Ngày tạo', value: new Date(selectedIssue.createdAt).toLocaleDateString('vi-VN') },
                { label: 'Hạn', value: selectedIssue.dueDate ? new Date(selectedIssue.dueDate).toLocaleDateString('vi-VN') : 'Không có' },
                ...(selectedIssue.targetX != null && selectedIssue.targetY != null && selectedIssue.targetZ != null ? [
                  { label: '🎯 Điểm sự cố', value: `X=${selectedIssue.targetX.toFixed(3)}, Y=${selectedIssue.targetY.toFixed(3)}, Z=${selectedIssue.targetZ.toFixed(3)}` }
                ] : []),
                { label: 'Bình luận', value: `${selectedIssue._count?.comments ?? 0} comments` },
              ].map(row => (
                <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', fontSize: 13, borderBottom: '1px solid var(--border-secondary)' }}>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>{row.label}</span>
                  <span style={{ fontWeight: 600 }}>{row.value}</span>
                </div>
              ))}
            </div>
            <div style={{ marginTop: 20, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {selectedIssue.cameraX != null && (
                <button className="btn btn-primary btn-sm" onClick={() => navigate(`/viewer?issueId=${selectedIssue.id}`)}>
                  <Eye size={14} /> Xem trong 3D
                </button>
              )}
              {Object.entries(STS_MAP)
                .filter(([k]) => k !== selectedIssue.status)
                .map(([k, v]) => (
                  <button key={k} className="btn btn-secondary btn-sm" onClick={() => {
                    updateStatus(selectedIssue.id, k)
                    setSelectedIssue({ ...selectedIssue, status: k })
                  }}>
                    → {v.label}
                  </button>
                ))}
              {(currentUser.role === 'ADMIN' || currentUser.role === 'BIM_MANAGER') && (
                <button className="btn btn-danger btn-sm" onClick={() => deleteIssue(selectedIssue.id)}>
                  <Trash2 size={14} /> Xóa Issue
                </button>
              )}
            </div>

            {/* Comment Thread */}
            <div style={{ marginTop: 20, borderTop: '1px solid var(--border-primary)', paddingTop: 16 }}>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                <MessageSquare size={14} /> Bình luận ({selectedIssue._count?.comments ?? 0})
              </div>
              {comments.length > 0 ? comments.map(c => (
                <div key={c.id} style={{ marginBottom: 12, display: 'flex', gap: 10 }}>
                  <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'linear-gradient(135deg, #3b82f6, #8b5cf6)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: 'white', flexShrink: 0 }}>
                    {c.user?.name?.charAt(0) || '?'}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                      <span style={{ fontWeight: 600 }}>{c.user?.name}</span>
                      <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>{new Date(c.createdAt).toLocaleString('vi-VN')}</span>
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4, lineHeight: 1.5 }}>{c.content}</div>
                  </div>
                </div>
              )) : (
                <div style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', padding: 12 }}>Chưa có bình luận</div>
              )}
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <input value={commentInput} onChange={e => setCommentInput(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && commentInput.trim()) { issuesApi.addComment(selectedIssue.id, commentInput); setComments(prev => [...prev, { id: Date.now(), content: commentInput, user: { name: 'Bạn' }, createdAt: new Date().toISOString() }]); setCommentInput('') } }}
                  placeholder="Viết bình luận..."
                  style={{ flex: 1, padding: '8px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-primary)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: 13 }} />
                <button className="btn btn-primary btn-sm" onClick={() => { if (!commentInput.trim()) return; issuesApi.addComment(selectedIssue.id, commentInput); setComments(prev => [...prev, { id: Date.now(), content: commentInput, user: { name: 'Bạn' }, createdAt: new Date().toISOString() }]); setCommentInput('') }}>
                  <Send size={14} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast notification */}
      {toast && (
        <div style={{
          position: 'fixed', bottom: 24, right: 24, padding: '12px 20px',
          background: toast.includes('✅') ? 'rgba(16,185,129,0.95)' : 'rgba(239,68,68,0.95)',
          color: 'white', borderRadius: 'var(--radius-sm)', fontSize: 14,
          fontWeight: 500, zIndex: 200, boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
          animation: 'fadeIn 0.3s ease',
        }}>
          {toast}
        </div>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </>
  )
}
