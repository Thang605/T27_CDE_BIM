import { useState, lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, NavLink, Navigate, useLocation, Outlet, Link } from 'react-router-dom'
import { LayoutDashboard, FileText, Box, AlertTriangle, Settings, LogOut, FolderOpen, Bot, Building, Building2, FileQuestion, MapPin, Sun, Moon, ArrowLeftRight, Users, Shield } from 'lucide-react'
import ErrorBoundary from './components/ErrorBoundary'
import NotificationBell from './components/NotificationBell'
import AiAssistantPanel from './components/AiAssistantPanel'

// LoginPage is on the critical path (shown before auth), keep eager.
import LoginPage from './pages/LoginPage'

// Lazy-load route pages. ViewerPage in particular pulls Three.js + @thatopen/components
// (~MB-scale), so deferring it shrinks the initial bundle significantly.
const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const DocumentsPage = lazy(() => import('./pages/DocumentsPage'))
const ViewerPage = lazy(() => import('./pages/ViewerPage'))
const IssuesPage = lazy(() => import('./pages/IssuesPage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const ProjectsPage = lazy(() => import('./pages/ProjectsPage'))
const CompaniesPage = lazy(() => import('./pages/CompaniesPage'))
const RfiPage = lazy(() => import('./pages/RfiPage'))
const PortalPage = lazy(() => import('./pages/PortalPage'))
const MapPage = lazy(() => import('./pages/MapPage'))
const ProjectMembersPage = lazy(() => import('./pages/ProjectMembersPage'))
const ApprovalMatrixPage = lazy(() => import('./pages/ApprovalMatrixPage'))

function PageFallback() {
  return (
    <div style={{ padding: 24, color: 'var(--text-muted)', fontSize: 14 }}>
      Đang tải…
    </div>
  )
}

export function useTheme() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || 'light')
  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    localStorage.setItem('cde-theme', next)
    setTheme(next)
  }
  return { theme, toggle }
}

function Sidebar({ onLogout }: { onLogout: () => void }) {
  const user = JSON.parse(localStorage.getItem('user') || '{"name":"Demo User","role":"BIM_MANAGER"}')
  const activeProjectId = localStorage.getItem('activeProjectId')
  const activeProjectName = localStorage.getItem('activeProjectName') || 'Chưa chọn dự án'
  const { theme, toggle } = useTheme()
  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 12, textDecoration: 'none', color: 'inherit', width: '100%' }}>
          <img className="brand-logo" src="/t27-logo.png" alt="T27" />
          <div>
            <div className="sidebar-brand">T27<span> CDE</span></div>
            <div style={{ fontSize: 9.5, color: 'var(--sb-muted)', fontWeight: 600, letterSpacing: '0.4px', marginTop: -2 }}>
              Công ty Cổ phần Tư vấn T27
            </div>
          </div>
        </Link>
      </div>
      <nav className="sidebar-nav">
        {activeProjectId && (
          <>
            <div className="nav-section-label label-project">Dự án hiện tại</div>
            <NavLink to="/dashboard" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <LayoutDashboard /> Dashboard
            </NavLink>
            <NavLink to="/documents" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <FileText /> Tài liệu
            </NavLink>
            <NavLink to="/viewer" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <Box /> BIM 3D Viewer
            </NavLink>
            <NavLink to="/issues" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <AlertTriangle /> Va chạm & Issues
            </NavLink>
            <NavLink to="/rfi" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <FileQuestion /> Phiếu yêu cầu (RFI)
            </NavLink>
            <NavLink to="/project-members" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <Users /> Thành viên & Đơn vị
            </NavLink>
            {['ADMIN', 'BIM_MANAGER'].includes(user.role) && (
              <NavLink to="/approval-matrix" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <Shield /> Ma trận phê duyệt
              </NavLink>
            )}
          </>
        )}
        <div className="nav-section-label label-system">Chung</div>
        <NavLink to="/projects" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <FolderOpen /> Quản lý Dự án
        </NavLink>
        <NavLink to="/map" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <MapPin /> Bản đồ Dự án
        </NavLink>

        {user && user.role === 'ADMIN' && (
          <>
            <div className="nav-section-label label-system">Hệ thống</div>
            <NavLink to="/companies" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <Building /> Quản lý Đơn vị & Thành viên
            </NavLink>
            <NavLink to="/settings" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <Settings /> Cài đặt
            </NavLink>
          </>
        )}
      </nav>

      <div className="sidebar-footer">
        {activeProjectId && (
          <div className="sb-project-card">
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 10, color: 'var(--sb-muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: 2 }}>
                Dự án hiện tại
              </div>
              <div title={activeProjectName} style={{ fontSize: 12.5, color: 'var(--sb-text)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {activeProjectName}
              </div>
            </div>
            <NavLink to="/portal" className="sb-icon-btn" title="Đổi dự án" style={{ flexShrink: 0 }}>
              <ArrowLeftRight size={14} />
            </NavLink>
          </div>
        )}

        <div className="sb-user">
          <div style={{
            width: 32, height: 32, borderRadius: '50%',
            background: 'var(--gradient-brand)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 13, fontWeight: 700, color: 'white', flexShrink: 0,
          }}>
            {user.name?.charAt(0) || 'U'}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 12.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user.name}</div>
            <div style={{ fontSize: 10.5, color: 'var(--sb-muted)' }}>{user.role}</div>
          </div>
          <button className="sb-icon-btn" onClick={toggle} title={theme === 'dark' ? 'Chuyển nền sáng' : 'Chuyển nền tối'}>
            {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
          </button>
          <button className="sb-icon-btn" onClick={onLogout} title="Đăng xuất">
            <LogOut size={14} />
          </button>
        </div>
      </div>
    </aside>
  )
}

function MainLayout({ onLogout }: { onLogout: () => void }) {
  const [showAi, setShowAi] = useState(false)
  const location = useLocation()

  // Protected route logic: If accessing project-specific route without activeProjectId, redirect to portal
  const activeProjectId = localStorage.getItem('activeProjectId')
  const projectRoutes = ['/dashboard', '/documents', '/viewer', '/issues', '/rfi']
  const isProjectRoute = projectRoutes.some(r => location.pathname.startsWith(r))

  if (!activeProjectId && isProjectRoute) {
    return <Navigate to="/portal" replace />
  }

  return (
    <div className="app-layout">
      <Sidebar onLogout={onLogout} />
      <main className="main-content">
        <div style={{ position: 'fixed', top: 12, right: 24, zIndex: 60 }}>
          <div className="floating-actions">
            <button className="btn btn-ghost btn-sm" onClick={() => setShowAi(!showAi)} title="AI BIM Assistant"
              style={{ borderRadius: 100, background: showAi ? 'var(--color-primary-light)' : undefined, color: showAi ? 'var(--color-primary)' : undefined }}>
              <Bot size={18} />
            </button>
            <NotificationBell />
          </div>
        </div>
        {/* Keep-alive 3D Viewer container */}
        <div style={{ display: location.pathname.startsWith('/viewer') ? 'block' : 'none', height: '100%' }}>
          <Suspense fallback={<PageFallback />}>
            <ViewerPage />
          </Suspense>
        </div>
        <Outlet />
      </main>
      <AiAssistantPanel open={showAi} onClose={() => setShowAi(false)} />
    </div>
  )
}

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    return !!localStorage.getItem('accessToken')
  })

  const handleLogin = () => {
    window.history.replaceState(null, '', '/projects')
    setIsAuthenticated(true)
  }
  const handleLogout = () => {
    localStorage.removeItem('accessToken')
    localStorage.removeItem('refreshToken')
    localStorage.removeItem('user')
    localStorage.removeItem('activeProjectId')
    setIsAuthenticated(false)
  }

  if (!isAuthenticated) {
    return <LoginPage onLogin={handleLogin} />
  }

  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/portal" element={<PortalPage onLogout={handleLogout} />} />

            <Route element={<MainLayout onLogout={handleLogout} />}>
              <Route path="/" element={<Navigate to="/portal" replace />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/projects" element={<ProjectsPage />} />
              <Route path="/companies" element={<CompaniesPage />} />
              <Route path="/documents" element={<DocumentsPage />} />
              <Route path="/viewer" element={<div style={{ height: '100%' }} />} />
              <Route path="/issues" element={<IssuesPage />} />
              <Route path="/rfi" element={<RfiPage />} />
              <Route path="/map" element={<MapPage />} />
              <Route path="/project-members" element={<ProjectMembersPage />} />
              <Route path="/approval-matrix" element={<ApprovalMatrixPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ErrorBoundary>
  )
}
