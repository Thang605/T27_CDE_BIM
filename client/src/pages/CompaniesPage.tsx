import { useState, useEffect, useMemo } from 'react'
import { Building2, Plus, Trash2, X, AlertTriangle, Edit2, UserPlus, Shield, ChevronDown, ChevronRight } from 'lucide-react'
import { companiesApi, usersApi } from '../services/api'
import Footer from '../components/Footer'

interface UserInfo {
  id: string
  name: string
  email: string
  role: string
  isActive: boolean
  createdAt: string
  companyName?: string
  companyId?: string
}

export default function CompaniesPage() {
  const [companies, setCompanies] = useState<any[]>([])
  const [users, setUsers] = useState<UserInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreateCompany, setShowCreateCompany] = useState(false)
  const [showCreateUser, setShowCreateUser] = useState(false)
  const [editUser, setEditUser] = useState<UserInfo | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null)
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set())

  const toggleGroup = (groupId: string) => {
    setCollapsedGroups(prev => {
      const next = new Set(prev)
      if (next.has(groupId)) next.delete(groupId)
      else next.add(groupId)
      return next
    })
  }

  const ROLE_MAP: Record<string, { label: string; color: string }> = {
    ADMIN: { label: 'Admin', color: '#ef4444' },
    BIM_MANAGER: { label: 'BIM Manager', color: '#3b82f6' },
    ENGINEER: { label: 'Kỹ sư', color: '#10b981' },
    VIEWER: { label: 'Xem', color: '#8b5cf6' },
  }

  const currentUser = JSON.parse(localStorage.getItem('user') || '{"role":"VIEWER"}')
  const isSystemAdmin = currentUser.role === 'ADMIN'

  const fetchData = async () => {
    setLoading(true)
    try { 
      const [comps, usrs] = await Promise.all([
        companiesApi.list(),
        usersApi.list()
      ])
      setCompanies(comps)
      setUsers(usrs.map((u: any) => ({
        id: u.id, name: u.name, email: u.email, role: u.role,
        isActive: u.isActive, createdAt: u.createdAt,
        companyName: u.company?.name,
        companyId: u.companyId
      })))
    } catch { /* silent */ }
    setLoading(false)
  }
  
  useEffect(() => { 
    if (isSystemAdmin) fetchData() 
    else setLoading(false)
  }, [isSystemAdmin])

  const groups = useMemo(() => {
    const companyMap = new Map<string, any>()
    companies.forEach(c => {
      companyMap.set(c.id, {
        companyId: c.id,
        company: c,
        users: []
      })
    })

    const independent: any = {
      companyId: null,
      company: null,
      users: []
    }

    users.forEach(u => {
      if (u.companyId && companyMap.has(u.companyId)) {
        companyMap.get(u.companyId).users.push(u)
      } else {
        independent.users.push(u)
      }
    })

    const result = Array.from(companyMap.values())
    if (independent.users.length > 0) result.push(independent)
    return result
  }, [companies, users])

  const handleCreateCompany = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); 
    const fd = new FormData(e.currentTarget)
    try {
      await companiesApi.create({ name: fd.get('name') as string })
      setShowCreateCompany(false); 
      setToast('✅ Đã tạo đơn vị mới'); 
      fetchData()
    } catch (err: any) { 
      setToast(`❌ ${err.message}`) 
    }
    setTimeout(() => setToast(null), 3000)
  }

  const handleCreateUser = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      const newUser = await usersApi.create({
        email: fd.get('email') as string,
        name: fd.get('name') as string,
        password: (fd.get('password') as string) || undefined,
        role: fd.get('role') as string,
        companyId: (fd.get('companyId') as string) || undefined,
      });
      setUsers(prev => [{
        id: newUser.id, name: newUser.name, email: newUser.email,
        role: newUser.role, isActive: true, createdAt: newUser.createdAt,
        companyName: newUser.company?.name,
        companyId: newUser.companyId
      }, ...prev]);
      setShowCreateUser(false);
      setToast('✅ Tạo tài khoản thành công');
    } catch (err: any) {
      setToast(`❌ ${err.message}`);
    }
    setTimeout(() => setToast(null), 3000);
  }

  const handleEditUser = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editUser) return;
    const fd = new FormData(e.currentTarget);
    try {
      const data = {
        name: fd.get('name') as string,
        role: fd.get('role') as string,
        companyId: fd.get('companyId') as string,
        isActive: fd.get('isActive') === 'true',
      };
      await usersApi.update(editUser.id, data);
      setEditUser(null);
      setToast('✅ Cập nhật thành công');
      fetchData();
    } catch (err: any) {
      setToast(`❌ ${err.message}`);
    }
    setTimeout(() => setToast(null), 3000);
  }

  const confirmDeleteCompany = async () => {
    if (!deleteTarget) return;
    try {
      await companiesApi.delete(deleteTarget.id);
      setToast('✅ Đã xóa đơn vị');
      fetchData();
    } catch (err: any) {
      setToast(`❌ ${err.message}`);
    }
    setDeleteTarget(null);
    setTimeout(() => setToast(null), 3000);
  }

  if (!isSystemAdmin) {
    return (
      <div style={{ padding: 60, textAlign: 'center' }}>
        <Shield size={48} style={{ color: 'var(--text-muted)', opacity: 0.3, marginBottom: 16 }} />
        <div style={{ fontSize: 18, fontWeight: 700, color: '#ef4444', marginBottom: 8 }}>Truy cập bị từ chối</div>
        <div style={{ color: 'var(--text-secondary)' }}>Bạn không có quyền xem thông tin hệ thống. Chỉ Admin mới có thể truy cập khu vực này.</div>
      </div>
    )
  }

  return (
    <>
      <header className="topbar">
        <h1 className="topbar-title">
          <Building2 size={20} style={{ marginRight: 8, verticalAlign: 'middle' }} />
          Quản lý Đơn vị & Thành viên
        </h1>
        <div className="topbar-actions" style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn-primary btn-sm" onClick={() => setShowCreateCompany(true)}>
            <Plus size={14} /> Thêm Đơn vị
          </button>
          <button className="btn btn-primary btn-sm" onClick={() => setShowCreateUser(true)}>
            <UserPlus size={14} /> Thêm Tài khoản
          </button>
        </div>
      </header>
      <div className="page-content animate-fadeIn">
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Đang tải...</div>
        ) : companies.length === 0 && users.length === 0 ? (
          <div style={{ padding: 60, textAlign: 'center' }}>
            <Building2 size={48} style={{ color: 'var(--text-muted)', opacity: 0.3, marginBottom: 12 }} />
            <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>Chưa có đơn vị hoặc tài khoản nào</div>
          </div>
        ) : (
          <div className="card">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Tên Đơn vị / Tài khoản</th>
                  <th>Email</th>
                  <th>Vai trò</th>
                  <th>Trạng thái</th>
                  <th>Ngày tạo</th>
                  <th style={{ width: 80 }}>Thao tác</th>
                </tr>
              </thead>
              {groups.map((group: any) => (
                <tbody key={group.companyId || 'independent'}>
                  {/* Company Row */}
                  <tr style={{ background: 'var(--bg-secondary)', cursor: 'pointer' }} onClick={() => toggleGroup(group.companyId || 'independent')}>
                    <td colSpan={6} style={{ padding: '12px 16px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{ display: 'flex', alignItems: 'center', color: 'var(--text-secondary)' }}>
                            {collapsedGroups.has(group.companyId || 'independent') ? <ChevronRight size={18} /> : <ChevronDown size={18} />}
                          </div>
                          <div style={{
                            width: 32, height: 32, borderRadius: 4,
                            background: group.companyId ? `linear-gradient(135deg, var(--color-primary), var(--color-primary-light))` : '#9ca3af',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: 13, fontWeight: 700, color: 'white',
                          }}>
                            {group.company?.name?.charAt(0) || '?'}
                          </div>
                          <div>
                            <div style={{ fontWeight: 600, fontSize: 14 }}>
                              {group.company?.name || 'Tài khoản độc lập / Chưa gán đơn vị'}
                            </div>
                            {group.companyId && (
                              <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
                                {group.company?._count?.projects || 0} dự án | {group.users.length} thành viên
                              </div>
                            )}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                          {group.companyId && (
                            <button className="btn btn-ghost btn-sm" style={{ color: '#ef4444', height: 28 }} onClick={() => setDeleteTarget({ id: group.company.id, name: group.company.name })}>
                              <Trash2 size={14} /> Xóa đơn vị
                            </button>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                  
                  
                  {/* Users Rows */}
                  {!collapsedGroups.has(group.companyId || 'independent') && (
                    <>
                      {group.users.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 16, fontStyle: 'italic', fontSize: 13 }}>
                        Chưa có tài khoản nào thuộc đơn vị này.
                      </td>
                    </tr>
                  ) : group.users.map((u: any) => (
                    <tr key={u.id}>
                      <td style={{ paddingLeft: 32 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{
                            width: 28, height: 28, borderRadius: '50%',
                            background: ROLE_MAP[u.role]?.color || '#3b82f6',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: 12, fontWeight: 700, color: 'white',
                          }}>
                            {u.name.charAt(0)}
                          </div>
                          <div style={{ fontWeight: 500 }}>{u.name}</div>
                        </div>
                      </td>
                      <td style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{u.email}</td>
                      <td>
                        <span style={{
                          padding: '3px 10px', borderRadius: 100, fontSize: 11, fontWeight: 600,
                          background: `${ROLE_MAP[u.role]?.color || '#666'}20`,
                          color: ROLE_MAP[u.role]?.color || '#666',
                        }}>
                          {ROLE_MAP[u.role]?.label || u.role}
                        </span>
                      </td>
                      <td style={{ fontSize: 13, fontWeight: 600, color: u.isActive ? '#10b981' : '#ef4444' }}>
                        ● {u.isActive ? 'Active' : 'Inactive'}
                      </td>
                      <td style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                        {new Date(u.createdAt).toLocaleDateString('vi-VN')}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button className="btn btn-ghost btn-sm" title="Cập nhật" style={{ color: 'var(--text-secondary)' }} onClick={() => setEditUser(u)}>
                            <Edit2 size={14} />
                          </button>
                          <button className="btn btn-ghost btn-sm" title="Xóa tài khoản" style={{ color: '#ef4444' }} onClick={async () => {
                            if (!confirm(`Bạn có chắc chắn muốn xóa tài khoản ${u.name}?`)) return
                            try {
                              await usersApi.delete(u.id)
                              setUsers(prev => prev.map(x => x.id === u.id ? { ...x, isActive: false } : x))
                              setToast('✅ Đã xóa tài khoản thành công')
                            } catch { setToast('❌ Không thể thực hiện') }
                            setTimeout(() => setToast(null), 3000)
                          }}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                    </>
                  )}
                </tbody>
              ))}
            </table>
          </div>
        )}
        <Footer />
      </div>

      {/* Modal xác nhận xóa đơn vị */}
      {deleteTarget && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => setDeleteTarget(null)}>
          <div className="card animate-fadeIn" style={{ width: 400, padding: 0 }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-primary)', display: 'flex', alignItems: 'center', gap: 10 }}>
              <AlertTriangle size={20} style={{ color: '#ef4444' }} />
              <h3 style={{ margin: 0, fontSize: 16 }}>Xác nhận xóa Đơn vị</h3>
            </div>
            <div style={{ padding: 20 }}>
              <p style={{ margin: '0 0 20px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                Bạn có chắc chắn muốn xóa đơn vị <strong style={{ color: 'var(--text-primary)' }}>"{deleteTarget.name}"</strong> không? Hành động này không thể hoàn tác.
              </p>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button className="btn btn-secondary btn-sm" onClick={() => setDeleteTarget(null)}>Hủy</button>
                <button className="btn btn-sm" style={{ background: '#ef4444', color: 'white', border: 'none' }} onClick={confirmDeleteCompany}>
                  <Trash2 size={14} /> Xóa đơn vị
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Thêm Đơn vị */}
      {showCreateCompany && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="card animate-fadeIn" style={{ width: 400, padding: 0 }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>🏢 Thêm Đơn vị mới</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowCreateCompany(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleCreateCompany} style={{ padding: 20 }}>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Tên Đơn vị / Công ty *</label>
                <input name="name" required placeholder="VD: Công ty CP Xây dựng XYZ" className="form-input" />
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 24 }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowCreateCompany(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary btn-sm"><Plus size={14} /> Thêm mới</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Thêm Tài khoản */}
      {showCreateUser && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="card animate-fadeIn" style={{ width: 400, padding: 0 }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>👤 Tạo Tài khoản hệ thống</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowCreateUser(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleCreateUser} style={{ padding: 20 }}>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Đơn vị / Đối tác *</label>
                <select name="companyId" className="form-input" required>
                  <option value="">-- Chọn đơn vị --</option>
                  {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>Vui lòng chọn Đơn vị trước khi tạo tài khoản.</div>
              </div>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Email *</label>
                <input type="email" name="email" required placeholder="example@abc-design.vn" className="form-input" />
              </div>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Họ và Tên *</label>
                <input name="name" required placeholder="Nguyễn Văn A" className="form-input" />
              </div>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Vai trò hệ thống</label>
                <select name="role" className="form-input">
                  <option value="VIEWER">Xem (Viewer)</option>
                  <option value="ENGINEER">Kỹ sư (Engineer)</option>
                  <option value="BIM_MANAGER">BIM Manager</option>
                  <option value="ADMIN">Quản trị viên (Admin)</option>
                </select>
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 24 }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowCreateUser(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary btn-sm">Tạo mới</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Sửa Tài khoản */}
      {editUser && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="card animate-fadeIn" style={{ width: 400, padding: 0 }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>✏️ Cập nhật Tài khoản</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setEditUser(null)}><X size={16} /></button>
            </div>
            <form onSubmit={handleEditUser} style={{ padding: 20 }}>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Email</label>
                <input value={editUser.email} disabled className="form-input" style={{ opacity: 0.6 }} />
              </div>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Họ và Tên *</label>
                <input name="name" required defaultValue={editUser.name} className="form-input" />
              </div>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Đơn vị / Đối tác *</label>
                <select name="companyId" defaultValue={(editUser as any).companyId || ''} className="form-input" required>
                  <option value="">-- Chọn đơn vị --</option>
                  {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Vai trò</label>
                <select name="role" defaultValue={editUser.role} className="form-input">
                  <option value="VIEWER">Xem (Viewer)</option>
                  <option value="ENGINEER">Kỹ sư (Engineer)</option>
                  <option value="BIM_MANAGER">BIM Manager</option>
                  <option value="ADMIN">Quản trị viên (Admin)</option>
                </select>
              </div>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Trạng thái</label>
                <select name="isActive" defaultValue={editUser.isActive ? 'true' : 'false'} className="form-input">
                  <option value="true">Đang hoạt động (Active)</option>
                  <option value="false">Đã xóa / Vô hiệu hóa (Inactive)</option>
                </select>
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 24 }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditUser(null)}>Hủy</button>
                <button type="submit" className="btn btn-primary btn-sm">Lưu thay đổi</button>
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
          animation: 'fadeIn 0.3s ease'
        }}>
          {toast}
        </div>
      )}
    </>
  )
}
