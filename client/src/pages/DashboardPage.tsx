import { useState, useEffect, useMemo } from 'react'
import { FileText, Box, AlertTriangle, Users, Building, TrendingUp, Clock, Database, RefreshCw, ArrowUpRight } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

interface DashboardStats {
  totalDocuments: number
  totalModels: number
  openIssues: number
  totalMembers: number
  totalCompanies: number
}

interface ActivityItem {
  type: string
  user: string
  action: string
  target: string
  status: string
  time: string
}

const DISCIPLINE_INFO: Record<string, { name: string; color: string }> = {
  ARC: { name: 'Kiến trúc', color: '#3b82f6' },
  STR: { name: 'Kết cấu', color: '#10b981' },
  MEP: { name: 'Cơ điện', color: '#f59e0b' },
  ELE: { name: 'Điện', color: '#8b5cf6' },
  PLB: { name: 'Cấp thoát nước', color: '#06b6d4' },
  FPR: { name: 'Phòng cháy', color: '#ef4444' },
  CIV: { name: 'Hạ tầng', color: '#64748b' },
  GEN: { name: 'Tổng hợp', color: '#94a3b8' },
}

const STATUS_INFO: Record<string, { label: string; color: string; icon: string }> = {
  WIP: { label: 'Đang làm', color: '#f59e0b', icon: '🔨' },
  PENDING: { label: 'Chờ duyệt', color: '#f97316', icon: '⏳' },
  APPROVED: { label: 'Đã duyệt', color: '#10b981', icon: '✅' },
  PUBLISHED: { label: 'Xuất bản', color: '#8b5cf6', icon: '📤' },
  REJECTED: { label: 'Từ chối', color: '#ef4444', icon: '❌' },
}

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats>({ totalDocuments: 0, totalModels: 0, openIssues: 0, totalMembers: 0, totalCompanies: 0 })
  const [activity, setActivity] = useState<ActivityItem[]>([])
  const [disciplineProgress, setDisciplineProgress] = useState<{ discipline: string; count: number }[]>([])
  const [statusBreakdown, setStatusBreakdown] = useState<{ status: string; count: number }[]>([])
  const [projectName, setProjectName] = useState('Dự án chung')
  const [isLive, setIsLive] = useState(false)
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()

  useEffect(() => {
    const token = localStorage.getItem('accessToken')
    if (!token || token === 'demo-token') {
      // Demo mode fallback
      setStats({ totalDocuments: 2847, totalModels: 156, openIssues: 23, totalMembers: 48, totalCompanies: 12 })
      setActivity([
        { type: 'document', user: 'Nguyễn Văn A', action: 'đã upload', target: 'PRJ01-ZN01-ARC-L01-MO-A-0015.ifc', status: 'WIP', time: '5 phút trước' },
        { type: 'document', user: 'Trần Thị B', action: 'đã duyệt', target: 'PRJ01-ZN01-STR-L02-DR-S-0008.pdf', status: 'APPROVED', time: '12 phút trước' },
        { type: 'issue', user: 'Lê Văn C', action: 'tạo issue', target: 'Va chạm ống M&E tầng 3', status: 'OPEN', time: '25 phút trước' },
      ])
      setDisciplineProgress([{ discipline: 'ARC', count: 45 }, { discipline: 'STR', count: 32 }, { discipline: 'MEP', count: 18 }])
      setStatusBreakdown([{ status: 'WIP', count: 12 }, { status: 'PENDING', count: 5 }, { status: 'APPROVED', count: 8 }, { status: 'PUBLISHED', count: 3 }])
      setLoading(false)
      return
    }

    const activeProjectId = localStorage.getItem('activeProjectId') || ''
    const url = `/api/dashboard/stats${activeProjectId ? `?projectId=${activeProjectId}` : ''}`
    fetch(url, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then(data => {
        if (data.stats) {
          setStats(data.stats)
          setIsLive(true)
        }
        if (data.projectName) {
          setProjectName(data.projectName)
        }
        if (data.recentActivity?.length > 0) {
          setActivity(data.recentActivity.map((a: any) => ({
            ...a,
            time: formatRelativeTime(new Date(a.time)),
          })))
        }
        if (data.disciplineProgress) setDisciplineProgress(data.disciplineProgress)
        if (data.statusBreakdown) setStatusBreakdown(data.statusBreakdown)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  function formatRelativeTime(date: Date): string {
    const diff = Date.now() - date.getTime()
    const mins = Math.floor(diff / 60000)
    if (mins < 1) return 'vừa xong'
    if (mins < 60) return `${mins} phút trước`
    const hours = Math.floor(mins / 60)
    if (hours < 24) return `${hours} giờ trước`
    return `${Math.floor(hours / 24)} ngày trước`
  }

  // Memoize derived state computations to prevent unnecessary calculations on every re-render
  const totalDocs = useMemo(() => {
    return disciplineProgress.reduce((a, b) => a + b.count, 0) || 1
  }, [disciplineProgress])

  const totalByStatus = useMemo(() => {
    return statusBreakdown.reduce((a, b) => a + b.count, 0) || 1
  }, [statusBreakdown])

  const STAT_CARDS = useMemo(() => [
    { label: 'Tổng tài liệu', value: stats.totalDocuments.toLocaleString(), icon: FileText, color: 'blue', path: '/documents' },
    { label: 'Mô hình 3D', value: String(stats.totalModels), icon: Box, color: 'green', path: '/viewer' },
    { label: 'Issues mở', value: String(stats.openIssues), icon: AlertTriangle, color: 'amber', path: '/issues' },
    { label: 'Thành viên', value: String(stats.totalMembers), icon: Users, color: 'red', path: '/settings', state: { tab: 'project_members' } },
    { label: 'Đối tác', value: String(stats.totalCompanies), icon: Building, color: 'purple', path: '/settings', state: { tab: 'companies' } },
  ], [stats])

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
          {/* Global topbar handles project name now */}
        </div>
      </header>
      <div className="page-content animate-fadeIn">
        {/* Stats */}
        <div className="stats-grid">
          {STAT_CARDS.map((stat) => (
            <div className="stat-card" key={stat.label}
              style={{ '--stat-color': `var(--color-${stat.color === 'amber' ? 'warning' : stat.color === 'red' ? 'danger' : stat.color === 'green' ? 'success' : 'primary'})`, cursor: 'pointer' } as React.CSSProperties}
              onClick={() => navigate(stat.path, { state: (stat as any).state })}>
              <div className={`stat-icon ${stat.color}`}>
                <stat.icon size={22} />
              </div>
              <div className="stat-info">
                <h4>{loading ? '...' : stat.value}</h4>
                <p>{stat.label}</p>
              </div>
              <ArrowUpRight size={14} style={{ position: 'absolute', top: 12, right: 12, color: 'var(--text-muted)', opacity: 0.4 }} />
            </div>
          ))}
        </div>

        {/* Activity + Charts */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
          {/* Recent Activity */}
          <div className="card">
            <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3><Clock size={16} style={{ marginRight: 8, verticalAlign: 'middle' }} />Hoạt động gần đây</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => navigate('/documents')}><RefreshCw size={12} /></button>
            </div>
            <div className="card-body" style={{ padding: 0 }}>
              {activity.length === 0 ? (
                <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)' }}>Chưa có hoạt động</div>
              ) : activity.map((item, i) => (
                <div key={i} style={{ padding: '14px 24px', borderBottom: '1px solid var(--border-primary)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ fontWeight: 600, fontSize: 14 }}>{item.user}</span>
                    <span style={{ color: 'var(--text-secondary)', margin: '0 6px', fontSize: 13 }}>{item.action}</span>
                    <span style={{ color: 'var(--text-accent)', fontSize: 13, fontFamily: 'monospace' }}>{item.target}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
                    <span style={{
                      padding: '2px 8px', borderRadius: 4, fontSize: 10, fontWeight: 600,
                      background: `${STATUS_INFO[item.status]?.color || '#666'}20`,
                      color: STATUS_INFO[item.status]?.color || '#666',
                    }}>
                      {STATUS_INFO[item.status]?.label || item.status}
                    </span>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{item.time}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Progress */}
          <div className="card">
            <div className="card-header">
              <h3><TrendingUp size={16} style={{ marginRight: 8, verticalAlign: 'middle' }} />Phân bổ tài liệu</h3>
            </div>
            <div className="card-body">
              {/* By Discipline */}
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 12, textTransform: 'uppercase', letterSpacing: 0.5 }}>Theo bộ môn</div>
              {disciplineProgress.map((item) => {
                const info = DISCIPLINE_INFO[item.discipline] || { name: item.discipline, color: '#666' }
                const pct = Math.round((item.count / totalDocs) * 100)
                return (
                  <div key={item.discipline} style={{ marginBottom: 16 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                      <span style={{ fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ width: 8, height: 8, borderRadius: 2, background: info.color }} />
                        {info.name} ({item.discipline})
                      </span>
                      <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{item.count} files · {pct}%</span>
                    </div>
                    <div style={{ height: 6, background: 'var(--bg-tertiary)', borderRadius: 100, overflow: 'hidden' }}>
                      <div style={{
                        height: '100%', width: `${pct}%`,
                        background: `linear-gradient(90deg, ${info.color}, ${info.color}88)`,
                        borderRadius: 100, transition: 'width 1s ease',
                      }} />
                    </div>
                  </div>
                )
              })}

              {/* Status Donut-like visualization */}
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginTop: 24, marginBottom: 12, textTransform: 'uppercase', letterSpacing: 0.5 }}>Theo trạng thái</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {statusBreakdown.map(item => {
                  const info = STATUS_INFO[item.status] || { label: item.status, color: '#666', icon: '📄' }
                  return (
                    <div key={item.status} style={{
                      flex: 1, minWidth: 100, padding: '12px 14px',
                      background: `${info.color}10`, border: `1px solid ${info.color}30`,
                      borderRadius: 'var(--radius-md)', textAlign: 'center',
                    }}>
                      <div style={{ fontSize: 20 }}>{info.icon}</div>
                      <div style={{ fontSize: 20, fontWeight: 800, color: info.color }}>{item.count}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 500 }}>{info.label}</div>
                    </div>
                  )
                })}
              </div>

              {/* Quick stats */}
              <div style={{ marginTop: 20, padding: 16, background: 'var(--bg-glass)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Tỷ lệ duyệt</div>
                    <div style={{ fontSize: 22, fontWeight: 800, color: '#10b981' }}>
                      {statusBreakdown.length > 0
                        ? `${Math.round(((statusBreakdown.find(s => s.status === 'APPROVED')?.count || 0) + (statusBreakdown.find(s => s.status === 'PUBLISHED')?.count || 0)) / totalByStatus * 100)}%`
                        : '—'
                      }
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Phiên bản CDE</div>
                    <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--color-primary)' }}>v1.0.0-beta</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
