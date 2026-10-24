import { useState } from 'react'
import { LogIn, UserPlus, Eye, EyeOff, Building2 } from 'lucide-react'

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
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'radial-gradient(ellipse at 30% 20%, rgba(59,130,246,0.08), transparent 60%), var(--bg-primary)',
    }}>
      <div style={{
        width: 420,
        background: 'var(--bg-card)',
        border: '1px solid var(--border-primary)',
        borderRadius: 'var(--radius-xl)',
        padding: 40,
        backdropFilter: 'blur(16px)',
        boxShadow: 'var(--shadow-lg)',
      }} className="animate-fadeIn">
        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <div style={{
            width: 56, height: 56, margin: '0 auto 16px',
            background: 'linear-gradient(135deg, var(--color-primary), var(--color-accent))',
            borderRadius: 'var(--radius-md)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Building2 size={28} color="white" />
          </div>
          <h1 style={{ fontSize: 24, fontWeight: 800, letterSpacing: -0.5 }}>
            CDE<span style={{ color: 'var(--color-primary)' }}>OpenBIM</span>
          </h1>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginTop: 4 }}>
            Common Data Environment
          </p>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 4, marginBottom: 24, background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-sm)', padding: 4 }}>
          <button
            onClick={() => setIsRegister(false)}
            style={{
              flex: 1, padding: '10px 0', borderRadius: 'var(--radius-sm)', border: 'none',
              background: !isRegister ? 'var(--color-primary)' : 'transparent',
              color: !isRegister ? 'white' : 'var(--text-secondary)',
              fontFamily: 'var(--font-sans)', fontSize: 14, fontWeight: 600, cursor: 'pointer',
              transition: 'all var(--transition-fast)',
            }}
          >
            <LogIn size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />Đăng nhập
          </button>
          <button
            onClick={() => setIsRegister(true)}
            style={{
              flex: 1, padding: '10px 0', borderRadius: 'var(--radius-sm)', border: 'none',
              background: isRegister ? 'var(--color-primary)' : 'transparent',
              color: isRegister ? 'white' : 'var(--text-secondary)',
              fontFamily: 'var(--font-sans)', fontSize: 14, fontWeight: 600, cursor: 'pointer',
              transition: 'all var(--transition-fast)',
            }}
          >
            <UserPlus size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />Đăng ký
          </button>
        </div>

        {/* Error */}
        {error && (
          <div style={{ padding: '10px 14px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 'var(--radius-sm)', color: '#ef4444', fontSize: 13, marginBottom: 16 }}>
            {error}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit}>
          {isRegister && (
            <div className="form-group">
              <label htmlFor="name" className="form-label">Họ tên</label>
              <input id="name" className="form-input" placeholder="Nguyễn Văn A" value={form.name}
                onChange={e => setForm({ ...form, name: e.target.value })} required />
            </div>
          )}
          <div className="form-group">
            <label htmlFor="email" className="form-label">Email</label>
            <input id="email" className="form-input" type="email" placeholder="email@company.com" value={form.email}
              onChange={e => setForm({ ...form, email: e.target.value })} required />
          </div>
          <div className="form-group">
            <label htmlFor="password" className="form-label">Mật khẩu</label>
            <div style={{ position: 'relative' }}>
              <input id="password" className="form-input" type={showPassword ? 'text' : 'password'} placeholder="••••••••"
                value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} required
                style={{ paddingRight: 40 }} />
              <button type="button" aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"} onClick={() => setShowPassword(!showPassword)}
                style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>
          {isRegister && (
            <div className="form-group">
              <label htmlFor="role" className="form-label">Vai trò</label>
              <select id="role" className="form-select" value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}>
                <option value="ENGINEER">Kỹ sư</option>
                <option value="BIM_MANAGER">BIM Manager</option>
                <option value="VIEWER">Người xem</option>
              </select>
            </div>
          )}
          <button type="submit" className="btn btn-primary btn-lg" disabled={loading}
            style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}>
            {loading ? 'Đang xử lý...' : (isRegister ? 'Tạo tài khoản' : 'Đăng nhập')}
          </button>
        </form>

        <p style={{ textAlign: 'center', fontSize: 12, color: 'var(--text-muted)', marginTop: 24 }}>
          Nền tảng CDE theo chuẩn ISO 19650 & OpenBIM
        </p>

        {/* Demo mode */}
        <button
          type="button"
          onClick={() => {
            localStorage.setItem('accessToken', 'demo-token')
            localStorage.setItem('user', JSON.stringify({ name: 'BIM Manager', role: 'BIM_MANAGER', email: 'demo@cde.vn' }))
            onLogin('demo-token')
          }}
          style={{
            width: '100%', marginTop: 12, padding: '10px 0',
            background: 'transparent', border: '1px dashed var(--border-primary)',
            borderRadius: 'var(--radius-sm)', color: 'var(--text-muted)',
            fontFamily: 'var(--font-sans)', fontSize: 13, cursor: 'pointer',
            transition: 'all var(--transition-fast)',
          }}
        >
          🚀 Truy cập Demo (không cần đăng nhập)
        </button>
      </div>
    </div>
  )
}
