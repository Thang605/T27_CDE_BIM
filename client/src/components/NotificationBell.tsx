/**
 * NotificationBell — Bell icon with unread badge + dropdown panel
 * Phase 2B.7
 */
import { useState, useEffect, useRef, useCallback } from 'react'
import { Bell, CheckCheck, X } from 'lucide-react'
import { notificationsApi } from '../services/api'

interface Notification {
  id: string
  type: string
  title: string
  message: string
  isRead: boolean
  metadata?: Record<string, unknown>
  createdAt: string
}

const TYPE_ICON: Record<string, string> = {
  DOCUMENT_APPROVED: '✅',
  DOCUMENT_REJECTED: '❌',
  ISSUE_CREATED: '🆕',
  ISSUE_ASSIGNED: '📋',
  COMMENT_NEW: '💬',
}

export default function NotificationBell() {
  const [open, setOpen] = useState(false)
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)

  const fetchUnreadCount = useCallback(async () => {
    try {
      const data = await notificationsApi.unreadCount()
      setUnreadCount(data.count)
    } catch { /* silent */ }
  }, [])

  const fetchNotifications = useCallback(async () => {
    setLoading(true)
    try {
      const data = await notificationsApi.list()
      setNotifications(data.notifications)
      setUnreadCount(data.unreadCount)
    } catch { /* silent */ }
    setLoading(false)
  }, [])

  // Poll unread count every 30s
  useEffect(() => {
    fetchUnreadCount()
    const interval = setInterval(fetchUnreadCount, 30000)
    return () => clearInterval(interval)
  }, [fetchUnreadCount])

  // Fetch full list when panel opens
  useEffect(() => {
    if (open) fetchNotifications()
  }, [open, fetchNotifications])

  // Close on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    if (open) document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [open])

  const handleMarkRead = async (id: string) => {
    await notificationsApi.markRead(id)
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, isRead: true } : n))
    setUnreadCount(c => Math.max(0, c - 1))
  }

  const handleMarkAllRead = async () => {
    await notificationsApi.markAllRead()
    setNotifications(prev => prev.map(n => ({ ...n, isRead: true })))
    setUnreadCount(0)
  }

  const formatTime = (dateStr: string) => {
    const diff = Date.now() - new Date(dateStr).getTime()
    const mins = Math.floor(diff / 60000)
    if (mins < 1) return 'vừa xong'
    if (mins < 60) return `${mins}p trước`
    const hours = Math.floor(mins / 60)
    if (hours < 24) return `${hours}h trước`
    return `${Math.floor(hours / 24)}d trước`
  }

  return (
    <div ref={panelRef} style={{ position: 'relative' }}>
      <button
        className="btn btn-ghost btn-sm"
        onClick={() => setOpen(!open)}
        style={{ position: 'relative', padding: 8 }}
        title="Thông báo"
        aria-label="Thông báo"
        id="notification-bell"
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span style={{
            position: 'absolute', top: 2, right: 2, width: 18, height: 18,
            background: '#ef4444', borderRadius: '50%', color: 'white',
            fontSize: 10, fontWeight: 800, display: 'flex', alignItems: 'center',
            justifyContent: 'center', border: '2px solid var(--bg-secondary)',
            animation: 'pulse-glow 2s infinite',
          }}>
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div style={{
          position: 'absolute', top: '100%', right: 0, width: 380,
          background: 'var(--bg-card)', border: '1px solid var(--border-primary)',
          borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-lg)',
          zIndex: 100, maxHeight: 480, display: 'flex', flexDirection: 'column',
          backdropFilter: 'blur(16px)', animation: 'fadeIn 0.2s ease',
        }}>
          {/* Header */}
          <div style={{
            padding: '14px 18px', borderBottom: '1px solid var(--border-primary)',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Bell size={16} style={{ color: 'var(--color-primary)' }} />
              <span style={{ fontSize: 14, fontWeight: 700 }}>Thông báo</span>
              {unreadCount > 0 && (
                <span style={{
                  fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 10,
                  background: 'rgba(239,68,68,0.15)', color: '#ef4444',
                }}>
                  {unreadCount} mới
                </span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 4 }}>
              {unreadCount > 0 && (
                <button className="btn btn-ghost btn-sm" onClick={handleMarkAllRead}
                  style={{ fontSize: 11, padding: '4px 8px' }} title="Đánh dấu tất cả đã đọc" aria-label="Đánh dấu tất cả đã đọc">
                  <CheckCheck size={12} /> Đọc hết
                </button>
              )}
              <button className="btn btn-ghost btn-sm" onClick={() => setOpen(false)} aria-label="Đóng" title="Đóng"><X size={14} /></button>
            </div>
          </div>

          {/* Body */}
          <div style={{ overflow: 'auto', flex: 1 }}>
            {loading ? (
              <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                Đang tải...
              </div>
            ) : notifications.length === 0 ? (
              <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
                <Bell size={32} style={{ opacity: 0.2, marginBottom: 8 }} />
                <div style={{ fontSize: 13 }}>Chưa có thông báo</div>
              </div>
            ) : (
              notifications.map(n => (
                <div
                  key={n.id}
                  style={{
                    padding: '12px 18px', borderBottom: '1px solid var(--border-primary)',
                    background: n.isRead ? 'transparent' : 'rgba(59,130,246,0.04)',
                    cursor: 'pointer', transition: 'background 0.15s',
                    display: 'flex', gap: 12, alignItems: 'flex-start',
                  }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-hover)')}
                  onMouseLeave={e => (e.currentTarget.style.background = n.isRead ? 'transparent' : 'rgba(59,130,246,0.04)')}
                  onClick={() => !n.isRead && handleMarkRead(n.id)}
                >
                  <span style={{ fontSize: 20, flexShrink: 0, marginTop: 2 }}>
                    {TYPE_ICON[n.type] || '🔔'}
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{
                      fontSize: 13, fontWeight: n.isRead ? 500 : 700,
                      color: 'var(--text-primary)',
                    }}>
                      {n.title}
                    </div>
                    <div style={{
                      fontSize: 12, color: 'var(--text-secondary)', marginTop: 2,
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }}>
                      {n.message}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                      {formatTime(n.createdAt)}
                    </div>
                  </div>
                  {!n.isRead && (
                    <span style={{
                      width: 8, height: 8, borderRadius: '50%',
                      background: 'var(--color-primary)', flexShrink: 0, marginTop: 6,
                    }} />
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
