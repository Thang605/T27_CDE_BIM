/**
 * ProjectsPage — Multi-project dashboard (Phase 3.13)
 */
import { useState, useEffect } from 'react'
import { FolderOpen, Plus, X, Users, FileText, AlertTriangle, ArrowRight, Building, Trash2, Edit2 } from 'lucide-react'
import { projectsApi, companiesApi } from '../services/api'
import { useNavigate, useLocation } from 'react-router-dom'

const STATUS_MAP: Record<string, { label: string; color: string }> = {
  ACTIVE: { label: 'Đang hoạt động', color: '#10b981' },
  ARCHIVED: { label: 'Lưu trữ', color: '#6b7280' },
  COMPLETED: { label: 'Hoàn thành', color: '#3b82f6' },
}

export default function ProjectsPage() {
  const [projects, setProjects] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const location = useLocation()
  const [showCreate, setShowCreate] = useState(location.state?.showCreate || false)
  const [isNewCompany, setIsNewCompany] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const navigate = useNavigate()

  const [companies, setCompanies] = useState<any[]>([])
  
  const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
  const isAdmin = currentUser.role === 'ADMIN'
  const isManager = currentUser.role === 'ADMIN' || currentUser.role === 'BIM_MANAGER'
  
  const [showEdit, setShowEdit] = useState(false)
  const [editingProject, setEditingProject] = useState<any | null>(null)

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
      let companyId = fd.get('companyId') as string;
      if (companyId === 'NEW') {
        const newCompanyName = fd.get('newCompanyName') as string;
        if (!newCompanyName) throw new Error('Vui lòng nhập tên đơn vị mới');
        const newCompany = await companiesApi.create({ name: newCompanyName });
        companyId = newCompany.id;
      }
      await projectsApi.create({ name: fd.get('name') as string, code: (fd.get('code') as string).toUpperCase(), description: fd.get('description') as string, companyId } as any)
      setShowCreate(false); setIsNewCompany(false); setToast('✅ Đã tạo dự án mới'); fetchProjects()
    } catch (err: any) { setToast(`❌ ${err.message}`) }
    setTimeout(() => setToast(null), 3000)
  }

  const handleEdit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingProject) return;
    const fd = new FormData(e.currentTarget);
    try {
      const name = fd.get('name') as string;
      const description = fd.get('description') as string;
      const status = fd.get('status') as string;
      const latStr = fd.get('latitude') as string;
      const lngStr = fd.get('longitude') as string;
      
      const latitude = latStr ? parseFloat(latStr) : null;
      const longitude = lngStr ? parseFloat(lngStr) : null;

      await projectsApi.update(editingProject.id, {
        name,
        description,
        status,
        latitude,
        longitude,
      });
      setShowEdit(false);
      setEditingProject(null);
      setToast('✅ Đã cập nhật thông tin dự án');
      fetchProjects();
    } catch (err: any) {
      setToast(`❌ ${err.message}`);
    }
    setTimeout(() => setToast(null), 3000);
  };

  const handleSetActive = (id: string, name: string) => {
    localStorage.setItem('activeProjectId', id);
    localStorage.setItem('activeProjectName', name);
    navigate('/dashboard')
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
                  onClick={() => handleSetActive(p.id, p.name)}>
                  <div style={{ height: 4, background: `linear-gradient(90deg, ${color}, ${color}88)` }} />
                  <div style={{ padding: 24 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                      <div>
                        <div style={{ fontSize: 18, fontWeight: 700 }}>{p.name}</div>
                        <div style={{ fontSize: 13, color: 'var(--text-accent)', fontFamily: 'monospace', marginTop: 2 }}>{p.code}</div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ padding: '3px 10px', borderRadius: 100, fontSize: 11, fontWeight: 600, background: `${STATUS_MAP[p.status]?.color || '#666'}20`, color: STATUS_MAP[p.status]?.color || '#666' }}>
                          {STATUS_MAP[p.status]?.label || p.status}
                        </span>
                        {isManager && (
                          <button
                            className="btn btn-ghost btn-sm"
                            style={{ color: 'var(--color-primary)', padding: '4px' }}
                            title="Chỉnh sửa dự án"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingProject(p);
                              setShowEdit(true);
                            }}
                          >
                            <Edit2 size={16} />
                          </button>
                        )}
                        <button 
                          className="btn btn-ghost btn-sm" 
                          style={{ color: '#ef4444', padding: '4px' }}
                          title="Xóa dự án"
                          onClick={async (e) => {
                            e.stopPropagation();
                            if (!isAdmin) {
                              setToast('❌ Bạn không có quyền xóa dự án. Chỉ Admin mới có thể thực hiện thao tác này.');
                              setTimeout(() => setToast(null), 3000);
                              return;
                            }
                            if (!confirm(`CẢNH BÁO: Bạn có chắc chắn muốn xóa dự án "${p.name}"?\n(Dự án có tài liệu hoặc issue sẽ không thể xóa được)`)) return;
                            try {
                              await projectsApi.delete(p.id);
                              setToast('✅ Đã xóa dự án');
                              if (localStorage.getItem('activeProjectId') === p.id) {
                                localStorage.removeItem('activeProjectId');
                                localStorage.removeItem('activeProjectName');
                              }
                              fetchProjects();
                            } catch (err: any) {
                              setToast(`❌ ${err.message}`);
                            }
                            setTimeout(() => setToast(null), 3000);
                          }}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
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

      {/* Edit Project Modal */}
      {showEdit && editingProject && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="card animate-fadeIn" style={{ width: 480, padding: 0 }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>✏️ Chỉnh sửa dự án</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => { setShowEdit(false); setEditingProject(null); }} aria-label="Đóng" title="Đóng"><X size={16} /></button>
            </div>
            <form onSubmit={handleEdit} style={{ padding: 20 }}>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Tên dự án *</label>
                <input name="name" required defaultValue={editingProject.name} className="form-input" />
              </div>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Trạng thái *</label>
                <select name="status" defaultValue={editingProject.status} required className="form-select">
                  <option value="ACTIVE">Đang hoạt động</option>
                  <option value="COMPLETED">Hoàn thành</option>
                  <option value="ARCHIVED">Lưu trữ</option>
                </select>
              </div>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Mô tả</label>
                <textarea name="description" rows={3} defaultValue={editingProject.description || ''} className="form-input" style={{ resize: 'vertical' }} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 20 }}>
                <div>
                  <label className="form-label">Vĩ độ (Latitude)</label>
                  <input name="latitude" type="number" step="any" min="-90" max="90" defaultValue={editingProject.latitude ?? ''} placeholder="VD: 16.0544" className="form-input" />
                </div>
                <div>
                  <label className="form-label">Kinh độ (Longitude)</label>
                  <input name="longitude" type="number" step="any" min="-180" max="180" defaultValue={editingProject.longitude ?? ''} placeholder="VD: 108.2022" className="form-input" />
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setShowEdit(false); setEditingProject(null); }}>Hủy</button>
                <button type="submit" className="btn btn-primary btn-sm">Lưu thay đổi</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Project Modal */}
      {showCreate && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="card animate-fadeIn" style={{ width: 480, padding: 0 }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>🆕 Tạo dự án mới</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowCreate(false)} aria-label="Đóng" title="Đóng"><X size={16} /></button>
            </div>
            <form onSubmit={handleCreate} style={{ padding: 20 }}>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Đơn vị chủ quản *</label>
                <select name="companyId" required className="form-select" onChange={(e) => setIsNewCompany(e.target.value === 'NEW')}>
                  <option value="">-- Chọn Đơn vị --</option>
                  {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  <option value="NEW" style={{ fontWeight: 'bold', color: 'var(--color-primary)' }}>+ Tạo đơn vị mới...</option>
                </select>
              </div>
              {isNewCompany && (
                <div style={{ marginBottom: 16, padding: 12, background: 'rgba(59,130,246,0.05)', border: '1px dashed var(--color-primary)', borderRadius: 'var(--radius-sm)' }}>
                  <label className="form-label">Tên đơn vị mới *</label>
                  <input name="newCompanyName" required placeholder="VD: Công ty CP Xây dựng ABC" className="form-input" />
                </div>
              )}
              <div style={{ marginBottom: 16 }}><label className="form-label">Tên dự án *</label><input name="name" required placeholder="VD: Khu đô thị Sunrise - Phase 2" className="form-input" /></div>
              <div style={{ marginBottom: 16 }}><label className="form-label">Mã dự án *</label><input name="code" required placeholder="VD: PRJ02" className="form-input" style={{ textTransform: 'uppercase' }} pattern="[A-Za-z0-9_]+" /></div>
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
