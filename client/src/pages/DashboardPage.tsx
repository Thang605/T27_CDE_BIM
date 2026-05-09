import { useState, useEffect } from 'react'
import { FileText, Box, AlertTriangle, Users, TrendingUp, Clock, Database } from 'lucide-react'

export default function DashboardPage() {
  const [stats, setStats] = useState({ totalDocuments: 2847, totalModels: 156, openIssues: 23, totalMembers: 48 })
  const [activity, setActivity] = useState([
    { user: 'Nguyễn Văn A', action: 'đã upload', target: 'PRJ01-ZN01-ARC-L01-MO-A-0015.ifc', time: '5 phút trước', status: 'wip' },
    { user: 'Trần Thị B', action: 'đã duyệt', target: 'PRJ01-ZN01-STR-L02-DR-S-0008.pdf', time: '12 phút trước', status: 'approved' },
    { user: 'Lê Văn C', action: 'tạo issue', target: 'Va chạm ống M&E tầng 3', time: '25 phút trước', status: 'pending' },
    { user: 'Phạm Thị D', action: 'đã sửa revision', target: 'PRJ01-ZN02-MEP-L03-MO-M-0042.ifc', time: '1 giờ trước', status: 'wip' },
    { user: 'Hoàng Văn E', action: 'export BCF', target: '12 issues phối hợp Kiến trúc-Kết cấu', time: '2 giờ trước', status: 'published' },
  ])
  const [isLive, setIsLive] = useState(false)

  useEffect(() => {
    const token = localStorage.getItem('accessToken')
    if (!token || token === 'demo-token') return

    fetch('/api/dashboard/stats', { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then(data => {
        if (data.stats) {
          setStats(data.stats)
          setIsLive(true)
        }
        if (data.recentActivity?.length > 0) {
          setActivity(data.recentActivity.map((a: any) => ({
            ...a,
            time: new Date(a.time).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
          })))
        }
      })
      .catch(() => {})
  }, [])

  const STAT_CARDS = [
    { label: 'Tổng tài liệu', value: stats.totalDocuments.toLocaleString(), icon: FileText, color: 'blue' },
    { label: 'Mô hình 3D', value: String(stats.totalModels), icon: Box, color: 'green' },
    { label: 'Issues mở', value: String(stats.openIssues), icon: AlertTriangle, color: 'amber' },
    { label: 'Thành viên', value: String(stats.totalMembers), icon: Users, color: 'red' },
  ]
  return (
    <>
      <header className="topbar">
        <h1 className="topbar-title">
          Dashboard
          <span style={{
            marginLeft: 12, fontSize: 11, padding: '3px 10px', borderRadius: 100,
            background: isLive ? 'rgba(16,185,129,0.15)' : 'rgba(245,158,11,0.15)',
            color: isLive ? '#10b981' : '#f59e0b', fontWeight: 600,
          }}>
            {isLive ? '● LIVE' : '◌ DEMO'}
          </span>
        </h1>
        <div className="topbar-actions">
          <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Dự án: Khu đô thị Sunrise - Phase 1</span>
          <span style={{ fontSize: 11, padding: '3px 8px', borderRadius: 4, background: 'rgba(59,130,246,0.1)', color: '#3b82f6', fontWeight: 600, marginLeft: 8 }}>
            <Database size={10} style={{ verticalAlign: 'middle', marginRight: 4 }} />PostgreSQL
          </span>
        </div>
      </header>
      <div className="page-content animate-fadeIn">
        {/* Stats */}
        <div className="stats-grid">
          {STAT_CARDS.map((stat) => (
            <div className="stat-card" key={stat.label} style={{ '--stat-color': `var(--color-${stat.color === 'amber' ? 'warning' : stat.color === 'red' ? 'danger' : stat.color === 'green' ? 'success' : 'primary'})` } as React.CSSProperties}>
              <div className={`stat-icon ${stat.color}`}>
                <stat.icon size={22} />
              </div>
              <div className="stat-info">
                <h4>{stat.value}</h4>
                <p>{stat.label}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Activity + Charts */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
          {/* Recent Activity */}
          <div className="card">
            <div className="card-header">
              <h3><Clock size={16} style={{ marginRight: 8, verticalAlign: 'middle' }} />Hoạt động gần đây</h3>
            </div>
            <div className="card-body" style={{ padding: 0 }}>
              {activity.map((item, i) => (
                <div key={i} style={{ padding: '14px 24px', borderBottom: '1px solid var(--border-primary)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div>
                    <span style={{ fontWeight: 600, fontSize: 14 }}>{item.user}</span>
                    <span style={{ color: 'var(--text-secondary)', margin: '0 6px', fontSize: 13 }}>{item.action}</span>
                    <span style={{ color: 'var(--text-accent)', fontSize: 13 }}>{item.target}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span className={`badge badge-${item.status}`}>{item.status.toUpperCase()}</span>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{item.time}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Quick Stats Card */}
          <div className="card">
            <div className="card-header">
              <h3><TrendingUp size={16} style={{ marginRight: 8, verticalAlign: 'middle' }} />Tiến độ dự án</h3>
            </div>
            <div className="card-body">
              {[
                { label: 'Kiến trúc (ARC)', progress: 78, color: '#3b82f6' },
                { label: 'Kết cấu (STR)', progress: 65, color: '#10b981' },
                { label: 'Cơ điện (MEP)', progress: 42, color: '#f59e0b' },
                { label: 'Cảnh quan (LDS)', progress: 25, color: '#8b5cf6' },
              ].map((item) => (
                <div key={item.label} style={{ marginBottom: 20 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>{item.label}</span>
                    <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{item.progress}%</span>
                  </div>
                  <div style={{ height: 8, background: 'var(--bg-tertiary)', borderRadius: 100, overflow: 'hidden' }}>
                    <div style={{
                      height: '100%',
                      width: `${item.progress}%`,
                      background: `linear-gradient(90deg, ${item.color}, ${item.color}cc)`,
                      borderRadius: 100,
                      transition: 'width 1s ease',
                    }} />
                  </div>
                </div>
              ))}

              <div style={{ marginTop: 28, padding: 16, background: 'var(--bg-glass)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)' }}>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 4 }}>Tổng file IFC đã convert</div>
                <div style={{ fontSize: 24, fontWeight: 800 }}>89 <span style={{ fontSize: 14, fontWeight: 400, color: 'var(--text-secondary)' }}>/ 156 files</span></div>
                <div style={{ fontSize: 12, color: 'var(--color-success)', marginTop: 4 }}>✓ Fragment conversion 57% hoàn thành</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
