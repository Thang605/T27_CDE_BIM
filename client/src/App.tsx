import { useState } from 'react'
import { BrowserRouter, Routes, Route, NavLink, Navigate } from 'react-router-dom'
import { LayoutDashboard, FileText, Box, AlertTriangle, Settings, LogOut } from 'lucide-react'
import DashboardPage from './pages/DashboardPage'
import DocumentsPage from './pages/DocumentsPage'
import ViewerPage from './pages/ViewerPage'
import IssuesPage from './pages/IssuesPage'
import SettingsPage from './pages/SettingsPage'
import LoginPage from './pages/LoginPage'

function Sidebar({ onLogout }: { onLogout: () => void }) {
  const user = JSON.parse(localStorage.getItem('user') || '{"name":"Demo User","role":"BIM_MANAGER"}')

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <div className="sidebar-logo">C</div>
        <div className="sidebar-brand">CDE<span>OpenBIM</span></div>
      </div>
      <nav className="sidebar-nav">
        <div className="nav-section-label">Tổng quan</div>
        <NavLink to="/dashboard" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <LayoutDashboard /> Dashboard
        </NavLink>
        <div className="nav-section-label">Quản lý</div>
        <NavLink to="/documents" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <FileText /> Tài liệu
        </NavLink>
        <NavLink to="/viewer" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <Box /> BIM 3D Viewer
        </NavLink>
        <NavLink to="/issues" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <AlertTriangle /> Va chạm & Issues
        </NavLink>
        <div className="nav-section-label">Hệ thống</div>
        <NavLink to="/settings" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <Settings /> Cài đặt
        </NavLink>
      </nav>

      {/* User info at bottom */}
      <div style={{ padding: '16px 12px', borderTop: '1px solid var(--border-primary)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px' }}>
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

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    // DEV MODE: Auto-login with bim@abc-design.vn
    if (import.meta.env.DEV && !localStorage.getItem('accessToken')) {
      localStorage.setItem('accessToken', 'dev-auto-token')
      localStorage.setItem('user', JSON.stringify({
        name: 'BIM Manager',
        role: 'BIM_MANAGER',
        email: 'bim@abc-design.vn',
      }))
      return true
    }
    return !!localStorage.getItem('accessToken')
  })

  const handleLogin = () => setIsAuthenticated(true)
  const handleLogout = () => {
    localStorage.removeItem('accessToken')
    localStorage.removeItem('refreshToken')
    localStorage.removeItem('user')
    setIsAuthenticated(false)
  }

  if (!isAuthenticated) {
    return <LoginPage onLogin={handleLogin} />
  }

  return (
    <BrowserRouter>
      <div className="app-layout">
        <Sidebar onLogout={handleLogout} />
        <main className="main-content">
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/documents" element={<DocumentsPage />} />
            <Route path="/viewer" element={<ViewerPage />} />
            <Route path="/issues" element={<IssuesPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  )
}
