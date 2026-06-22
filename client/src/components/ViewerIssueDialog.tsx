import { useState } from 'react'
import { X, Send, AlertTriangle, Camera } from 'lucide-react'
import { issuesApi, projectsApi } from '../services/api'

const PRI_MAP: Record<string, { label: string; color: string }> = {
  CRITICAL: { label: '🔴 Nghiêm trọng', color: '#ef4444' },
  HIGH: { label: '🟠 Cao', color: '#f97316' },
  MEDIUM: { label: '🟡 Trung bình', color: '#eab308' },
  LOW: { label: '🟢 Thấp', color: '#22c55e' },
}

interface Props {
  open: boolean
  onClose: () => void
  screenshot: string | null
  cameraPosition: {
    x: number; y: number; z: number
    tx: number; ty: number; tz: number
  } | null
  onCreated?: () => void
  documentId?: string | null
}

export default function ViewerIssueDialog({ open, onClose, screenshot, cameraPosition, onCreated, documentId }: Props) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [priority, setPriority] = useState('MEDIUM')
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<'success' | 'error' | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  if (!open) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return

    setSubmitting(true)
    setResult(null)
    setErrorMessage(null)

    try {
      // Get default project
      let projectId: string | null = localStorage.getItem('activeProjectId') || null
      if (!projectId) {
        try {
          const projects = await projectsApi.list()
          if (projects.length > 0) projectId = projects[0].id
        } catch {}
      }

      if (!projectId) {
        setResult('error')
        setSubmitting(false)
        return
      }

      await issuesApi.create({
        projectId,
        documentId: documentId || null,
        title: title.trim(),
        description: description.trim() || null,
        priority,
        screenshotUrl: screenshot || null,
        cameraX: cameraPosition?.x ?? null,
        cameraY: cameraPosition?.y ?? null,
        cameraZ: cameraPosition?.z ?? null,
        targetX: cameraPosition?.tx ?? null,
        targetY: cameraPosition?.ty ?? null,
        targetZ: cameraPosition?.tz ?? null,
      })

      setResult('success')
      setTimeout(() => {
        onCreated?.()
        onClose()
        setTitle('')
        setDescription('')
        setPriority('MEDIUM')
        setResult(null)
      }, 1200)
    } catch (err: any) {
      console.error('Create issue failed:', err)
      setResult('error')
      setErrorMessage(err.message || 'Lỗi không xác định')
    }
    setSubmitting(false)
  }

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 100,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(4px)',
    }} onClick={onClose}>
      <div style={{
        width: 520, maxHeight: '90vh', overflow: 'auto',
        background: 'var(--bg-secondary)', border: '1px solid var(--border-primary)',
        borderRadius: 'var(--radius-xl)', boxShadow: 'var(--shadow-lg)',
      }} onClick={e => e.stopPropagation()} className="animate-fadeIn">

        {/* Header */}
        <div style={{
          padding: '16px 24px', borderBottom: '1px solid var(--border-primary)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={18} style={{ color: '#f59e0b' }} />
            Tạo Issue từ 3D Viewer
          </h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose}><X size={16} /></button>
        </div>

        {/* Success state */}
        {result === 'success' ? (
          <div style={{ padding: 40, textAlign: 'center' }}>
            <div style={{
              width: 56, height: 56, borderRadius: '50%', margin: '0 auto 12px',
              background: 'rgba(16,185,129,0.15)', display: 'flex',
              alignItems: 'center', justifyContent: 'center',
            }}>✅</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: '#10b981' }}>Issue đã tạo thành công!</div>
            <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>Đã lưu vị trí camera và screenshot</div>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div style={{ padding: 24 }}>
              {/* Screenshot preview */}
              {screenshot && (
                <div style={{ marginBottom: 16 }}>
                  <div style={{
                    fontSize: 11, fontWeight: 700, color: 'var(--text-muted)',
                    textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6,
                    display: 'flex', alignItems: 'center', gap: 4,
                  }}>
                    <Camera size={12} /> Screenshot từ Viewer
                  </div>
                  <div style={{
                    borderRadius: 'var(--radius-md)', overflow: 'hidden',
                    border: '1px solid var(--border-primary)', position: 'relative',
                  }}>
                    <img
                      src={screenshot}
                      alt="3D Viewer Screenshot"
                      style={{ width: '100%', height: 180, objectFit: 'cover', display: 'block' }}
                    />
                    {cameraPosition && (
                      <div style={{
                        position: 'absolute', bottom: 8, right: 8,
                        fontSize: 12, padding: '6px 12px', borderRadius: 6,
                        background: 'rgba(15, 23, 42, 0.85)', color: '#10b981',
                        fontFamily: 'monospace', pointerEvents: 'none',
                        border: '1px solid rgba(255, 255, 255, 0.1)',
                        boxShadow: 'var(--shadow-md)',
                      }}>
                        📍 X={cameraPosition.tx.toFixed(3)}, Y={cameraPosition.ty.toFixed(3)}, Z={cameraPosition.tz.toFixed(3)}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Title */}
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6, color: 'var(--text-secondary)' }}>
                  Tiêu đề issue *
                </label>
                <input
                  value={title} onChange={e => setTitle(e.target.value)}
                  required placeholder="VD: Va chạm ống HVAC với dầm D1"
                  style={{
                    width: '100%', padding: '10px 14px', borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-primary)', background: 'var(--bg-tertiary)',
                    color: 'var(--text-primary)', fontSize: 14,
                  }}
                />
              </div>

              {/* Description */}
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6, color: 'var(--text-secondary)' }}>
                  Mô tả chi tiết
                </label>
                <textarea
                  value={description} onChange={e => setDescription(e.target.value)}
                  rows={3} placeholder="Mô tả vị trí va chạm, giải pháp đề xuất..."
                  style={{
                    width: '100%', padding: '10px 14px', borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-primary)', background: 'var(--bg-tertiary)',
                    color: 'var(--text-primary)', fontSize: 14, resize: 'vertical',
                  }}
                />
              </div>

              {/* Priority */}
              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6, color: 'var(--text-secondary)' }}>
                  Mức độ ưu tiên
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  {Object.entries(PRI_MAP).map(([k, v]) => (
                    <button
                      key={k} type="button"
                      onClick={() => setPriority(k)}
                      style={{
                        flex: 1, padding: '8px 4px', borderRadius: 'var(--radius-sm)',
                        border: `2px solid ${priority === k ? v.color : 'var(--border-primary)'}`,
                        background: priority === k ? `${v.color}15` : 'transparent',
                        color: priority === k ? v.color : 'var(--text-muted)',
                        fontSize: 11, fontWeight: 700, cursor: 'pointer',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      {v.label.split(' ')[0]}<br />{v.label.split(' ')[1]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Camera info badge */}
              {cameraPosition && (
                <div style={{
                  padding: '10px 14px', background: 'rgba(59,130,246,0.08)',
                  borderRadius: 'var(--radius-sm)', border: '1px solid rgba(59,130,246,0.2)',
                  fontSize: 11, color: 'var(--text-secondary)',
                  display: 'flex', flexDirection: 'column', gap: 6,
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 14 }}>📍</span>
                    <span style={{ fontWeight: 600, color: '#3b82f6' }}>Toạ độ điểm trên mô hình:</span>
                  </div>
                  <div style={{ paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div>• 🎯 <strong>Vị trí:</strong> X={cameraPosition.tx.toFixed(3)}, Y={cameraPosition.ty.toFixed(3)}, Z={cameraPosition.tz.toFixed(3)}</div>
                    <div style={{ color: 'var(--text-muted)', fontSize: 10, marginTop: 2 }}>
                      Góc xem camera và vị trí điểm này đã được lưu lại để tự động khôi phục trên mô hình 3D.
                    </div>
                  </div>
                </div>
              )}

              {/* Error */}
              {result === 'error' && (
                <div style={{
                  marginTop: 12, padding: '8px 12px', background: 'rgba(239,68,68,0.1)',
                  borderRadius: 'var(--radius-sm)', color: '#ef4444', fontSize: 13,
                }}>
                  ❌ Không thể tạo issue: {errorMessage || 'Hãy đảm bảo đã đăng nhập thật (không phải Demo mode).'}
                </div>
              )}
            </div>

            {/* Footer */}
            <div style={{
              padding: '14px 24px', borderTop: '1px solid var(--border-primary)',
              display: 'flex', justifyContent: 'flex-end', gap: 8,
            }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>Hủy</button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={!title.trim() || submitting}>
                {submitting ? '⏳ Đang tạo...' : <><Send size={14} /> Tạo Issue</>}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
