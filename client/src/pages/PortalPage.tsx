import { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { FolderOpen, Settings, LogOut, ArrowRight, Building, Activity, FileText, Plus } from 'lucide-react'
import { projectsApi } from '../services/api'
import Footer from '../components/Footer'

const STATUS_MAP: Record<string, { label: string; color: string }> = {
  ACTIVE: { label: 'Đang hoạt động', color: '#059669' },
  ARCHIVED: { label: 'Lưu trữ', color: '#6b7280' },
  COMPLETED: { label: 'Hoàn thành', color: '#2563eb' },
}

export default function PortalPage({ onLogout }: { onLogout: () => void }) {
  const [projects, setProjects] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()

  const user = JSON.parse(localStorage.getItem('user') || '{"name":"Demo User","role":"BIM_MANAGER"}')
  const isManager = ['ADMIN', 'BIM_MANAGER'].includes(user.role)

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

  const cardColors = ['#2563eb', '#059669', '#d97706', '#7c3aed', '#0891b2', '#dc2626']

  return (
    <div style={{ minHeight: '100vh', height: '100vh', overflowY: 'auto', background: 'var(--bg-primary)', display: 'flex', flexDirection: 'column' }}>
      {/* Portal Header */}
      <header style={{
        height: 64, borderBottom: '1px solid var(--border-primary)', display: 'flex', alignItems: 'center',
        justifyContent: 'space-between', padding: '0 32px', flexShrink: 0,
        background: 'color-mix(in srgb, var(--bg-secondary) 80%, transparent)', backdropFilter: 'blur(12px)',
        position: 'sticky', top: 0, zIndex: 10,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 12, textDecoration: 'none', color: 'inherit' }}>
            <img src="/t27-logo.png" alt="T27" style={{ height: 38, width: 'auto' }} />
            <div>
              <div style={{ fontSize: 17, fontWeight: 700, letterSpacing: '-0.3px', lineHeight: 1.2 }}>T27<span style={{ color: 'var(--color-accent)' }}> CDE</span></div>
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)', fontWeight: 600 }}>Công ty Cổ phần Tư vấn T27</div>
            </div>
          </Link>
          <div style={{ width: 1, height: 24, background: 'var(--border-primary)', margin: '0 12px' }} />
          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-secondary)' }}>Project Portal</div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 13.5, fontWeight: 600 }}>{user.name}</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{user.role}</div>
            </div>
            <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'var(--gradient-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 700, color: 'white' }}>
              {user.name?.charAt(0) || 'U'}
            </div>
          </div>
          <button className="btn btn-ghost" onClick={onLogout} title="Đăng xuất">
            <LogOut size={18} />
          </button>
        </div>
      </header>

      {/* Portal Content */}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '40px 32px 64px', maxWidth: 1400, margin: '0 auto', width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 36, gap: 16, flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ fontSize: 30, fontWeight: 800, marginBottom: 8, letterSpacing: '-0.8px' }}>
              Xin chào, {user.name.split(' ').pop()} 👋
            </h1>
            <p style={{ fontSize: 15, color: 'var(--text-secondary)' }}>Hãy chọn một dự án để bắt đầu làm việc, hoặc truy cập quản trị hệ thống.</p>
          </div>
          <button className="btn btn-secondary"
            onClick={() => {
              if (!isManager) {
                alert('Tài khoản của bạn không có quyền truy cập Quản trị hệ thống. Vui lòng liên hệ Quản trị viên.');
                return;
              }
              handleSystemAccess();
            }}
            style={{
              opacity: isManager ? 1 : 0.6,
              cursor: isManager ? 'pointer' : 'not-allowed'
            }}
            title={!isManager ? "Chỉ dành cho Quản trị viên" : ""}
          >
            <Settings size={16} /> Truy cập Hệ thống
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h2 style={{ fontSize: 12.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-muted)', margin: 0, textTransform: 'uppercase', letterSpacing: 1 }}>
            <FolderOpen size={15} /> Dự án gần đây của bạn
          </h2>
          <button className="btn btn-primary btn-sm"
            onClick={() => {
              if (!isManager) {
                alert('Tài khoản của bạn không có quyền tạo dự án mới. Vui lòng liên hệ Quản trị viên.');
                return;
              }
              navigate('/projects', { state: { showCreate: true } });
            }}
            style={{
              opacity: isManager ? 1 : 0.6,
              cursor: isManager ? 'pointer' : 'not-allowed'
            }}
            title={!isManager ? "Chỉ dành cho Quản trị viên" : ""}
          >
            <Plus size={16} /> Tạo dự án mới
          </button>
        </div>

        {loading ? (
          <div style={{ padding: 60, textAlign: 'center', color: 'var(--text-muted)' }}>Đang tải danh sách dự án...</div>
        ) : projects.length === 0 ? (
          <div className="card" style={{ padding: 60, textAlign: 'center' }}>
            <FolderOpen size={48} style={{ color: 'var(--text-muted)', opacity: 0.35, marginBottom: 16, margin: '0 auto' }} />
            <div style={{ fontSize: 18, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>Bạn chưa tham gia dự án nào</div>
            <p style={{ color: 'var(--text-muted)', marginBottom: 24 }}>Vui lòng liên hệ Quản trị viên để được cấp quyền truy cập vào dự án.</p>
            <button className="btn btn-primary"
              onClick={() => {
                if (!isManager) {
                  alert('Tài khoản của bạn không có quyền tạo dự án. Vui lòng liên hệ Quản trị viên.');
                  return;
                }
                handleSystemAccess();
              }}
              style={{
                opacity: isManager ? 1 : 0.6,
                cursor: isManager ? 'pointer' : 'not-allowed'
              }}
              title={!isManager ? "Chỉ dành cho Quản trị viên" : ""}
            >
              Vào Hệ thống để Tạo dự án
            </button>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 20 }}>
            {projects.map((p, i) => {
              const color = cardColors[i % cardColors.length]
              return (
                <div key={p.id} className="card animate-fadeIn" style={{ overflow: 'hidden', cursor: 'pointer', transition: 'all 0.3s ease' }}
                  onClick={() => handleSelectProject(p.id, p.name)}
                  onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-4px)'}
                  onMouseLeave={(e) => e.currentTarget.style.transform = 'translateY(0)'}>
                  <div style={{ height: 5, background: `linear-gradient(90deg, ${color}, ${color}66)` }} />
                  <div style={{ padding: 26 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 10 }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 4, letterSpacing: '-0.3px' }}>{p.name}</div>
                        <div style={{ fontSize: 12.5, color: 'var(--text-accent)', fontFamily: 'var(--font-mono)' }}>{p.code}</div>
                      </div>
                      <span style={{ padding: '3px 11px', borderRadius: 100, fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap', background: `${STATUS_MAP[p.status]?.color || '#666'}1a`, color: STATUS_MAP[p.status]?.color || '#666', border: `1px solid ${STATUS_MAP[p.status]?.color || '#666'}33` }}>
                        {STATUS_MAP[p.status]?.label || p.status}
                      </span>
                    </div>

                    {p.description ? (
                      <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginBottom: 22, lineHeight: 1.6, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{p.description}</div>
                    ) : (
                      <div style={{ height: 44, marginBottom: 22 }} />
                    )}

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-primary)', paddingTop: 18 }}>
                      <div style={{ display: 'flex', gap: 18, fontSize: 13, color: 'var(--text-muted)' }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }} title="Thành viên"><Building size={15} /> {p._count?.members || 0}</span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }} title="Tài liệu"><FileText size={15} /> {p._count?.documents || 0}</span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }} title="Va chạm"><Activity size={15} /> {p._count?.issues || 0}</span>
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
        <Footer />
      </main>
    </div>
  )
}
