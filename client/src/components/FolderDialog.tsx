import { useState, useEffect } from 'react'
import { X } from 'lucide-react'

interface Props {
  open: boolean
  onClose: () => void
  onSave: (data: { name: string; prefixCode?: string }) => Promise<void>
  initialData?: { name: string; prefixCode?: string }
}

export default function FolderDialog({ open, onClose, onSave, initialData }: Props) {
  const [name, setName] = useState('')
  const [prefixCode, setPrefixCode] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (open) {
      setName(initialData?.name || '')
      setPrefixCode(initialData?.prefixCode || '')
      setError('')
    }
  }, [open, initialData])

  if (!open) return null

  const handleSave = async () => {
    if (!name.trim()) {
      setError('Tên thư mục không được để trống')
      return
    }
    
    setSaving(true)
    setError('')
    try {
      await onSave({ name: name.trim(), prefixCode: prefixCode.trim() || undefined })
      onClose()
    } catch (err: any) {
      setError(err.message || 'Lỗi khi lưu thư mục')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 9999,
    }}>
      <div style={{
        background: 'var(--bg-secondary)',
        borderRadius: 'var(--radius-lg)',
        width: 400,
        maxWidth: '90%',
        boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
        border: '1px solid var(--border-primary)',
        overflow: 'hidden',
        animation: 'slideUp 0.3s ease',
      }}>
        <div style={{
          padding: '16px 24px',
          borderBottom: '1px solid var(--border-primary)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          background: 'var(--bg-glass)',
        }}>
          <h2 style={{ fontSize: 18, fontWeight: 700 }}>
            {initialData ? 'Sửa thư mục' : 'Tạo thư mục mới'}
          </h2>
          <button className="btn btn-ghost" onClick={onClose} disabled={saving}>
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: 24 }}>
          {error && (
            <div style={{
              padding: 12, marginBottom: 16, borderRadius: 6,
              background: 'rgba(239,68,68,0.1)', color: '#ef4444',
              fontSize: 13, fontWeight: 500,
            }}>
              {error}
            </div>
          )}

          <div style={{ marginBottom: 16 }}>
            <label style={{ display: 'block', marginBottom: 8, fontSize: 13, fontWeight: 600 }}>
              Tên thư mục <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="VD: Phân khu A"
              style={{
                width: '100%', padding: '10px 12px',
                background: 'var(--bg-glass)', border: '1px solid var(--border-primary)',
                borderRadius: 'var(--radius-md)', color: 'var(--text-primary)',
                outline: 'none',
              }}
            />
          </div>

          <div style={{ marginBottom: 16 }}>
            <label style={{ display: 'block', marginBottom: 8, fontSize: 13, fontWeight: 600 }}>
              Kí hiệu phân cấp (Prefix Code)
            </label>
            <input
              type="text"
              value={prefixCode}
              onChange={e => setPrefixCode(e.target.value)}
              placeholder="VD: ZN01"
              style={{
                width: '100%', padding: '10px 12px',
                background: 'var(--bg-glass)', border: '1px solid var(--border-primary)',
                borderRadius: 'var(--radius-md)', color: 'var(--text-primary)',
                outline: 'none',
              }}
            />
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>
              Dùng để tự động kiểm tra tên file. VD: nếu kí hiệu là ZN01, tên file upload vào đây phải chứa ZN01 mới hợp lệ.
            </p>
          </div>
        </div>

        <div style={{
          padding: '16px 24px', borderTop: '1px solid var(--border-primary)',
          display: 'flex', justifyContent: 'flex-end', gap: 12,
        }}>
          <button className="btn btn-secondary" onClick={onClose} disabled={saving}>Hủy</button>
          <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? 'Đang lưu...' : 'Lưu'}
          </button>
        </div>
      </div>
      <style>{`
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  )
}
