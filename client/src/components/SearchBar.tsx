/**
 * SearchBar — IFC Properties Search (Phase 2C.12)
 * Search elements by name, type, material in loaded models
 */
import { useState, useCallback } from 'react'
import { Search, X, Eye } from 'lucide-react'

interface SearchResult { id: string; name: string; type: string; level: string; material: string }

interface Props {
  open: boolean; onClose: () => void
  onHighlight?: (ids: string[]) => void; onZoomTo?: (id: string) => void
}

export default function SearchBar({ open, onClose, onHighlight, onZoomTo }: Props) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | 'name' | 'type' | 'material'>('all')
  const [results, setResults] = useState<SearchResult[]>([])
  const [searching, setSearching] = useState(false)

  const handleSearch = useCallback(async () => {
    if (!query.trim()) return
    setSearching(true)
    await new Promise(r => setTimeout(r, 500))
    // Mock results — in production, iterate IFC properties via @thatopen/fragments
    const mockData: SearchResult[] = [
      { id: 'e1', name: 'Dầm D1', type: 'IfcBeam', level: 'Tầng 3', material: 'Bê tông C30' },
      { id: 'e2', name: 'Dầm D1', type: 'IfcBeam', level: 'Tầng 2', material: 'Bê tông C30' },
      { id: 'e3', name: 'Dầm D1-A', type: 'IfcBeam', level: 'Tầng 3', material: 'Bê tông C35' },
      { id: 'e4', name: 'Cột C5', type: 'IfcColumn', level: 'Tầng 1', material: 'Bê tông C40' },
      { id: 'e5', name: 'Sàn S1', type: 'IfcSlab', level: 'Tầng 3', material: 'Bê tông C30' },
    ].filter(r => {
      const q = query.toLowerCase()
      if (filter === 'name') return r.name.toLowerCase().includes(q)
      if (filter === 'type') return r.type.toLowerCase().includes(q)
      if (filter === 'material') return r.material.toLowerCase().includes(q)
      return r.name.toLowerCase().includes(q) || r.type.toLowerCase().includes(q) || r.material.toLowerCase().includes(q)
    })
    setResults(mockData)
    onHighlight?.(mockData.map(r => r.id))
    setSearching(false)
  }, [query, filter, onHighlight])

  if (!open) return null

  return (
    <div style={{ position: 'absolute', top: 12, left: 70, right: 350, maxWidth: 500, background: 'rgba(17,24,39,0.95)', backdropFilter: 'blur(16px)', border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-lg)', zIndex: 15, animation: 'fadeIn 0.2s ease' }}>
      <div style={{ padding: '10px 14px', display: 'flex', gap: 8, alignItems: 'center', borderBottom: results.length > 0 ? '1px solid var(--border-primary)' : 'none' }}>
        <Search size={16} style={{ color: 'var(--color-primary)', flexShrink: 0 }} />
        <input value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSearch()}
          placeholder="Tìm cấu kiện: dầm D1, IfcBeam, bê tông C30..."
          style={{ flex: 1, background: 'transparent', border: 'none', color: 'var(--text-primary)', fontSize: 14, outline: 'none' }} autoFocus />
        <select value={filter} onChange={e => setFilter(e.target.value as any)}
          style={{ padding: '4px 8px', fontSize: 11, borderRadius: 4, background: 'var(--bg-secondary)', border: '1px solid var(--border-primary)', color: 'var(--text-primary)' }}>
          <option value="all">Tất cả</option><option value="name">Tên</option><option value="type">Loại IFC</option><option value="material">Vật liệu</option>
        </select>
        <button className="btn btn-primary btn-sm" onClick={handleSearch} disabled={searching} style={{ padding: '4px 10px', fontSize: 11 }}>
          {searching ? '...' : 'Tìm'}
        </button>
        <button className="btn btn-ghost btn-sm" onClick={onClose} title="Đóng" aria-label="Đóng"><X size={14} /></button>
      </div>
      {results.length > 0 && (
        <div style={{ maxHeight: 280, overflow: 'auto' }}>
          <div style={{ padding: '6px 14px', fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>
            Tìm thấy {results.length} cấu kiện
          </div>
          {results.map(r => (
            <div key={r.id} style={{ padding: '8px 14px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
              onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-hover)')} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
              onClick={() => onZoomTo?.(r.id)}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{r.name}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{r.type} · {r.level} · {r.material}</div>
              </div>
              <Eye size={14} style={{ color: 'var(--text-muted)' }} />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
