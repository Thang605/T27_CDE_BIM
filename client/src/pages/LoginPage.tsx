import { useState } from 'react'
import { LogIn, UserPlus, Eye, EyeOff, ShieldCheck, Box, GitBranch, ArrowRight, MapPin, Phone, Globe } from 'lucide-react'

const FEATURES = [
  { icon: ShieldCheck, title: 'Chuẩn ISO 19650', desc: 'Quy tắc đặt tên, mã phù hợp (suitability) và luồng phê duyệt WIP → Shared → Published' },
  { icon: Box, title: 'BIM 3D Viewer', desc: 'Xem mô hình IFC trực tiếp trên trình duyệt, phát hiện va chạm, BCF issues' },
  { icon: GitBranch, title: 'Quản lý phiên bản', desc: 'Lịch sử revision đầy đủ, transmittal và phân quyền theo vai trò' },
]

export default function LoginPage({ onLogin }: { onLogin: (token: string) => void }) {
  const [isRegister, setIsRegister] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ email: '', password: '', name: '', role: 'ENGINEER' })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login'
      const body = isRegister ? form : { email: form.email, password: form.password }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Có lỗi xảy ra')

      localStorage.setItem('accessToken', data.accessToken)
      localStorage.setItem('refreshToken', data.refreshToken)
      localStorage.setItem('user', JSON.stringify(data.user))
      onLogin(data.accessToken)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', background: 'var(--bg-primary)' }}>
      {/* Brand panel */}
      <div style={{
        flex: '1 1 52%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '48px 56px',
        background: `
          radial-gradient(ellipse at 80% -10%, rgba(45, 212, 191, 0.14), transparent 50%),
          radial-gradient(ellipse at 10% 110%, rgba(37, 99, 235, 0.22), transparent 55%),
          #0c1322`,
        color: '#e5eaf3',
        position: 'relative',
        overflow: 'hidden',
      }} className="login-brand-panel">
        {/* Blueprint grid backdrop */}
        <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.5 }} aria-hidden="true">
          <defs>
            <pattern id="bp-grid" width="44" height="44" patternUnits="userSpaceOnUse">
              <path d="M 44 0 L 0 0 0 44" fill="none" stroke="rgba(125, 160, 220, 0.07)" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#bp-grid)" />
        </svg>

        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 14 }}>
          <img src="/t27-logo.png" alt="T27" style={{ height: 46, width: 'auto', filter: 'drop-shadow(0 2px 8px rgba(0,0,0,0.35))' }} />
          <div>
            <div style={{ fontSize: 19, fontWeight: 700, letterSpacing: -0.3 }}>
              T27<span style={{ background: 'var(--gradient-gold)', WebkitBackgroundClip: 'text', backgroundClip: 'text', WebkitTextFillColor: 'transparent' }}> CDE</span>
            </div>
            <div style={{ fontSize: 11, color: '#9aa7b8', fontWeight: 600, letterSpacing: '0.3px' }}>
              Công ty Cổ phần Tư vấn T27
            </div>
          </div>
        </div>

        <div style={{ position: 'relative', maxWidth: 520 }}>
          <div style={{
            display: 'inline-block', padding: '4px 14px', borderRadius: 100, marginBottom: 18,
            background: 'rgba(250, 204, 21, 0.1)', border: '1px solid rgba(250, 204, 21, 0.25)',
            color: '#fde047', fontSize: 12.5, fontWeight: 600, letterSpacing: '0.3px',
          }}>
            T27 — Cái Tâm của mọi công trình
          </div>
          <h1 style={{ fontSize: 38, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-1px', marginBottom: 16 }}>
            Môi trường dữ liệu chung cho dự án xây dựng
          </h1>
          <p style={{ fontSize: 15.5, color: '#9aa7b8', lineHeight: 1.7, marginBottom: 40 }}>
            Quản lý tài liệu, mô hình BIM và phối hợp đa bộ môn trên một nền tảng duy nhất — theo chuẩn ISO 19650 & OpenBIM.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            {FEATURES.map(f => (
              <div key={f.title} style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
                <div style={{
                  width: 38, height: 38, borderRadius: 10, flexShrink: 0,
                  background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.09)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fde047',
                }}>
                  <f.icon size={18} />
                </div>
                <div>
                  <div style={{ fontSize: 14.5, fontWeight: 600, marginBottom: 2 }}>{f.title}</div>
                  <div style={{ fontSize: 13, color: '#6e7b91', lineHeight: 1.6 }}>{f.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div style={{
          position: 'relative',
          borderTop: '1px solid rgba(255, 255, 255, 0.08)',
          paddingTop: 24,
          marginTop: 40,
          fontSize: 12.5,
          color: '#8e9bb2',
          lineHeight: 1.6,
          display: 'flex',
          flexDirection: 'column',
          gap: 12
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontWeight: 600, color: '#e2e8f0' }}>© {new Date().getFullYear()} Công ty Cổ phần Tư vấn T27</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px 20px', color: '#7e8e9f' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <MapPin size={14} style={{ color: '#fde047' }} />
              <span>38A Lý Tự Trọng, P. Nha Trang, T. Khánh Hòa</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Phone size={14} style={{ color: '#fde047' }} />
              <span>(0258) 3821627</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Globe size={14} style={{ color: '#fde047' }} />
              <a href="https://t27.com.vn" target="_blank" rel="noreferrer" style={{ color: '#3b82f6', textDecoration: 'none', fontWeight: 500, transition: 'color 0.2s' }} onMouseEnter={(e) => e.currentTarget.style.color = '#60a5fa'} onMouseLeave={(e) => e.currentTarget.style.color = '#3b82f6'}>www.t27.com.vn</a>
            </div>
          </div>
        </div>
      </div>

      {/* Form panel */}
      <div style={{
        flex: '1 1 48%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 32,
      }}>
        <div style={{ width: '100%', maxWidth: 400 }} className="animate-fadeIn">
          <div style={{ marginBottom: 28 }}>
            <h2 style={{ fontSize: 26, fontWeight: 800, letterSpacing: -0.5, marginBottom: 6 }}>
              {isRegister ? 'Tạo tài khoản' : 'Chào mừng trở lại'}
            </h2>
            <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
              {isRegister ? 'Đăng ký để bắt đầu làm việc với dự án của bạn.' : 'Đăng nhập để tiếp tục công việc của bạn.'}
            </p>
          </div>

          {/* Tabs */}
          <div style={{ display: 'flex', gap: 4, marginBottom: 24, background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-md)', padding: 4 }}>
            <button
              onClick={() => setIsRegister(false)}
              style={{
                flex: 1, padding: '9px 0', borderRadius: 'var(--radius-sm)', border: 'none',
                background: !isRegister ? 'var(--bg-card)' : 'transparent',
                color: !isRegister ? 'var(--text-primary)' : 'var(--text-muted)',
                boxShadow: !isRegister ? 'var(--shadow-sm)' : 'none',
                fontFamily: 'var(--font-sans)', fontSize: 13.5, fontWeight: 600, cursor: 'pointer',
                transition: 'all var(--transition-fast)',
              }}
            >
              <LogIn size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />Đăng nhập
            </button>
            <button
              onClick={() => setIsRegister(true)}
              style={{
                flex: 1, padding: '9px 0', borderRadius: 'var(--radius-sm)', border: 'none',
                background: isRegister ? 'var(--bg-card)' : 'transparent',
                color: isRegister ? 'var(--text-primary)' : 'var(--text-muted)',
                boxShadow: isRegister ? 'var(--shadow-sm)' : 'none',
                fontFamily: 'var(--font-sans)', fontSize: 13.5, fontWeight: 600, cursor: 'pointer',
                transition: 'all var(--transition-fast)',
              }}
            >
              <UserPlus size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />Đăng ký
            </button>
          </div>

          {/* Error */}
          {error && (
            <div style={{ padding: '10px 14px', background: 'rgba(220,38,38,0.08)', border: '1px solid rgba(220,38,38,0.25)', borderRadius: 'var(--radius-sm)', color: 'var(--color-danger)', fontSize: 13, marginBottom: 16 }}>
              {error}
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit}>
            {isRegister && (
              <div className="form-group">
                <label className="form-label">Họ tên</label>
                <input className="form-input" placeholder="Nguyễn Văn A" value={form.name}
                  onChange={e => setForm({ ...form, name: e.target.value })} required />
              </div>
            )}
            <div className="form-group">
              <label className="form-label">Email</label>
              <input className="form-input" type="email" placeholder="email@company.com" value={form.email}
                onChange={e => setForm({ ...form, email: e.target.value })} required />
            </div>
            <div className="form-group">
              <label className="form-label">Mật khẩu</label>
              <div style={{ position: 'relative' }}>
                <input className="form-input" type={showPassword ? 'text' : 'password'} placeholder="••••••••"
                  value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} required
                  style={{ paddingRight: 40 }} />
                <button type="button" onClick={() => setShowPassword(!showPassword)}
                  style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
            {isRegister && (
              <div className="form-group">
                <label className="form-label">Vai trò</label>
                <select className="form-select" value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}>
                  <option value="ENGINEER">Kỹ sư</option>
                  <option value="BIM_MANAGER">BIM Manager</option>
                  <option value="VIEWER">Người xem</option>
                </select>
              </div>
            )}
            <button type="submit" className="btn btn-primary btn-lg" disabled={loading}
              style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}>
              {loading ? 'Đang xử lý...' : (isRegister ? 'Tạo tài khoản' : 'Đăng nhập')}
              {!loading && <ArrowRight size={16} />}
            </button>
          </form>

          {/* Demo mode */}
          <button
            type="button"
            onClick={() => {
              localStorage.setItem('accessToken', 'demo-token')
              localStorage.setItem('user', JSON.stringify({ name: 'BIM Manager', role: 'BIM_MANAGER', email: 'demo@cde.vn' }))
              onLogin('demo-token')
            }}
            style={{
              width: '100%', marginTop: 16, padding: '11px 0',
              background: 'transparent', border: '1px dashed var(--border-hover)',
              borderRadius: 'var(--radius-sm)', color: 'var(--text-muted)',
              fontFamily: 'var(--font-sans)', fontSize: 13, cursor: 'pointer',
              transition: 'all var(--transition-fast)',
            }}
          >
            🚀 Truy cập Demo (không cần đăng nhập)
          </button>
        </div>
      </div>

      {/* Hide brand panel on small screens */}
      <style>{`
        @media (max-width: 860px) {
          .login-brand-panel { display: none !important; }
        }
      `}</style>
    </div>
  )
}
