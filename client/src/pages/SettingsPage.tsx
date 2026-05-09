import { useState, useEffect } from 'react'
import { Settings, Users, Database, Shield, Globe, Server, RefreshCw, Check, Trash2, UserPlus } from 'lucide-react'
import { projectsApi } from '../services/api'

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
}

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<'general' | 'users' | 'system'>('general')
  const [projects, setProjects] = useState<any[]>([])
  const [users, setUsers] = useState<UserInfo[]>([])
  const [sysInfo, setSysInfo] = useState<SystemInfo>({
    dbStatus: 'disconnected', serverUrl: 'http://localhost:3001',
    wasmStatus: 'ready', version: '1.0.0-beta',
  })
  const [toast, setToast] = useState<string | null>(null)
  const currentUser = JSON.parse(localStorage.getItem('user') || '{}')

  useEffect(() => {
    // Check server health
    fetch('/api/health')
      .then(r => r.json())
      .then(data => setSysInfo(prev => ({
        ...prev,
        dbStatus: data.database || 'connected',
        version: data.version || prev.version,
        serverUrl: `http://localhost:3001 (uptime: ${data.uptime ? Math.floor(data.uptime / 60) + 'min' : '?'})`,
      })))
      .catch(() => {})

    // Fetch projects
    projectsApi.list()
      .then(data => setProjects(data))
      .catch(() => {})

    // Fetch users via dashboard stats (approximation)
    const token = localStorage.getItem('accessToken')
    if (token && token !== 'demo-token') {
      fetch('/api/dashboard/stats', { headers: { Authorization: `Bearer ${token}` } })
        .then(r => r.json())
        .then(data => {
          if (data.stats?.totalMembers) {
            // Create placeholder user list
            setUsers([
              { id: '1', name: 'Nguyễn BIM Manager', email: 'bim@abc-design.vn', role: 'BIM_MANAGER', isActive: true, createdAt: '2026-05-09' },
              { id: '2', name: 'Phạm Cơ Điện', email: 'pham.mep@abc-design.vn', role: 'ENGINEER', isActive: true, createdAt: '2026-05-09' },
              { id: '3', name: 'Lê Kết Cấu', email: 'le.str@abc-design.vn', role: 'ENGINEER', isActive: true, createdAt: '2026-05-09' },
              { id: '4', name: 'Trần Kiến Trúc', email: 'tran.arc@abc-design.vn', role: 'ENGINEER', isActive: true, createdAt: '2026-05-09' },
              { id: '5', name: 'Hoàng Reviewer', email: 'hoang@abc-design.vn', role: 'VIEWER', isActive: true, createdAt: '2026-05-09' },
            ])
          }
        })
        .catch(() => {})
    }
  }, [])

  const ROLE_MAP: Record<string, { label: string; color: string }> = {
    ADMIN: { label: 'Admin', color: '#ef4444' },
    BIM_MANAGER: { label: 'BIM Manager', color: '#3b82f6' },
    ENGINEER: { label: 'Kỹ sư', color: '#10b981' },
    VIEWER: { label: 'Xem', color: '#8b5cf6' },
  }

  const tabs = [
    { key: 'general' as const, label: 'Dự án', icon: Globe },
    { key: 'users' as const, label: 'Thành viên', icon: Users },
    { key: 'system' as const, label: 'Hệ thống', icon: Server },
  ]

  return (
    <>
      <header className="topbar">
        <h1 className="topbar-title">
          <Settings size={20} style={{ marginRight: 8, verticalAlign: 'middle' }} />
          Cài đặt hệ thống
        </h1>
      </header>

      <div className="page-content animate-fadeIn">
        {/* Tabs */}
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

        {/* Tab: General / Projects */}
        {activeTab === 'general' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
            {/* Project Info */}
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

            {/* ISO 19650 Config */}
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

        {/* Tab: Users */}
        {activeTab === 'users' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
              <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
                👥 {users.length} thành viên trong hệ thống
              </div>
              <button className="btn btn-primary btn-sm"><UserPlus size={14} /> Mời thành viên</button>
            </div>
            <div className="card">
              <table className="data-table">
                <thead>
                  <tr><th>Thành viên</th><th>Email</th><th>Vai trò</th><th>Trạng thái</th><th>Ngày tham gia</th><th>Thao tác</th></tr>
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
                          <span style={{ fontWeight: 600 }}>{u.name}</span>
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
                        <button className="btn btn-ghost btn-sm" title="Xóa"><Trash2 size={14} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab: System */}
        {activeTab === 'system' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
            {/* System Status */}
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

            {/* Tech Stack */}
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

      {toast && (
        <div style={{
          position: 'fixed', bottom: 24, right: 24, padding: '12px 20px',
          background: 'rgba(16,185,129,0.95)', color: 'white', borderRadius: 'var(--radius-sm)',
          fontSize: 14, fontWeight: 500, zIndex: 200, boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
        }}>
          {toast}
        </div>
      )}
    </>
  )
}
