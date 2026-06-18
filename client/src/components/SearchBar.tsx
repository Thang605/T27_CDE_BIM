/**
 * SearchBar — IFC Properties Search (Phase 2C.12)
 * Search elements by name, type, material in loaded models
 */
import { useState, useCallback } from 'react'
import { Search, Eye } from 'lucide-react'
import DraggablePanel from './DraggablePanel'

interface SearchResult { id: string; name: string; type: string; level: string; material: string }

interface Props {
  open: boolean; onClose: () => void
  onHighlight?: (ids: string[]) => void; onZoomTo?: (id: string) => void
  defaultPosition?: { x: number; y: number }
}

export default function SearchBar({ open, onClose, onHighlight, onZoomTo, defaultPosition }: Props) {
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
    <DraggablePanel
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Search size={16} style={{ color: 'var(--color-primary)' }} />
          <span style={{ fontSize: 13, fontWeight: 700 }}>Tìm cấu kiện</span>
        </div>
      }
      open={open}
      onClose={onClose}
      defaultPosition={defaultPosition || { x: 68, y: 16 }}
      width={400}
      zIndex={15}
    >
      <div style={{ padding: '12px 16px', display: 'flex', gap: 8, flexDirection: 'column' }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleSearch()}
            placeholder="Tìm cấu kiện: dầm D1, IfcBeam, bê tông C30..."
            style={{
              flex: 1,
              padding: '6px 10px',
              fontSize: 12,
              borderRadius: 4,
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-primary)',
              color: 'var(--text-primary)',
              outline: 'none',
            }}
            autoFocus
          />
          <select
            value={filter}
            onChange={e => setFilter(e.target.value as any)}
            style={{
              padding: '6px 8px',
              fontSize: 11,
              borderRadius: 4,
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-primary)',
              color: 'var(--text-primary)',
            }}
          >
            <option value="all">Tất cả</option>
            <option value="name">Tên</option>
            <option value="type">Loại IFC</option>
            <option value="material">Vật liệu</option>
          </select>
          <button
            className="btn btn-primary btn-sm"
            onClick={handleSearch}
            disabled={searching}
            style={{ padding: '6px 12px', fontSize: 11, height: 32 }}
          >
            {searching ? '...' : 'Tìm'}
          </button>
        </div>

        {results.length > 0 && (
          <div style={{ maxHeight: 280, overflow: 'auto', marginTop: 8, borderTop: '1px solid var(--border-primary)', paddingTop: 8 }}>
            <div style={{ padding: '4px 0', fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>
              Tìm thấy {results.length} cấu kiện
            </div>
            {results.map(r => (
              <div
                key={r.id}
                style={{
                  padding: '8px 10px',
                  borderBottom: '1px solid var(--border-secondary)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  cursor: 'pointer',
                  borderRadius: 'var(--radius-sm)',
                  marginTop: 4,
                }}
                onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-hover)')}
                onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                onClick={() => onZoomTo?.(r.id)}
              >
                <div>
                  <div style={{ fontSize: 12, fontWeight: 600 }}>{r.name}</div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{r.type} · {r.level} · {r.material}</div>
                </div>
                <Eye size={12} style={{ color: 'var(--text-muted)' }} />
              </div>
            ))}
          </div>
        )}
      </div>
    </DraggablePanel>
  )
}
