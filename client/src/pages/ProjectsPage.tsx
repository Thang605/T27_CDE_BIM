/**
 * ProjectsPage — Multi-project dashboard (Phase 3.13)
 */
import { useState, useEffect } from 'react'
import { FolderOpen, Plus, X, Users, FileText, AlertTriangle, ArrowRight, Building } from 'lucide-react'
import { projectsApi, companiesApi } from '../services/api'
import { useNavigate } from 'react-router-dom'

const STATUS_MAP: Record<string, { label: string; color: string }> = {
  ACTIVE: { label: 'Đang hoạt động', color: '#10b981' },
  ARCHIVED: { label: 'Lưu trữ', color: '#6b7280' },
  COMPLETED: { label: 'Hoàn thành', color: '#3b82f6' },
}

export default function ProjectsPage() {
  const [projects, setProjects] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const navigate = useNavigate()

  const [companies, setCompanies] = useState<any[]>([])

  const fetchProjects = async () => {
    setLoading(true)
    try { 
      setProjects(await projectsApi.list()) 
      setCompanies(await companiesApi.list())
    } catch { /* silent */ }
    setLoading(false)
  }
  useEffect(() => { fetchProjects() }, [])

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const fd = new FormData(e.currentTarget)
    try {
      await projectsApi.create({ name: fd.get('name') as string, code: fd.get('code') as string, description: fd.get('description') as string, companyId: fd.get('companyId') as string })
      setShowCreate(false); setToast('✅ Đã tạo dự án mới'); fetchProjects()
    } catch (err: any) { setToast(`❌ ${err.message}`) }
    setTimeout(() => setToast(null), 3000)
  }

  const handleSetActive = (id: string) => {
    localStorage.setItem('activeProjectId', id); navigate('/dashboard')
  }

  const cardColors = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4', '#ef4444']

  return (
    <>
      <header className="topbar">
        <h1 className="topbar-title"><FolderOpen size={20} style={{ marginRight: 8, verticalAlign: 'middle' }} />Quản lý dự án</h1>
        <div className="topbar-actions">
          <button className="btn btn-primary btn-sm" onClick={() => setShowCreate(true)}><Plus size={14} /> Tạo dự án</button>
        </div>
      </header>
      <div className="page-content animate-fadeIn">
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Đang tải...</div>
        ) : projects.length === 0 ? (
          <div style={{ padding: 60, textAlign: 'center' }}>
            <FolderOpen size={48} style={{ color: 'var(--text-muted)', opacity: 0.3, marginBottom: 12 }} />
            <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>Chưa có dự án nào</div>
            <button className="btn btn-primary" onClick={() => setShowCreate(true)}><Plus size={16} /> Tạo dự án đầu tiên</button>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 20 }}>
            {projects.map((p, i) => {
              const color = cardColors[i % cardColors.length]; const active = localStorage.getItem('activeProjectId') === p.id
              return (
                <div key={p.id} className="card" style={{ overflow: 'hidden', cursor: 'pointer', border: active ? `2px solid ${color}` : undefined }}
                  onClick={() => handleSetActive(p.id)}>
                  <div style={{ height: 4, background: `linear-gradient(90deg, ${color}, ${color}88)` }} />
                  <div style={{ padding: 24 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                      <div>
                        <div style={{ fontSize: 18, fontWeight: 700 }}>{p.name}</div>
                        <div style={{ fontSize: 13, color: 'var(--text-accent)', fontFamily: 'monospace', marginTop: 2 }}>{p.code}</div>
                      </div>
                      <span style={{ padding: '3px 10px', borderRadius: 100, fontSize: 11, fontWeight: 600, background: `${STATUS_MAP[p.status]?.color || '#666'}20`, color: STATUS_MAP[p.status]?.color || '#666' }}>
                        {STATUS_MAP[p.status]?.label || p.status}
                      </span>
                    </div>
                    {p.description && <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16, lineHeight: 1.5 }}>{p.description}</div>}
                    <div style={{ display: 'flex', gap: 16, fontSize: 13, color: 'var(--text-muted)' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><FileText size={14} /> {p._count?.documents || 0}</span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><AlertTriangle size={14} /> {p._count?.issues || 0}</span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Users size={14} /> {p._count?.members || 0}</span>
                    </div>
                    {active && <div style={{ marginTop: 12, fontSize: 11, fontWeight: 700, color, display: 'flex', alignItems: 'center', gap: 4 }}>● Đang hoạt động <ArrowRight size={12} /></div>}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Create Project Modal */}
      {showCreate && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="card animate-fadeIn" style={{ width: 480, padding: 0 }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>🆕 Tạo dự án mới</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowCreate(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleCreate} style={{ padding: 20 }}>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Đơn vị chủ quản *</label>
                <select name="companyId" required className="form-select">
                  <option value="">-- Chọn Đơn vị --</option>
                  {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div style={{ marginBottom: 16 }}><label className="form-label">Tên dự án *</label><input name="name" required placeholder="VD: Khu đô thị Sunrise - Phase 2" className="form-input" /></div>
              <div style={{ marginBottom: 16 }}><label className="form-label">Mã dự án *</label><input name="code" required placeholder="VD: PRJ02" className="form-input" style={{ textTransform: 'uppercase' }} pattern="[A-Za-z0-9]+" /></div>
              <div style={{ marginBottom: 20 }}><label className="form-label">Mô tả</label><textarea name="description" rows={3} placeholder="Mô tả ngắn gọn về dự án..." className="form-input" style={{ resize: 'vertical' }} /></div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowCreate(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary btn-sm"><Plus size={14} /> Tạo dự án</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {toast && <div style={{ position: 'fixed', bottom: 24, right: 24, padding: '12px 20px', background: toast.includes('✅') ? 'rgba(16,185,129,0.95)' : 'rgba(239,68,68,0.95)', color: 'white', borderRadius: 'var(--radius-sm)', fontSize: 14, fontWeight: 500, zIndex: 200, boxShadow: 'var(--shadow-lg)', animation: 'fadeIn 0.3s ease' }}>{toast}</div>}
    </>
  )
}
