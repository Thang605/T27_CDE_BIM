import { useState, useEffect } from 'react'
import { Users, UserPlus, Trash2, X, Plus, Edit2 } from 'lucide-react'
import { projectsApi, companiesApi, usersApi } from '../services/api'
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

export default function ProjectMembersPage() {
  const [projectMembers, setProjectMembers] = useState<any[]>([])
  const [allCompanies, setAllCompanies] = useState<any[]>([])
  const [showAddProjectMember, setShowAddProjectMember] = useState(false)
  const [users, setUsers] = useState<UserInfo[]>([])
  const [userToast, setUserToast] = useState<string | null>(null)
  const [isNewUser, setIsNewUser] = useState(false)
  const [editingMember, setEditingMember] = useState<any | null>(null)
  const [deletingMember, setDeletingMember] = useState<any | null>(null)
  const activeProjectId = localStorage.getItem('activeProjectId')
  const activeProjectName = localStorage.getItem('activeProjectName')

  const ROLE_MAP: Record<string, { label: string; color: string }> = {
    ADMIN: { label: 'Admin', color: '#ef4444' },
    BIM_MANAGER: { label: 'BIM Manager', color: '#3b82f6' },
    ENGINEER: { label: 'Kỹ sư', color: '#10b981' },
    VIEWER: { label: 'Xem', color: '#8b5cf6' },
  }

  useEffect(() => {
    if (activeProjectId) {
      projectsApi.get(activeProjectId).then(data => {
        if (data.members) setProjectMembers(data.members)
      }).catch(() => {})
    }
    companiesApi.list().then(data => setAllCompanies(data)).catch(() => {})

    usersApi.list()
      .then(data => setUsers(data.map((u: any) => ({
        id: u.id, name: u.name, email: u.email, role: u.role,
        isActive: u.isActive, createdAt: u.createdAt,
        companyName: u.company?.name,
        companyId: u.companyId
      }))))
      .catch(() => setUsers([]))
  }, [activeProjectId])

  return (
    <>
      <header className="topbar">
        <h1 className="topbar-title">
          <Users size={20} style={{ marginRight: 8, verticalAlign: 'middle' }} />
          Thành viên dự án
        </h1>
      </header>

      <div className="page-content animate-fadeIn">
        {userToast && (
          <div style={{
            position: 'fixed', top: 20, right: 20, zIndex: 1000,
            padding: '12px 24px', borderRadius: 8, color: 'white',
            background: userToast.startsWith('✅') ? '#10b981' : '#ef4444',
            boxShadow: 'var(--shadow-lg)', fontWeight: 600,
          }}>
            {userToast}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
          <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
            👥 {projectMembers.length} thành viên trong dự án <strong>{activeProjectName || ''}</strong>
          </div>
          {activeProjectId && (
            <button className="btn btn-primary btn-sm" onClick={() => setShowAddProjectMember(true)}>
              <UserPlus size={14} /> Thêm thành viên
            </button>
          )}
        </div>

        {!activeProjectId ? (
          <div className="card" style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
            Vui lòng chọn một dự án từ Cổng thông tin (Portal) để xem thành viên.
          </div>
        ) : projectMembers.length === 0 ? (
          <div className="card" style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
            Chưa có thành viên nào trong dự án này.
          </div>
        ) : (
          <div className="card">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Thành viên</th>
                  <th>Email</th>
                  <th>Đơn vị</th>
                  <th>Vai trò trong dự án</th>
                  <th>Ngày thêm</th>
                  <th>Người thêm</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {projectMembers.map(pm => (
                  <tr key={pm.userId}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{
                          width: 32, height: 32, borderRadius: '50%',
                          background: `linear-gradient(135deg, ${ROLE_MAP[pm.role]?.color || '#666'}, ${ROLE_MAP[pm.role]?.color || '#666'}88)`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: 13, fontWeight: 700, color: 'white',
                        }}>
                          {pm.user?.name?.charAt(0) || '?'}
                        </div>
                        <div style={{ fontWeight: 600 }}>{pm.user?.name || 'Unknown'}</div>
                      </div>
                    </td>
                    <td style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{pm.user?.email || '—'}</td>
                    <td style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                      {pm.user?.company?.name || <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>Chưa gán</span>}
                    </td>
                    <td>
                      <span style={{
                        padding: '3px 10px', borderRadius: 100, fontSize: 11, fontWeight: 600,
                        background: `${ROLE_MAP[pm.role]?.color || '#666'}20`,
                        color: ROLE_MAP[pm.role]?.color || '#666',
                      }}>
                        {ROLE_MAP[pm.role]?.label || pm.role}
                      </span>
                    </td>
                    <td style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                      {pm.joinedAt ? new Date(pm.joinedAt).toLocaleDateString('vi-VN') : '—'}
                    </td>
                    <td style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                      {pm.addedByName || 'Hệ thống'}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className="btn btn-ghost btn-sm" style={{ color: 'var(--text-secondary)' }} onClick={() => setEditingMember(pm)}>
                          <Edit2 size={14} />
                        </button>
                        <button className="btn btn-ghost btn-sm" style={{ color: '#ef4444' }} onClick={() => setDeletingMember(pm)}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Footer />
      </div>

      {/* Modal: Add Project Member */}
      {showAddProjectMember && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="card animate-fadeIn" style={{ width: 400, padding: 0 }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>👥 Thêm Thành viên vào Dự án</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => { setShowAddProjectMember(false); setIsNewUser(false); }}><X size={16} /></button>
            </div>
            <form onSubmit={async (e) => {
              e.preventDefault();
              if (!activeProjectId) return;
              const fd = new FormData(e.currentTarget);
              try {
                let userId = fd.get('userId') as string;
                if (userId === 'NEW') {
                  const newEmail = fd.get('newEmail') as string;
                  const newName = fd.get('newName') as string;
                  const newCompanyId = fd.get('newCompanyId') as string;
                  if (!newEmail || !newName || !newCompanyId) throw new Error('Vui lòng điền đủ thông tin tài khoản mới');
                  
                  const createdUser = await usersApi.create({
                    email: newEmail,
                    name: newName,
                    role: 'VIEWER', // Default system role for inline created users
                    companyId: newCompanyId,
                  });
                  
                  setUsers(prev => [{
                    id: createdUser.id, name: createdUser.name, email: createdUser.email,
                    role: createdUser.role, isActive: true, createdAt: createdUser.createdAt,
                    companyName: allCompanies.find(c => c.id === newCompanyId)?.name,
                  }, ...prev]);
                  
                  userId = createdUser.id;
                }

                const newMember = await projectsApi.addMember(activeProjectId, userId, fd.get('role') as string);
                setProjectMembers(prev => [...prev, newMember]);
                setShowAddProjectMember(false);
                setIsNewUser(false);
                setUserToast('✅ Thêm thành viên thành công');
              } catch (err: any) {
                setUserToast('❌ ' + err.message);
              }
              setTimeout(() => setUserToast(null), 3000);
            }} style={{ padding: 20 }}>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Chọn Người dùng hệ thống *</label>
                <select name="userId" required className="form-select" onChange={(e) => setIsNewUser(e.target.value === 'NEW')}>
                  <option value="">-- Chọn Người dùng --</option>
                  {users
                    .filter(u => !projectMembers.some(pm => pm.userId === u.id))
                    .map(u => <option key={u.id} value={u.id}>{u.name} ({u.email})</option>)
                  }
                  <option value="NEW" style={{ fontWeight: 'bold', color: 'var(--color-primary)' }}>+ Tạo tài khoản mới...</option>
                </select>
                {!isNewUser && <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>Lưu ý: Chỉ những người dùng đã được tạo tài khoản trên hệ thống mới xuất hiện ở đây. Nếu chưa có, chọn "Tạo tài khoản mới...".</div>}
              </div>
              
              {isNewUser && (
                <div style={{ marginBottom: 16, padding: 12, background: 'rgba(59,130,246,0.05)', border: '1px dashed var(--color-primary)', borderRadius: 'var(--radius-sm)' }}>
                  <div style={{ marginBottom: 12 }}>
                    <label className="form-label">Email tài khoản mới *</label>
                    <input name="newEmail" type="email" required placeholder="example@abc.com" className="form-input" />
                  </div>
                  <div style={{ marginBottom: 12 }}>
                    <label className="form-label">Họ và Tên *</label>
                    <input name="newName" required placeholder="Nguyễn Văn A" className="form-input" />
                  </div>
                  <div>
                    <label className="form-label">Thuộc Đơn vị / Công ty *</label>
                    <select name="newCompanyId" required className="form-select">
                      <option value="">-- Chọn Đơn vị --</option>
                      {allCompanies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 8 }}>Mật khẩu mặc định: <strong style={{ color: 'var(--text-secondary)' }}>Abc@1234</strong></div>
                </div>
              )}
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Vai trò trong dự án *</label>
                <select name="role" required className="form-select">
                  <option value="VIEWER">Xem (Viewer)</option>
                  <option value="ENGINEER">Kỹ sư (Engineer)</option>
                  <option value="BIM_MANAGER">BIM Manager</option>
                  <option value="ADMIN">Quản trị viên (Admin)</option>
                </select>
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 24 }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setShowAddProjectMember(false); setIsNewUser(false); }}>Hủy</button>
                <button type="submit" className="btn btn-primary btn-sm"><Plus size={14} /> Thêm vào dự án</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal: Edit Project Member */}
      {editingMember && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="card animate-fadeIn" style={{ width: 400, padding: 0 }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>👥 Chỉnh sửa vai trò thành viên</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setEditingMember(null)}><X size={16} /></button>
            </div>
            <form onSubmit={async (e) => {
              e.preventDefault();
              if (!activeProjectId) return;
              const fd = new FormData(e.currentTarget);
              const role = fd.get('role') as string;
              try {
                const updated = await projectsApi.updateMember(activeProjectId, editingMember.userId, role);
                setProjectMembers(prev => prev.map(m => m.userId === editingMember.userId ? { ...m, role: updated.role } : m));
                setEditingMember(null);
                setUserToast('✅ Cập nhật vai trò thành công');
              } catch (err: any) {
                setUserToast('❌ ' + err.message);
              }
              setTimeout(() => setUserToast(null), 3000);
            }} style={{ padding: 20 }}>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Thành viên</label>
                <input type="text" disabled value={editingMember.user?.name || ''} className="form-input" style={{ opacity: 0.7 }} />
              </div>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Email</label>
                <input type="text" disabled value={editingMember.user?.email || ''} className="form-input" style={{ opacity: 0.7 }} />
              </div>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Vai trò trong dự án *</label>
                <select name="role" defaultValue={editingMember.role} required className="form-select">
                  <option value="VIEWER">Xem (Viewer)</option>
                  <option value="ENGINEER">Kỹ sư (Engineer)</option>
                  <option value="BIM_MANAGER">BIM Manager</option>
                  <option value="ADMIN">Quản trị viên (Admin)</option>
                </select>
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 24 }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditingMember(null)}>Hủy</button>
                <button type="submit" className="btn btn-primary btn-sm">Lưu thay đổi</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Confirm Delete Project Member */}
      {deletingMember && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="card animate-fadeIn" style={{ width: 420, padding: 0 }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 16, color: '#ef4444', display: 'flex', alignItems: 'center', gap: 8 }}>
                ⚠️ Xác nhận xóa thành viên
              </h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setDeletingMember(null)}><X size={16} /></button>
            </div>
            <div style={{ padding: 20 }}>
              <p style={{ margin: '0 0 16px 0', fontSize: 14, color: 'var(--text-secondary)' }}>
                Bạn có chắc chắn muốn xóa thành viên sau khỏi dự án này?
              </p>
              
              <div style={{ background: 'var(--bg-secondary)', padding: 12, borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-primary)', marginBottom: 20, fontSize: 13 }}>
                <div style={{ display: 'flex', marginBottom: 6 }}><span style={{ width: 100, color: 'var(--text-muted)' }}>Họ và Tên:</span> <strong style={{ color: 'var(--text-primary)' }}>{deletingMember.user?.name || 'Unknown'}</strong></div>
                <div style={{ display: 'flex', marginBottom: 6 }}><span style={{ width: 100, color: 'var(--text-muted)' }}>Email:</span> <span style={{ color: 'var(--text-secondary)' }}>{deletingMember.user?.email || '—'}</span></div>
                <div style={{ display: 'flex', marginBottom: 6 }}><span style={{ width: 100, color: 'var(--text-muted)' }}>Đơn vị:</span> <span style={{ color: 'var(--text-secondary)' }}>{deletingMember.user?.company?.name || '—'}</span></div>
                <div style={{ display: 'flex' }}><span style={{ width: 100, color: 'var(--text-muted)' }}>Vai trò:</span> <span style={{ color: ROLE_MAP[deletingMember.role]?.color, fontWeight: 600 }}>{ROLE_MAP[deletingMember.role]?.label || deletingMember.role}</span></div>
              </div>

              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDeletingMember(null)}>Hủy</button>
                <button type="button" className="btn btn-danger btn-sm" style={{ background: '#ef4444', color: 'white' }} onClick={async () => {
                  if (!activeProjectId) return;
                  try {
                    await projectsApi.removeMember(activeProjectId, deletingMember.userId);
                    setProjectMembers(prev => prev.filter(p => p.userId !== deletingMember.userId));
                    setDeletingMember(null);
                    setUserToast('✅ Xóa thành viên thành công');
                  } catch (e: any) {
                    setUserToast('❌ ' + e.message);
                  }
                  setTimeout(() => setUserToast(null), 3000);
                }}>Xác nhận xóa</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
