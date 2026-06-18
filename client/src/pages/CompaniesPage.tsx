import { useState, useEffect } from 'react'
import { Building, Plus, Trash2, X, AlertTriangle } from 'lucide-react'
import { companiesApi } from '../services/api'
import Footer from '../components/Footer'

export default function CompaniesPage() {
  const [companies, setCompanies] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null)

  const fetchCompanies = async () => {
    setLoading(true)
    try { setCompanies(await companiesApi.list()) } catch { /* silent */ }
    setLoading(false)
  }
  useEffect(() => { fetchCompanies() }, [])

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); 
    const fd = new FormData(e.currentTarget)
    try {
      await companiesApi.create({ name: fd.get('name') as string })
      setShowCreate(false); 
      setToast('✅ Đã tạo đơn vị mới'); 
      fetchCompanies()
    } catch (err: any) { 
      setToast(`❌ ${err.message}`) 
    }
    setTimeout(() => setToast(null), 3000)
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await companiesApi.delete(deleteTarget.id);
      setToast('✅ Đã xóa đơn vị');
      fetchCompanies();
    } catch (err: any) {
      setToast(`❌ ${err.message}`);
    }
    setDeleteTarget(null);
    setTimeout(() => setToast(null), 3000);
  }

  return (
    <>
      <header className="topbar">
        <h1 className="topbar-title">
          <Building size={20} style={{ marginRight: 8, verticalAlign: 'middle' }} />
          Quản lý Đơn vị
        </h1>
        <div className="topbar-actions">
          <button className="btn btn-primary btn-sm" onClick={() => setShowCreate(true)}>
            <Plus size={14} /> Thêm Đơn vị
          </button>
        </div>
      </header>
      <div className="page-content animate-fadeIn">
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Đang tải...</div>
        ) : companies.length === 0 ? (
          <div style={{ padding: 60, textAlign: 'center' }}>
            <Building size={48} style={{ color: 'var(--text-muted)', opacity: 0.3, marginBottom: 12 }} />
            <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>Chưa có đơn vị nào</div>
            <button className="btn btn-primary" onClick={() => setShowCreate(true)}><Plus size={16} /> Thêm Đơn vị đầu tiên</button>
          </div>
        ) : (
          <div className="card">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Tên đơn vị</th>
                  <th>Số dự án đang tham gia</th>
                  <th>Số thành viên</th>
                  <th>Ngày tham gia</th>
                  <th style={{ width: 80 }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {companies.map(c => (
                  <tr key={c.id}>
                    <td style={{ fontWeight: 600 }}>{c.name}</td>
                    <td>{c._count?.projects || 0}</td>
                    <td>{c._count?.users || 0}</td>
                    <td>{new Date(c.createdAt).toLocaleDateString()}</td>
                    <td>
                      <button className="btn btn-ghost btn-sm" style={{ color: '#ef4444' }} onClick={() => setDeleteTarget({ id: c.id, name: c.name })}>
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Footer />
      </div>

      {/* Modal xác nhận xóa */}
      {deleteTarget && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => setDeleteTarget(null)}>
          <div className="card animate-fadeIn" style={{ width: 400, padding: 0 }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-primary)', display: 'flex', alignItems: 'center', gap: 10 }}>
              <AlertTriangle size={20} style={{ color: '#ef4444' }} />
              <h3 style={{ margin: 0, fontSize: 16 }}>Xác nhận xóa</h3>
            </div>
            <div style={{ padding: 20 }}>
              <p style={{ margin: '0 0 20px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                Bạn có chắc chắn muốn xóa đơn vị <strong style={{ color: 'var(--text-primary)' }}>"{deleteTarget.name}"</strong> không? Hành động này không thể hoàn tác.
              </p>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button className="btn btn-secondary btn-sm" onClick={() => setDeleteTarget(null)}>Hủy</button>
                <button className="btn btn-sm" style={{ background: '#ef4444', color: 'white', border: 'none' }} onClick={confirmDelete}>
                  <Trash2 size={14} /> Xóa đơn vị
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showCreate && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="card animate-fadeIn" style={{ width: 400, padding: 0 }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>🏢 Thêm Đơn vị mới</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowCreate(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleCreate} style={{ padding: 20 }}>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Tên Đơn vị / Công ty *</label>
                <input name="name" required placeholder="VD: Công ty CP Xây dựng XYZ" className="form-input" />
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 24 }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowCreate(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary btn-sm"><Plus size={14} /> Thêm mới</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {toast && (
        <div style={{
          position: 'fixed', bottom: 24, right: 24, zIndex: 200, padding: '12px 20px',
          background: toast.startsWith('✅') ? '#10b981' : '#ef4444', color: 'white',
          borderRadius: 8, fontWeight: 600, boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
          animation: 'slideIn 0.3s ease'
        }}>
          {toast}
        </div>
      )}
    </>
  )
}

