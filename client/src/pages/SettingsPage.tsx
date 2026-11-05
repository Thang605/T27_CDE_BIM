import { useState, useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { Settings, Users, Database, Shield, Globe, Server, Check, Trash2, UserPlus, ScrollText, Building, Plus, X, Edit2 } from 'lucide-react'
import { projectsApi, auditApi, companiesApi, usersApi } from '../services/api'

interface SystemInfo {
  dbStatus: 'connected' | 'disconnected'
  serverUrl: string
  wasmStatus: 'ready' | 'error'
  version: string
}

interface UserInfo {
  id: string
  name: string
  email: string
  role: string
  isActive: boolean
  createdAt: string
  companyName?: string
}

export default function SettingsPage() {
  const location = useLocation()
  const [activeTab, setActiveTab] = useState<'general' | 'project_members' | 'companies' | 'users' | 'system' | 'audit'>(location.state?.tab || 'general')
  const [projects, setProjects] = useState<any[]>([])
  const [projectCompanies, setProjectCompanies] = useState<any[]>([])
  const [projectMembers, setProjectMembers] = useState<any[]>([])
  const [allCompanies, setAllCompanies] = useState<any[]>([])
  const [showAddCompany, setShowAddCompany] = useState(false)
  const [showAddProjectMember, setShowAddProjectMember] = useState(false)
  const [users, setUsers] = useState<UserInfo[]>([])
  const [auditLogs, setAuditLogs] = useState<any[]>([])
  const [auditLoading, setAuditLoading] = useState(false)
  const [showCreateUser, setShowCreateUser] = useState(false)
  const [editUser, setEditUser] = useState<UserInfo | null>(null)
  const [userToast, setUserToast] = useState<string | null>(null)
  const [isNewUser, setIsNewUser] = useState(false)
  const activeProjectId = localStorage.getItem('activeProjectId')
  const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
  const isAdmin = currentUser.role === 'ADMIN'
  const [sysInfo, setSysInfo] = useState<SystemInfo>({
    dbStatus: 'disconnected', serverUrl: 'http://localhost:3001',
    wasmStatus: 'ready', version: '1.0.0-beta',
  })
  const [toast] = useState<string | null>(null)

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
      setUserToast('✅ Cập nhật thành công');
      // Refetch
      usersApi.list().then(data => setUsers(data.map((u: any) => ({
        id: u.id, name: u.name, email: u.email, role: u.role,
        isActive: u.isActive, createdAt: u.createdAt,
        companyName: u.company?.name,
        companyId: u.companyId
      }))));
    } catch (err: any) {
      setUserToast(`❌ ${err.message}`);
    }
    setTimeout(() => setUserToast(null), 3000);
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
      }, ...prev]);
      setShowCreateUser(false);
      setUserToast('✅ Tạo tài khoản thành công');
    } catch (err: any) {
      setUserToast(`❌ ${err.message}`);
    }
    setTimeout(() => setUserToast(null), 3000);
  }

  useEffect(() => {
    fetch('/api/health')
      .then(r => r.json())
      .then(data => setSysInfo(prev => ({
        ...prev,
        dbStatus: data.database || 'connected',
        version: data.version || prev.version,
        serverUrl: `http://localhost:3001 (uptime: ${data.uptime ? Math.floor(data.uptime / 60) + 'min' : '?'})`,
      })))
      .catch(() => {})

    projectsApi.list()
      .then(data => setProjects(data))
      .catch(() => {})

    if (activeProjectId) {
      projectsApi.getCompanies(activeProjectId).then(data => setProjectCompanies(data)).catch(() => {})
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
  }, [])

  const ROLE_MAP: Record<string, { label: string; color: string }> = {
    ADMIN: { label: 'Admin', color: '#ef4444' },
    BIM_MANAGER: { label: 'BIM Manager', color: '#3b82f6' },
    ENGINEER: { label: 'Kỹ sư', color: '#10b981' },
    VIEWER: { label: 'Xem', color: '#8b5cf6' },
  }

  const baseTabs = [
    { key: 'general' as const, label: 'Dự án', icon: Globe },
    ...(activeProjectId ? [{ key: 'project_members' as const, label: 'Thành viên dự án', icon: Users }] : []),
    { key: 'companies' as const, label: 'Đối tác', icon: Building },
  ]
  const adminTabs = [
    { key: 'users' as const, label: 'Tài khoản hệ thống', icon: Shield },
    { key: 'system' as const, label: 'Hệ thống', icon: Server },
    { key: 'audit' as const, label: 'Nhật ký', icon: ScrollText },
  ]
  const tabs = [...baseTabs, ...adminTabs]

  return (
    <>
      <header className="topbar">
        <h1 className="topbar-title">
          <Settings size={20} style={{ marginRight: 8, verticalAlign: 'middle' }} />
          Cài đặt hệ thống
        </h1>
      </header>

      <div className="page-content animate-fadeIn">
        <div style={{ display: 'flex', gap: 4, marginBottom: 24, borderBottom: '1px solid var(--border-primary)', paddingBottom: 0 }}>
          {tabs.map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              style={{
                display: 'flex', alignItems: 'center', gap: 8, padding: '10px 20px',
                fontSize: 14, fontWeight: activeTab === tab.key ? 600 : 400,
                color: activeTab === tab.key ? 'var(--color-primary)' : 'var(--text-secondary)',
                background: 'transparent', border: 'none', cursor: 'pointer',
                borderBottom: activeTab === tab.key ? '2px solid var(--color-primary)' : '2px solid transparent',
                marginBottom: -1, transition: 'all 0.2s',
              }}
            >
              <tab.icon size={16} />{tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'general' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
            <div className="card">
              <div className="card-header"><h3><Globe size={16} style={{ marginRight: 8, verticalAlign: 'middle' }} />Dự án hiện tại</h3></div>
              <div className="card-body">
                {projects.length > 0 ? projects.map(p => (
                  <div key={p.id} style={{ padding: '16px 0', borderBottom: '1px solid var(--border-secondary)' }}>
                    <div style={{ fontSize: 16, fontWeight: 700 }}>{p.name}</div>
                    <div style={{ display: 'flex', gap: 16, marginTop: 8, fontSize: 13, color: 'var(--text-secondary)' }}>
                      <span>📋 Mã: <strong style={{ color: 'var(--text-accent)' }}>{p.code}</strong></span>
                      <span>📄 {p._count?.documents || 0} tài liệu</span>
                      <span>⚠️ {p._count?.issues || 0} issues</span>
                      <span>👥 {p._count?.members || 0} thành viên</span>
                    </div>
                    <div style={{ marginTop: 8 }}>
                      <span style={{
                        padding: '3px 10px', borderRadius: 100, fontSize: 11, fontWeight: 600,
                        background: p.status === 'ACTIVE' ? 'rgba(16,185,129,0.15)' : 'rgba(245,158,11,0.15)',
                        color: p.status === 'ACTIVE' ? '#10b981' : '#f59e0b',
                      }}>
                        {p.status}
                      </span>
                    </div>
                  </div>
                )) : (
                  <div style={{ color: 'var(--text-muted)', padding: 20, textAlign: 'center' }}>Chưa có dự án</div>
                )}
              </div>
            </div>

            <div className="card">
              <div className="card-header"><h3><Shield size={16} style={{ marginRight: 8, verticalAlign: 'middle' }} />Cấu hình ISO 19650</h3></div>
              <div className="card-body">
                {[
                  { label: 'Quy tắc đặt tên', value: '{ProjectCode}-{Zone}-{Discipline}-{Level}-{DocType}-{Role}-{Number}', desc: 'ISO 19650-2 naming convention' },
                  { label: 'Revision format', value: 'P{Major}.{Minor}', desc: 'P01.01 → P01.02 → P02.01' },
                  { label: 'Workflow', value: 'WIP → PENDING → APPROVED → PUBLISHED', desc: '4 giai đoạn phê duyệt' },
                  { label: 'Bộ môn hỗ trợ', value: 'ARC, STR, MEP, ELE, PLB, FPR, LDS, CIV, GEN', desc: '9 disciplines theo CDE standard' },
                ].map(item => (
                  <div key={item.label} style={{ marginBottom: 20 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 }}>{item.label}</div>
                    <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', fontFamily: 'monospace', padding: '8px 12px', background: 'var(--bg-secondary)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-primary)' }}>
                      {item.value}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>{item.desc}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'project_members' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
              <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
                👥 {projectMembers.length} thành viên trong dự án hiện tại
              </div>
              <button className="btn btn-primary btn-sm" onClick={() => setShowAddProjectMember(true)}>
                <UserPlus size={14} /> Thêm thành viên
              </button>
            </div>
            
            {!activeProjectId ? (
              <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Vui lòng chọn một dự án ở tab "Dự án" để xem thành viên.</div>
            ) : projectMembers.length === 0 ? (
              <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Chưa có thành viên nào trong dự án này.</div>
            ) : (
              <div className="card">
                <table className="data-table">
                  <thead>
                    <tr><th>Thành viên</th><th>Email</th><th>Đơn vị</th><th>Vai trò trong dự án</th><th>Ngày thêm</th><th>Thao tác</th></tr>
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
                        <td style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{pm.user?.company?.name || <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>Chưa gán</span>}</td>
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
                          {new Date(pm.joinedAt).toLocaleDateString('vi-VN')}
                        </td>
                        <td>
                          <button className="btn btn-ghost btn-sm" style={{ color: '#ef4444' }} aria-label="Xóa" title="Xóa" onClick={async () => {
                            if (!confirm(`Bạn có chắc muốn xóa ${pm.user?.name} khỏi dự án?`)) return;
                            try {
                              await projectsApi.removeMember(activeProjectId, pm.userId);
                              setProjectMembers(prev => prev.filter(p => p.userId !== pm.userId));
                              setUserToast('✅ Xóa thành viên thành công');
                            } catch (e: any) { setUserToast('❌ ' + e.message); }
                            setTimeout(() => setUserToast(null), 3000);
                          }}>
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === 'companies' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
              <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
                🏢 {projectCompanies.length} đơn vị tham gia dự án hiện tại
              </div>
              <button className="btn btn-primary btn-sm" onClick={() => setShowAddCompany(true)}>
                <Plus size={14} /> Thêm đối tác
              </button>
            </div>
            
            {!activeProjectId ? (
              <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Vui lòng chọn một dự án ở tab "Dự án" để xem các đơn vị tham gia.</div>
            ) : projectCompanies.length === 0 ? (
              <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Chưa có đơn vị đối tác nào tham gia dự án này.</div>
            ) : (
              <div className="card">
                <table className="data-table">
                  <thead>
                    <tr><th>Đơn vị / Công ty</th><th>Vai trò</th><th>Ngày tham gia</th><th>Thao tác</th></tr>
                  </thead>
                  <tbody>
                    {projectCompanies.map(pc => (
                      <tr key={pc.companyId}>
                        <td style={{ fontWeight: 600 }}>{pc.company?.name || 'Unknown'}</td>
                        <td>
                          <span style={{ padding: '3px 10px', borderRadius: 100, fontSize: 11, fontWeight: 600, background: 'var(--bg-secondary)', color: 'var(--text-secondary)', border: '1px solid var(--border-primary)' }}>
                            {pc.role}
                          </span>
                        </td>
                        <td style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                          {new Date(pc.joinedAt).toLocaleDateString('vi-VN')}
                        </td>
                        <td>
                          <button className="btn btn-ghost btn-sm" style={{ color: '#ef4444' }} aria-label="Xóa" title="Xóa" onClick={async () => {
                            if (!confirm('Bạn có chắc muốn xóa đối tác này khỏi dự án?')) return;
                            try {
                              await projectsApi.removeCompany(activeProjectId, pc.companyId);
                              setProjectCompanies(prev => prev.filter(p => p.companyId !== pc.companyId));
                            } catch (e: any) { setUserToast('❌ ' + e.message); }
                          }}>
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === 'users' && (
          <div>
            {!isAdmin ? (
              <div style={{ padding: 60, textAlign: 'center' }}>
                <Shield size={48} style={{ color: 'var(--text-muted)', opacity: 0.3, marginBottom: 16 }} />
                <div style={{ fontSize: 18, fontWeight: 700, color: '#ef4444', marginBottom: 8 }}>Truy cập bị từ chối</div>
                <div style={{ color: 'var(--text-secondary)' }}>Bạn không có quyền xem thông tin tài khoản hệ thống. Chỉ Admin mới có thể truy cập khu vực này.</div>
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
                  <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
                    👥 {users.length} thành viên trong hệ thống
                  </div>
                  <button className="btn btn-primary btn-sm" onClick={() => setShowCreateUser(true)}><UserPlus size={14} /> Tạo tài khoản</button>
                </div>
                <div className="card">
                  <table className="data-table">
                    <thead>
                      <tr><th>Thành viên</th><th>Email</th><th>Đơn vị</th><th>Vai trò</th><th>Trạng thái</th><th>Ngày tham gia</th><th>Thao tác</th></tr>
                    </thead>
                    <tbody>
                      {users.map(u => (
                        <tr key={u.id}>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              <div style={{
                                width: 32, height: 32, borderRadius: '50%',
                                background: `linear-gradient(135deg, ${ROLE_MAP[u.role]?.color || '#666'}, ${ROLE_MAP[u.role]?.color || '#666'}88)`,
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                fontSize: 13, fontWeight: 700, color: 'white',
                              }}>
                                {u.name.charAt(0)}
                              </div>
                              <div>
                                <div style={{ fontWeight: 600 }}>{u.name}</div>
                                {u.companyName && <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>🏢 {u.companyName}</div>}
                              </div>
                            </div>
                          </td>
                          <td style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{u.email}</td>
                          <td style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{u.companyName || <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>Chưa gán</span>}</td>
                          <td>
                            <span style={{
                              padding: '3px 10px', borderRadius: 100, fontSize: 11, fontWeight: 600,
                              background: `${ROLE_MAP[u.role]?.color || '#666'}20`,
                              color: ROLE_MAP[u.role]?.color || '#666',
                            }}>
                              {ROLE_MAP[u.role]?.label || u.role}
                            </span>
                          </td>
                          <td>
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12,
                              color: u.isActive ? '#10b981' : '#ef4444',
                            }}>
                              <span style={{ width: 6, height: 6, borderRadius: '50%', background: u.isActive ? '#10b981' : '#ef4444' }} />
                              {u.isActive ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                            {new Date(u.createdAt).toLocaleDateString('vi-VN')}
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: 4 }}>
                              <button className="btn btn-ghost btn-sm" aria-label="Cập nhật" title="Cập nhật" style={{ color: 'var(--text-secondary)' }} onClick={() => setEditUser(u)}>
                                <Edit2 size={14} />
                              </button>
                              <button className="btn btn-ghost btn-sm" aria-label="Vô hiệu hóa" title="Vô hiệu hóa" style={{ color: '#ef4444' }} onClick={async () => {
                                if (!confirm(`Vô hiệu hóa tài khoản ${u.name}?`)) return
                                try {
                                  await usersApi.delete(u.id)
                                  setUsers(prev => prev.map(x => x.id === u.id ? { ...x, isActive: false } : x))
                                  setUserToast('✅ Đã vô hiệu hóa tài khoản')
                                } catch { setUserToast('❌ Không thể thực hiện') }
                                setTimeout(() => setUserToast(null), 3000)
                              }}><Trash2 size={14} /></button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === 'system' && (
          <div>
            {!isAdmin ? (
              <div style={{ padding: 60, textAlign: 'center' }}>
                <Server size={48} style={{ color: 'var(--text-muted)', opacity: 0.3, marginBottom: 16 }} />
                <div style={{ fontSize: 18, fontWeight: 700, color: '#ef4444', marginBottom: 8 }}>Truy cập bị từ chối</div>
                <div style={{ color: 'var(--text-secondary)' }}>Bạn không có quyền xem trạng thái hệ thống. Chỉ Admin mới có thể truy cập khu vực này.</div>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
            <div className="card">
              <div className="card-header"><h3><Server size={16} style={{ marginRight: 8, verticalAlign: 'middle' }} />Trạng thái hệ thống</h3></div>
              <div className="card-body">
                {[
                  { label: 'PostgreSQL Database', status: sysInfo.dbStatus === 'connected', detail: 'Docker: cde-postgres:5432' },
                  { label: 'Redis Cache', status: true, detail: 'Docker: cde-redis:6379' },
                  { label: 'API Server', status: true, detail: sysInfo.serverUrl },
                  { label: 'WebAssembly (web-ifc)', status: sysInfo.wasmStatus === 'ready', detail: 'web-ifc v0.0.77' },
                  { label: 'Fragment Worker', status: true, detail: '@thatopen/fragments v3.4.5' },
                ].map(item => (
                  <div key={item.label} style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '12px 0', borderBottom: '1px solid var(--border-secondary)',
                  }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>{item.label}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{item.detail}</div>
                    </div>
                    <span style={{
                      display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600,
                      padding: '4px 12px', borderRadius: 100,
                      background: item.status ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)',
                      color: item.status ? '#10b981' : '#ef4444',
                    }}>
                      {item.status ? <Check size={12} /> : '✕'}
                      {item.status ? 'Online' : 'Offline'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <div className="card-header"><h3><Database size={16} style={{ marginRight: 8, verticalAlign: 'middle' }} />Tech Stack</h3></div>
              <div className="card-body">
                {[
                  { category: 'Frontend', items: ['React 19', 'Vite 7.3', 'TypeScript', 'Three.js', 'Lucide Icons'] },
                  { category: 'BIM Engine', items: ['@thatopen/components v3.4.6', '@thatopen/fragments v3.4.5', 'web-ifc v0.0.77'] },
                  { category: 'Backend', items: ['Node.js + Express', 'Prisma ORM', 'PostgreSQL 16', 'Redis 7'] },
                  { category: 'Standards', items: ['ISO 19650-2', 'BCF 2.1', 'IFC 4.0 (ADD2)', 'OpenBIM'] },
                ].map(group => (
                  <div key={group.category} style={{ marginBottom: 20 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                      {group.category}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {group.items.map(item => (
                        <span key={item} style={{
                          padding: '4px 10px', borderRadius: 4, fontSize: 12, fontWeight: 500,
                          background: 'var(--bg-secondary)', border: '1px solid var(--border-primary)',
                          color: 'var(--text-secondary)',
                        }}>
                          {item}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}

                <div style={{
                  marginTop: 20, padding: 16, borderRadius: 'var(--radius-md)',
                  background: 'linear-gradient(135deg, rgba(59,130,246,0.08), rgba(139,92,246,0.08))',
                  border: '1px solid rgba(59,130,246,0.2)',
                }}>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 4 }}>Phiên bản CDE</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--color-primary)' }}>v{sysInfo.version}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                    © 2026 CDE-OpenBIM · ISO 19650 Compliant
                  </div>
                </div>
                </div>
              </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'audit' && (
          <div>
            {!isAdmin ? (
              <div style={{ padding: 60, textAlign: 'center' }}>
                <ScrollText size={48} style={{ color: 'var(--text-muted)', opacity: 0.3, marginBottom: 16 }} />
                <div style={{ fontSize: 18, fontWeight: 700, color: '#ef4444', marginBottom: 8 }}>Truy cập bị từ chối</div>
                <div style={{ color: 'var(--text-secondary)' }}>Bạn không có quyền xem nhật ký hệ thống. Chỉ Admin mới có thể truy cập khu vực này.</div>
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
                  <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
                    📜 Nhật ký hệ thống — ISO 19650 Traceability
                  </div>
                  <button className="btn btn-secondary btn-sm" onClick={async () => {
                    setAuditLoading(true)
                    try { const data = await auditApi.list(); setAuditLogs(data.logs) } catch { setAuditLogs([]) }
                    setAuditLoading(false)
                  }}>Tải nhật ký</button>
                </div>
                <div className="card">
                  {auditLoading ? (
                    <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Đang tải...</div>
                  ) : auditLogs.length === 0 ? (
                    <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
                      <ScrollText size={32} style={{ opacity: 0.3, marginBottom: 8 }} />
                      <div>Bấm "Tải nhật ký" để xem lịch sử thao tác</div>
                      <div style={{ fontSize: 11, marginTop: 4 }}>(Yêu cầu quyền ADMIN)</div>
                    </div>
                  ) : (
                    <table className="data-table">
                      <thead><tr><th>Thời gian</th><th>Người dùng</th><th>Hành động</th><th>Đối tượng</th><th>Chi tiết</th></tr></thead>
                      <tbody>
                        {auditLogs.map((log: any) => {
                          const actionColor: Record<string, string> = { CREATE: '#10b981', APPROVE: '#3b82f6', REJECT: '#ef4444', DELETE: '#ef4444', UPDATE: '#f59e0b', LOGIN: '#8b5cf6', IMPORT_BCF: '#06b6d4' }
                          return (
                            <tr key={log.id}>
                              <td style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{new Date(log.createdAt).toLocaleString('vi-VN')}</td>
                              <td style={{ fontSize: 13, fontWeight: 600 }}>{log.user?.name || '—'}</td>
                              <td><span style={{ padding: '2px 8px', borderRadius: 4, fontSize: 11, fontWeight: 700, background: `${actionColor[log.action] || '#666'}20`, color: actionColor[log.action] || '#666' }}>{log.action}</span></td>
                              <td style={{ fontSize: 13 }}>{log.entity} <span style={{ color: 'var(--text-muted)' }}>#{log.entityId?.slice(0, 8)}</span></td>
                              <td style={{ fontSize: 12, color: 'var(--text-secondary)', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{log.details ? JSON.stringify(log.details) : '—'}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {showAddCompany && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="card animate-fadeIn" style={{ width: 400, padding: 0 }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>🏢 Thêm Đối tác vào Dự án</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowAddCompany(false)} aria-label="Đóng" title="Đóng"><X size={16} /></button>
            </div>
            <form onSubmit={async (e) => {
              e.preventDefault();
              if (!activeProjectId) return;
              const fd = new FormData(e.currentTarget);
              try {
                const newPc = await projectsApi.addCompany(activeProjectId, fd.get('companyId') as string, fd.get('role') as string);
                setProjectCompanies(prev => [...prev, newPc]);
                setShowAddCompany(false);
                setUserToast('✅ Thêm đối tác thành công');
              } catch (err: any) {
                setUserToast('❌ ' + err.message);
              }
              setTimeout(() => setUserToast(null), 3000);
            }} style={{ padding: 20 }}>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Chọn Công ty *</label>
                <select name="companyId" required className="form-select">
                  <option value="">-- Chọn Công ty --</option>
                  {allCompanies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Vai trò trong Dự án *</label>
                <select name="role" required className="form-select">
                  <option value="CONSULTANT">Tư vấn thiết kế (CONSULTANT)</option>
                  <option value="CONTRACTOR">Nhà thầu chính (CONTRACTOR)</option>
                  <option value="SUBCONTRACTOR">Nhà thầu phụ (SUBCONTRACTOR)</option>
                  <option value="OWNER">Chủ đầu tư (OWNER)</option>
                </select>
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 24 }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowAddCompany(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary btn-sm"><Plus size={14} /> Thêm vào</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Project Member */}
      {showAddProjectMember && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="card animate-fadeIn" style={{ width: 400, padding: 0 }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>👥 Thêm Thành viên vào Dự án</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => { setShowAddProjectMember(false); setIsNewUser(false); }} aria-label="Đóng" title="Đóng"><X size={16} /></button>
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

      {showCreateUser && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="card animate-fadeIn" style={{ width: 400, padding: 0 }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>👤 Tạo tài khoản mới</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowCreateUser(false)} aria-label="Đóng" title="Đóng"><X size={16} /></button>
            </div>
            <form onSubmit={handleCreateUser} style={{ padding: 20 }}>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Email *</label>
                <input type="email" name="email" required placeholder="example@abc-design.vn" className="form-input" />
              </div>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Họ và Tên *</label>
                <input name="name" required placeholder="Nguyễn Văn A" className="form-input" />
              </div>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Vai trò</label>
                <select name="role" className="form-input">
                  <option value="VIEWER">Xem (Viewer)</option>
                  <option value="ENGINEER">Kỹ sư (Engineer)</option>
                  <option value="BIM_MANAGER">BIM Manager</option>
                  <option value="ADMIN">Quản trị viên (Admin)</option>
                </select>
              </div>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Đơn vị / Đối tác *</label>
                <select name="companyId" className="form-input" required>
                  <option value="">-- Chọn đơn vị --</option>
                  {allCompanies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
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

      {/* Modal: Edit User */}
      {editUser && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="card animate-fadeIn" style={{ width: 400, padding: 0 }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>✏️ Cập nhật Thành viên</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setEditUser(null)} aria-label="Đóng" title="Đóng"><X size={16} /></button>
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
                <label className="form-label">Vai trò</label>
                <select name="role" defaultValue={editUser.role} className="form-input">
                  <option value="VIEWER">Xem (Viewer)</option>
                  <option value="ENGINEER">Kỹ sư (Engineer)</option>
                  <option value="BIM_MANAGER">BIM Manager</option>
                  <option value="ADMIN">Quản trị viên (Admin)</option>
                </select>
              </div>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Đơn vị / Đối tác *</label>
                <select name="companyId" defaultValue={(editUser as any).companyId || ''} className="form-input" required>
                  <option value="">-- Chọn đơn vị --</option>
                  {allCompanies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Trạng thái</label>
                <select name="isActive" defaultValue={editUser.isActive ? 'true' : 'false'} className="form-input">
                  <option value="true">Đang hoạt động (Active)</option>
                  <option value="false">Vô hiệu hóa (Inactive)</option>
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

      {/* User toast */}
      {userToast && (
        <div style={{
          position: 'fixed', bottom: 24, right: 24, padding: '12px 20px',
          background: userToast.includes('✅') ? 'rgba(16,185,129,0.95)' : 'rgba(239,68,68,0.95)',
          color: 'white', borderRadius: 'var(--radius-sm)', fontSize: 14,
          fontWeight: 500, zIndex: 200, boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
          animation: 'fadeIn 0.3s ease',
        }}>{userToast}</div>
      )}
    </>
  )
}
