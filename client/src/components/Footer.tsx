import { MapPin, Phone, Globe } from 'lucide-react'

export default function Footer() {
  return (
    <footer style={{
      marginTop: 40,
      borderTop: '1px solid var(--border-primary)',
      paddingTop: 24,
      paddingBottom: 8,
      fontSize: 12.5,
      color: 'var(--text-secondary)',
      display: 'flex',
      flexDirection: 'column',
      gap: 12
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>© {new Date().getFullYear()} Công ty Cổ phần Tư vấn T27</span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px 24px', color: 'var(--text-secondary)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <MapPin size={14} style={{ color: 'var(--color-accent)' }} />
          <span>38A Lý Tự Trọng, P. Nha Trang, T. Khánh Hòa</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Phone size={14} style={{ color: 'var(--color-accent)' }} />
          <span>(0258) 3821627</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Globe size={14} style={{ color: 'var(--color-accent)' }} />
          <a href="https://t27.com.vn" target="_blank" rel="noreferrer" style={{ color: 'var(--color-primary)', textDecoration: 'none', fontWeight: 500 }}>www.t27.com.vn</a>
        </div>
      </div>
    </footer>
  )
}
