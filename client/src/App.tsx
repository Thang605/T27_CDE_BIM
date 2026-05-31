import { useState, lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, NavLink, Navigate, useLocation, Outlet } from 'react-router-dom'
import { LayoutDashboard, FileText, Box, AlertTriangle, Settings, LogOut, FolderOpen, Bot, Building, FileQuestion, MapPin } from 'lucide-react'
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

function PageFallback() {
  return (
    <div style={{ padding: 24, color: 'var(--text-muted)', fontSize: 14 }}>
      Đang tải…
    </div>
  )
}

function Sidebar({ onLogout }: { onLogout: () => void }) {
  const user = JSON.parse(localStorage.getItem('user') || '{"name":"Demo User","role":"BIM_MANAGER"}')
  const activeProjectId = localStorage.getItem('activeProjectId')
  const activeProjectName = localStorage.getItem('activeProjectName') || 'Chưa chọn dự án'
  return (
    <aside className="sidebar">
      <div className="sidebar-header" style={{ flexDirection: 'column', alignItems: 'flex-start', padding: '16px 20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="sidebar-logo">C</div>
          <div className="sidebar-brand">CDE<span>OpenBIM</span></div>
        </div>
      </div>
      <nav className="sidebar-nav">
        {activeProjectId && (
          <>
            <div className="nav-section-label">Dự án hiện tại</div>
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
          </>
        )}
        <div className="nav-section-label">Hệ thống</div>
        <NavLink to="/projects" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <FolderOpen /> Quản lý Dự án
        </NavLink>
        <NavLink to="/map" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <MapPin /> Bản đồ Dự án
        </NavLink>
        <NavLink to="/companies" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <Building /> Quản lý Đơn vị
        </NavLink>
        <NavLink to="/settings" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <Settings /> Cài đặt
        </NavLink>
      </nav>

      {/* Project and User info at bottom */}
      <div style={{ padding: '16px 12px', borderTop: '1px solid var(--border-primary)', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {activeProjectId && (
          <div style={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: 8, 
            background: 'rgba(255, 255, 255, 0.03)', 
            padding: '8px 10px', 
            borderRadius: 'var(--radius-sm)', 
            border: '1px solid var(--border-primary)',
            backdropFilter: 'blur(4px)'
          }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 2 }}>Dự án hiện tại</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span title={activeProjectName} style={{ fontSize: 12, color: 'var(--text-primary)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {activeProjectName}
                </span>
                <span style={{ fontSize: 9, padding: '2px 4px', borderRadius: 3, background: 'rgba(59,130,246,0.1)', color: '#3b82f6', fontWeight: 600, flexShrink: 0 }}>
                  PG
                </span>
              </div>
            </div>
            <NavLink to="/portal" className="btn btn-secondary btn-sm" style={{ padding: '4px 8px', fontSize: 10, height: 'auto', borderRadius: 'var(--radius-sm)', flexShrink: 0 }}>
              Đổi
            </NavLink>
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 12px' }}>
          <div style={{
            width: 32, height: 32, borderRadius: '50%',
            background: 'linear-gradient(135deg, var(--color-primary), var(--color-accent))',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 13, fontWeight: 700, color: 'white',
          }}>
            {user.name?.charAt(0) || 'U'}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user.name}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{user.role}</div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onLogout} title="Đăng xuất">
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
  const activeProjectName = localStorage.getItem('activeProjectName') || 'Chưa chọn dự án'
  const projectRoutes = ['/dashboard', '/documents', '/viewer', '/issues', '/rfi']
  const isProjectRoute = projectRoutes.some(r => location.pathname.startsWith(r))
  
  if (!activeProjectId && isProjectRoute) {
    return <Navigate to="/portal" replace />
  }

  return (
    <div className="app-layout">
      <Sidebar onLogout={onLogout} />
      <main className="main-content">
        <div style={{ position: 'fixed', top: 16, right: 24, zIndex: 60, display: 'flex', gap: 16, alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-ghost btn-sm" onClick={() => setShowAi(!showAi)} title="AI BIM Assistant"
              style={{ background: showAi ? 'rgba(139,92,246,0.15)' : undefined, color: showAi ? '#8b5cf6' : undefined }}>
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

  const handleLogin = () => setIsAuthenticated(true)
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
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ErrorBoundary>
  )
}
