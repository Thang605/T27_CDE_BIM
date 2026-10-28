import { useState, useEffect, useCallback } from 'react'
import { FileQuestion, Plus, X, Send, RefreshCw, ChevronDown, MessageSquare, Clock, CheckCircle2, Calendar } from 'lucide-react'
import { rfiApi, projectsApi } from '../services/api'

const STS_MAP: Record<string, { label: string; cls: string }> = {
  DRAFT: { label: 'Nháp', cls: 'badge-wip' },
  OPEN: { label: 'Đang mở', cls: 'badge-pending' },
  ANSWERED: { label: 'Đã trả lời', cls: 'badge-approved' },
  CLOSED: { label: 'Đóng', cls: 'badge-published' },
  REJECTED: { label: 'Từ chối', cls: 'badge-rejected' },
}

const PRI_MAP: Record<string, { label: string; color: string }> = {
  CRITICAL: { label: '🔴 Nghiêm trọng', color: '#ef4444' },
  HIGH: { label: '🟠 Cao', color: '#f97316' },
  MEDIUM: { label: '🟡 Trung bình', color: '#eab308' },
  LOW: { label: '🟢 Thấp', color: '#22c55e' },
}

const inputStyle: React.CSSProperties = {
  width: '100%', padding: '10px 14px', borderRadius: 'var(--radius-sm)',
  border: '1px solid var(--border-primary)', background: 'var(--bg-secondary)',
  color: 'var(--text-primary)', fontSize: 14, fontFamily: 'var(--font-sans)',
}

export default function RfiPage() {
  const [rfis, setRfis] = useState<any[]>([])
  const [filter, setFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState<string | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [selectedRfi, setSelectedRfi] = useState<any | null>(null)
  const [statusMenu, setStatusMenu] = useState<string | null>(null)
  const [projectId, setProjectId] = useState<string | null>(null)
  const [members, setMembers] = useState<any[]>([])
  const [commentInput, setCommentInput] = useState('')
  const [rfiCounter, setRfiCounter] = useState(1)

  // Load project
  useEffect(() => {
    const active = localStorage.getItem('activeProjectId')
    if (active) { setProjectId(active); return }
    projectsApi.list().then(p => { if (p.length > 0) setProjectId(p[0].id) }).catch(() => {})
  }, [])

  // Load members for assignee dropdown
  useEffect(() => {
    if (!projectId) return
    projectsApi.get(projectId).then(p => setMembers(p.members || [])).catch(() => {})
  }, [projectId])

  // Fetch RFIs
  const fetchRfis = useCallback(async () => {
    if (!projectId) return
    setLoading(true)
    try {
      const params: any = {}
      if (filter) params.status = filter
      const data = await rfiApi.list(projectId, params)
      setRfis(data)
      setRfiCounter(data.length + 1)
    } catch { setRfis([]) }
    setLoading(false)
  }, [projectId, filter])

  useEffect(() => { fetchRfis() }, [fetchRfis])

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(null), 3000) }

  // Update status
  const updateStatus = async (rfiId: string, newStatus: string) => {
    if (!projectId) return
    setStatusMenu(null)
    try {
      await rfiApi.update(projectId, rfiId, { status: newStatus })
      setRfis(prev => prev.map(r => r.id === rfiId ? { ...r, status: newStatus } : r))
      if (selectedRfi?.id === rfiId) setSelectedRfi((p: any) => ({ ...p, status: newStatus }))
      showToast(`✅ Cập nhật → ${STS_MAP[newStatus]?.label}`)
    } catch { showToast('❌ Không thể cập nhật') }
  }

  // Create RFI
  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!projectId) return
    const fd = new FormData(e.currentTarget)
    try {
      const code = (fd.get('code') as string) || `RFI-${String(rfiCounter).padStart(3, '0')}`
      await rfiApi.create(projectId, {
        code,
        title: fd.get('title') as string,
        question: fd.get('question') as string,
        priority: (fd.get('priority') as string) || 'MEDIUM',
        assigneeId: (fd.get('assigneeId') as string) || undefined,
        dueDate: (fd.get('dueDate') as string) || undefined,
      })
      setShowCreate(false)
      showToast('✅ Tạo RFI thành công')
      fetchRfis()
    } catch { showToast('❌ Không thể tạo RFI') }
  }

  // Send comment
  const sendComment = async (isOfficial = false) => {
    if (!commentInput.trim() || !projectId || !selectedRfi) return
    try {
      const c = await rfiApi.addComment(projectId, selectedRfi.id, commentInput, isOfficial)
      setSelectedRfi((p: any) => ({
        ...p,
        comments: [...(p.comments || []), c],
        ...(isOfficial ? { status: 'ANSWERED' } : {}),
      }))
      setCommentInput('')
      if (isOfficial) {
        setRfis(prev => prev.map(r => r.id === selectedRfi.id ? { ...r, status: 'ANSWERED' } : r))
        showToast('✅ Đã gửi câu trả lời chính thức')
      }
    } catch { showToast('❌ Lỗi gửi bình luận') }
  }

  // Load detail
  const openDetail = async (rfi: any) => {
    if (!projectId) return
    try {
      const detail = await rfiApi.get(projectId, rfi.id)
      setSelectedRfi(detail)
    } catch { setSelectedRfi(rfi) }
  }

  const stats = {
    total: rfis.length,
    open: rfis.filter(r => r.status === 'OPEN').length,
    answered: rfis.filter(r => r.status === 'ANSWERED').length,
    closed: rfis.filter(r => r.status === 'CLOSED').length,
  }

  return (
    <>
      <header className="topbar">
        <h1 className="topbar-title">
          <FileQuestion size={20} style={{ marginRight: 8, verticalAlign: 'middle' }} />
          Phiếu Yêu Cầu (RFI)
        </h1>
        <div className="topbar-actions">
          <button className="btn btn-ghost btn-sm" onClick={fetchRfis} title="Làm mới" aria-label="Làm mới"><RefreshCw size={14} /></button>
          <button className="btn btn-primary btn-sm" onClick={() => setShowCreate(true)}><Plus size={14} /> Tạo RFI</button>
        </div>
      </header>

      <div className="page-content animate-fadeIn">
        {/* Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16, marginBottom: 24 }}>
          {[
            { label: 'Tổng RFI', value: stats.total, color: '#3b82f6', icon: '📋' },
            { label: 'Đang mở', value: stats.open, color: '#f97316', icon: '📬' },
            { label: 'Đã trả lời', value: stats.answered, color: '#10b981', icon: '✅' },
            { label: 'Đã đóng', value: stats.closed, color: '#8b5cf6', icon: '🔒' },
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

        {/* Filter */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
          {['', 'OPEN', 'ANSWERED', 'CLOSED', 'REJECTED'].map(s => (
            <button key={s} className={`btn btn-sm ${filter === s ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setFilter(s)}>
              {s ? STS_MAP[s]?.label : 'Tất cả'}
            </button>
          ))}
        </div>

        {/* Table */}
        <div className="card">
          {loading ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
              <RefreshCw size={24} style={{ animation: 'spin 1s linear infinite', marginBottom: 8 }} />
              <div>Đang tải RFI...</div>
            </div>
          ) : rfis.length === 0 ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
              <FileQuestion size={32} style={{ opacity: 0.3, marginBottom: 8 }} />
              <div>Chưa có phiếu yêu cầu nào</div>
            </div>
          ) : (
            <table className="data-table">
              <thead><tr><th>Mã</th><th>Tiêu đề</th><th>Ưu tiên</th><th>Trạng thái</th><th>Người trả lời</th><th>Hạn</th><th>💬</th></tr></thead>
              <tbody>
                {rfis.map(rfi => (
                  <tr key={rfi.id} style={{ cursor: 'pointer' }} onClick={() => openDetail(rfi)}>
                    <td><span style={{ fontWeight: 700, color: 'var(--color-primary)', fontSize: 13 }}>{rfi.code}</span></td>
                    <td>
                      <div style={{ fontWeight: 600, fontSize: 14 }}>{rfi.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>bởi {rfi.creator?.name || '—'}</div>
                    </td>
                    <td><span style={{ color: PRI_MAP[rfi.priority]?.color, fontSize: 13 }}>{PRI_MAP[rfi.priority]?.label}</span></td>
                    <td style={{ position: 'relative' }}>
                      <span className={`badge ${STS_MAP[rfi.status]?.cls}`} style={{ cursor: 'pointer' }}
                        onClick={e => { e.stopPropagation(); setStatusMenu(statusMenu === rfi.id ? null : rfi.id) }}>
                        {STS_MAP[rfi.status]?.label} <ChevronDown size={10} style={{ marginLeft: 2 }} />
                      </span>
                      {statusMenu === rfi.id && (
                        <div style={{ position: 'absolute', top: '100%', left: 0, zIndex: 50, background: 'var(--bg-card)', border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-sm)', padding: 4, minWidth: 140, boxShadow: '0 8px 24px rgba(0,0,0,0.3)' }}>
                          {Object.entries(STS_MAP).map(([k, v]) => (
                            <button key={k} onClick={e => { e.stopPropagation(); updateStatus(rfi.id, k) }}
                              style={{ display: 'block', width: '100%', padding: '6px 12px', fontSize: 13, background: rfi.status === k ? 'var(--bg-hover)' : 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', textAlign: 'left', borderRadius: 4 }}
                              onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-hover)')}
                              onMouseLeave={e => (e.currentTarget.style.background = rfi.status === k ? 'var(--bg-hover)' : 'transparent')}>
                              {v.label} {rfi.status === k && '✓'}
                            </button>
                          ))}
                        </div>
                      )}
                    </td>
                    <td style={{ fontSize: 13 }}>{rfi.assignee?.name || '—'}</td>
                    <td style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                      {rfi.dueDate ? new Date(rfi.dueDate).toLocaleDateString('vi-VN') : '—'}
                    </td>
                    <td>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, color: 'var(--text-secondary)' }}>
                        <MessageSquare size={14} />{rfi._count?.comments ?? 0}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Create RFI Modal */}
      {showCreate && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => setShowCreate(false)}>
          <div className="card animate-fadeIn" style={{ width: 560, maxHeight: '85vh', padding: 0, overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>📝 Tạo Phiếu Yêu Cầu (RFI) mới</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowCreate(false)} title="Đóng" aria-label="Đóng"><X size={16} /></button>
            </div>
            <form onSubmit={handleCreate} style={{ padding: 20 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6, color: 'var(--text-secondary)' }}>Mã RFI</label>
                  <input name="code" defaultValue={`RFI-${String(rfiCounter).padStart(3, '0')}`} style={inputStyle} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6, color: 'var(--text-secondary)' }}>Mức ưu tiên</label>
                  <select name="priority" defaultValue="MEDIUM" style={inputStyle}>
                    {Object.entries(PRI_MAP).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select>
                </div>
              </div>
              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6, color: 'var(--text-secondary)' }}>Tiêu đề *</label>
                <input name="title" required placeholder="Tóm tắt ngắn gọn nội dung yêu cầu..." style={inputStyle} />
              </div>
              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6, color: 'var(--text-secondary)' }}>Nội dung câu hỏi *</label>
                <textarea name="question" required rows={4} placeholder="Mô tả chi tiết nội dung cần được giải đáp..." style={{ ...inputStyle, resize: 'vertical' }} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 20 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6, color: 'var(--text-secondary)' }}>Người trả lời</label>
                  <select name="assigneeId" style={inputStyle}>
                    <option value="">— Chưa chỉ định —</option>
                    {members.map((m: any) => <option key={m.user?.id || m.id} value={m.user?.id || m.id}>{m.user?.name || m.name}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6, color: 'var(--text-secondary)' }}>Hạn trả lời</label>
                  <input name="dueDate" type="date" style={inputStyle} />
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowCreate(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary btn-sm"><Send size={14} /> Gửi RFI</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RFI Detail Drawer */}
      {selectedRfi && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 100, display: 'flex', justifyContent: 'flex-end' }} onClick={() => setSelectedRfi(null)}>
          <div className="animate-slideIn" style={{ width: 480, height: '100%', background: 'var(--bg-card)', borderLeft: '1px solid var(--border-primary)', padding: 24, overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
              <div>
                <div style={{ fontSize: 13, color: 'var(--color-primary)', fontWeight: 700, marginBottom: 4 }}>{selectedRfi.code}</div>
                <h3 style={{ margin: 0, fontSize: 16, lineHeight: 1.4 }}>{selectedRfi.title}</h3>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => setSelectedRfi(null)} title="Đóng" aria-label="Đóng"><X size={16} /></button>
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
              <span className={`badge ${STS_MAP[selectedRfi.status]?.cls}`}>{STS_MAP[selectedRfi.status]?.label}</span>
              <span style={{ color: PRI_MAP[selectedRfi.priority]?.color, fontSize: 13, fontWeight: 600 }}>{PRI_MAP[selectedRfi.priority]?.label}</span>
            </div>

            {/* Question */}
            <div style={{ background: 'var(--bg-secondary)', borderRadius: 'var(--radius-sm)', padding: 16, marginBottom: 20, borderLeft: '3px solid var(--color-primary)' }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 8 }}>NỘI DUNG CÂU HỎI</div>
              <div style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{selectedRfi.question}</div>
            </div>

            {/* Info rows */}
            <div style={{ borderTop: '1px solid var(--border-primary)', paddingTop: 16 }}>
              {[
                { icon: '👤', label: 'Người tạo', value: `${selectedRfi.creator?.name || '—'}${selectedRfi.creator?.company?.name ? ` (${selectedRfi.creator.company.name})` : ''}` },
                { icon: '🎯', label: 'Người trả lời', value: selectedRfi.assignee?.name || 'Chưa chỉ định' },
                { icon: '📅', label: 'Ngày tạo', value: new Date(selectedRfi.createdAt).toLocaleDateString('vi-VN') },
                { icon: '⏰', label: 'Hạn trả lời', value: selectedRfi.dueDate ? new Date(selectedRfi.dueDate).toLocaleDateString('vi-VN') : 'Không có' },
                ...(selectedRfi.linkedDocument ? [{ icon: '📎', label: 'Tài liệu', value: selectedRfi.linkedDocument.nameCode }] : []),
              ].map(row => (
                <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', fontSize: 13, borderBottom: '1px solid var(--border-secondary)' }}>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>{row.icon} {row.label}</span>
                  <span style={{ fontWeight: 600 }}>{row.value}</span>
                </div>
              ))}
            </div>

            {/* Status actions */}
            <div style={{ marginTop: 16, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {Object.entries(STS_MAP).filter(([k]) => k !== selectedRfi.status).map(([k, v]) => (
                <button key={k} className="btn btn-secondary btn-sm" onClick={() => updateStatus(selectedRfi.id, k)}>→ {v.label}</button>
              ))}
            </div>

            {/* Comments / Answers */}
            <div style={{ marginTop: 20, borderTop: '1px solid var(--border-primary)', paddingTop: 16 }}>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                <MessageSquare size={14} /> Trao đổi ({selectedRfi.comments?.length || 0})
              </div>

              {(selectedRfi.comments || []).length > 0 ? (selectedRfi.comments || []).map((c: any) => (
                <div key={c.id} style={{ marginBottom: 12, display: 'flex', gap: 10 }}>
                  <div style={{ width: 28, height: 28, borderRadius: '50%', background: c.isOfficialAnswer ? 'linear-gradient(135deg, #10b981, #059669)' : 'linear-gradient(135deg, #3b82f6, #8b5cf6)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: 'white', flexShrink: 0 }}>
                    {c.isOfficialAnswer ? '✓' : (c.user?.name?.charAt(0) || '?')}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                      <span style={{ fontWeight: 600 }}>
                        {c.user?.name}{c.user?.company?.name ? ` (${c.user.company.name})` : ''}
                        {c.isOfficialAnswer && <span style={{ marginLeft: 6, color: '#10b981', fontSize: 11 }}>✅ Trả lời chính thức</span>}
                      </span>
                      <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>{new Date(c.createdAt).toLocaleString('vi-VN')}</span>
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4, lineHeight: 1.5 }}>{c.content}</div>
                  </div>
                </div>
              )) : (
                <div style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', padding: 12 }}>Chưa có phản hồi</div>
              )}

              {/* Comment input */}
              <div style={{ marginTop: 12 }}>
                <textarea value={commentInput} onChange={e => setCommentInput(e.target.value)} placeholder="Nhập phản hồi..." rows={2}
                  style={{ ...inputStyle, resize: 'vertical', marginBottom: 8 }} />
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button className="btn btn-secondary btn-sm" onClick={() => sendComment(false)} disabled={!commentInput.trim()}>
                    <Send size={14} /> Bình luận
                  </button>
                  <button className="btn btn-success btn-sm" style={{ background: '#10b981', color: 'white' }}
                    onClick={() => sendComment(true)} disabled={!commentInput.trim()}>
                    <CheckCircle2 size={14} /> Trả lời chính thức
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div style={{
          position: 'fixed', bottom: 24, right: 24, padding: '12px 20px',
          background: toast.includes('✅') ? 'rgba(16,185,129,0.95)' : 'rgba(239,68,68,0.95)',
          color: 'white', borderRadius: 'var(--radius-sm)', fontSize: 14,
          fontWeight: 500, zIndex: 200, boxShadow: '0 8px 24px rgba(0,0,0,0.3)', animation: 'fadeIn 0.3s ease',
        }}>{toast}</div>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </>
  )
}
