import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { FolderOpen, Settings, LogOut, ArrowRight, Building, Activity, FileText, Plus } from 'lucide-react'
import { projectsApi } from '../services/api'

const STATUS_MAP: Record<string, { label: string; color: string }> = {
  ACTIVE: { label: 'Đang hoạt động', color: '#10b981' },
  ARCHIVED: { label: 'Lưu trữ', color: '#6b7280' },
  COMPLETED: { label: 'Hoàn thành', color: '#3b82f6' },
}

export default function PortalPage({ onLogout }: { onLogout: () => void }) {
  const [projects, setProjects] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()

  const user = JSON.parse(localStorage.getItem('user') || '{"name":"Demo User","role":"BIM_MANAGER"}')

  useEffect(() => {
    // Clear active project when entering portal
    localStorage.removeItem('activeProjectId')
    
    const fetchProjects = async () => {
      setLoading(true)
      try {
        setProjects(await projectsApi.list())
      } catch (err) {
        console.error("Failed to load projects", err)
      }
      setLoading(false)
    }
    fetchProjects()
  }, [])

  const handleSelectProject = (id: string, name: string) => {
    localStorage.setItem('activeProjectId', id)
    localStorage.setItem('activeProjectName', name)
    navigate('/dashboard')
  }

  const handleSystemAccess = () => {
    navigate('/projects')
  }

  const cardColors = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4', '#ef4444']

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', display: 'flex', flexDirection: 'column' }}>
      {/* Portal Header */}
      <header style={{ height: 64, borderBottom: '1px solid var(--border-primary)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 32px', background: 'rgba(17, 24, 39, 0.8)', backdropFilter: 'blur(12px)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 36, height: 36, background: 'linear-gradient(135deg, var(--color-primary), var(--color-accent))', borderRadius: 'var(--radius-sm)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, color: 'white' }}>C</div>
          <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: '-0.3px' }}>CDE<span style={{ color: 'var(--color-primary)' }}>OpenBIM</span></div>
          <div style={{ width: 1, height: 24, background: 'var(--border-primary)', margin: '0 12px' }} />
          <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-secondary)' }}>Project Portal</div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 14, fontWeight: 600 }}>{user.name}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{user.role}</div>
            </div>
            <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'linear-gradient(135deg, var(--color-primary), var(--color-accent))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 700, color: 'white' }}>
              {user.name?.charAt(0) || 'U'}
            </div>
          </div>
          <button className="btn btn-ghost" onClick={onLogout} aria-label="Đăng xuất" title="Đăng xuất">
            <LogOut size={18} />
          </button>
        </div>
      </header>

      {/* Portal Content */}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '40px 32px', maxWidth: 1400, margin: '0 auto', width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 32 }}>
          <div>
            <h1 style={{ fontSize: 32, fontWeight: 800, marginBottom: 8, letterSpacing: '-0.5px' }}>Xin chào, {user.name.split(' ').pop()} 👋</h1>
            <p style={{ fontSize: 16, color: 'var(--text-secondary)' }}>Hãy chọn một dự án để bắt đầu làm việc, hoặc truy cập quản trị hệ thống.</p>
          </div>
          <button className="btn btn-secondary btn-lg" 
            onClick={() => {
              if (!['ADMIN', 'BIM_MANAGER'].includes(user.role)) {
                alert('Tài khoản của bạn không có quyền truy cập Quản trị hệ thống. Vui lòng liên hệ Quản trị viên.');
                return;
              }
              handleSystemAccess();
            }} 
            style={{ 
              display: 'flex', alignItems: 'center', gap: 10,
              opacity: ['ADMIN', 'BIM_MANAGER'].includes(user.role) ? 1 : 0.6,
              cursor: ['ADMIN', 'BIM_MANAGER'].includes(user.role) ? 'pointer' : 'not-allowed'
            }}
            title={!['ADMIN', 'BIM_MANAGER'].includes(user.role) ? "Chỉ dành cho Quản trị viên" : ""}
          >
            <Settings size={18} /> Truy cập Hệ thống
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h2 style={{ fontSize: 18, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-muted)', margin: 0 }}>
            <FolderOpen size={18} /> DỰ ÁN GẦN ĐÂY CỦA BẠN
          </h2>
          <button className="btn btn-primary btn-sm" 
            onClick={() => {
              if (!['ADMIN', 'BIM_MANAGER'].includes(user.role)) {
                alert('Tài khoản của bạn không có quyền tạo dự án mới. Vui lòng liên hệ Quản trị viên.');
                return;
              }
              navigate('/projects', { state: { showCreate: true } });
            }}
            style={{
              opacity: ['ADMIN', 'BIM_MANAGER'].includes(user.role) ? 1 : 0.6,
              cursor: ['ADMIN', 'BIM_MANAGER'].includes(user.role) ? 'pointer' : 'not-allowed'
            }}
            title={!['ADMIN', 'BIM_MANAGER'].includes(user.role) ? "Chỉ dành cho Quản trị viên" : ""}
          >
            <Plus size={16} /> Tạo dự án mới
          </button>
        </div>

        {loading ? (
          <div style={{ padding: 60, textAlign: 'center', color: 'var(--text-muted)' }}>Đang tải danh sách dự án...</div>
        ) : projects.length === 0 ? (
          <div className="card" style={{ padding: 60, textAlign: 'center', background: 'rgba(255,255,255,0.02)' }}>
            <FolderOpen size={48} style={{ color: 'var(--text-muted)', opacity: 0.3, marginBottom: 16, margin: '0 auto' }} />
            <div style={{ fontSize: 18, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>Bạn chưa tham gia dự án nào</div>
            <p style={{ color: 'var(--text-muted)', marginBottom: 24 }}>Vui lòng liên hệ Quản trị viên để được cấp quyền truy cập vào dự án.</p>
            <button className="btn btn-primary" 
              onClick={() => {
                if (!['ADMIN', 'BIM_MANAGER'].includes(user.role)) {
                  alert('Tài khoản của bạn không có quyền tạo dự án. Vui lòng liên hệ Quản trị viên.');
                  return;
                }
                handleSystemAccess();
              }}
              style={{
                opacity: ['ADMIN', 'BIM_MANAGER'].includes(user.role) ? 1 : 0.6,
                cursor: ['ADMIN', 'BIM_MANAGER'].includes(user.role) ? 'pointer' : 'not-allowed'
              }}
              title={!['ADMIN', 'BIM_MANAGER'].includes(user.role) ? "Chỉ dành cho Quản trị viên" : ""}
            >
              Vào Hệ thống để Tạo dự án
            </button>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: 24 }}>
            {projects.map((p, i) => {
              const color = cardColors[i % cardColors.length]
              return (
                <div key={p.id} className="card animate-fadeIn" style={{ overflow: 'hidden', cursor: 'pointer', transition: 'all 0.3s ease' }}
                  onClick={() => handleSelectProject(p.id, p.name)}
                  onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-4px)'}
                  onMouseLeave={(e) => e.currentTarget.style.transform = 'translateY(0)'}>
                  <div style={{ height: 6, background: `linear-gradient(90deg, ${color}, ${color}88)` }} />
                  <div style={{ padding: 28 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
                      <div>
                        <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>{p.name}</div>
                        <div style={{ fontSize: 13, color: 'var(--text-accent)', fontFamily: 'monospace' }}>{p.code}</div>
                      </div>
                      <span style={{ padding: '4px 12px', borderRadius: 100, fontSize: 11, fontWeight: 700, background: `${STATUS_MAP[p.status]?.color || '#666'}20`, color: STATUS_MAP[p.status]?.color || '#666' }}>
                        {STATUS_MAP[p.status]?.label || p.status}
                      </span>
                    </div>
                    
                    {p.description ? (
                      <div style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 24, lineHeight: 1.6, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{p.description}</div>
                    ) : (
                      <div style={{ height: 48, marginBottom: 24 }} />
                    )}

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-primary)', paddingTop: 20 }}>
                      <div style={{ display: 'flex', gap: 20, fontSize: 13, color: 'var(--text-muted)' }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }} title="Thành viên"><Building size={16} /> {p._count?.members || 0}</span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }} title="Tài liệu"><FileText size={16} /> {p._count?.documents || 0}</span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }} title="Va chạm"><Activity size={16} /> {p._count?.issues || 0}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: color, fontSize: 13, fontWeight: 600 }}>
                        Vào dự án <ArrowRight size={14} />
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </main>
    </div>
  )
}
