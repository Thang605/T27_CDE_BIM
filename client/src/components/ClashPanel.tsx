import { useState } from 'react'
import { Zap, AlertTriangle, Download } from 'lucide-react'
import DraggablePanel from './DraggablePanel'

interface ClashResult {
  id: string; elementA: string; elementB: string; modelA: string; modelB: string
  type: 'Hard' | 'Soft' | 'Clearance'; distance: number
  position: { x: number; y: number; z: number }
}

interface Props {
  open: boolean; onClose: () => void; loadedModels: string[]
  onHighlightClash?: (clash: ClashResult) => void
  defaultPosition?: { x: number; y: number }
}

export default function ClashPanel({ open, onClose, loadedModels, onHighlightClash, defaultPosition }: Props) {
  const [modelA, setModelA] = useState(''); const [modelB, setModelB] = useState('')
  const [results, setResults] = useState<ClashResult[]>([]); const [running, setRunning] = useState(false)
  const [selectedClash, setSelectedClash] = useState<string | null>(null)

  if (!open) return null

  const typeColor: Record<string, string> = { Hard: '#ef4444', Soft: '#f59e0b', Clearance: '#3b82f6' }

  const handleRun = async () => {
    if (!modelA || !modelB || modelA === modelB) return
    setRunning(true); await new Promise(r => setTimeout(r, 1500))
    setResults([
      { id: '1', elementA: 'Beam-D1-FL3', elementB: 'Duct-HVAC-M01', modelA, modelB, type: 'Hard', distance: 0, position: { x: 12.5, y: 3.2, z: 8.7 } },
      { id: '2', elementA: 'Column-C5-FL2', elementB: 'Pipe-DN100-P03', modelA, modelB, type: 'Hard', distance: 0, position: { x: 8.1, y: 2.8, z: 15.3 } },
      { id: '3', elementA: 'Slab-S1-FL3', elementB: 'Conduit-E12', modelA, modelB, type: 'Soft', distance: 25, position: { x: 20.4, y: 3.0, z: 11.2 } },
      { id: '4', elementA: 'Wall-W7-FL1', elementB: 'Pipe-FP-SP01', modelA, modelB, type: 'Clearance', distance: 50, position: { x: 5.8, y: 1.5, z: 6.9 } },
    ])
    setRunning(false)
  }

  const handleExportBcf = () => {
    const xml = `<?xml version="1.0"?>\n<Markup>\n${results.map(r => `<Topic Guid="${r.id}" TopicStatus="OPEN"><Title>Clash: ${r.elementA} vs ${r.elementB}</Title><Priority>${r.type === 'Hard' ? 'HIGH' : 'MEDIUM'}</Priority></Topic>`).join('\n')}\n</Markup>`
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([xml])); a.download = `Clash-${Date.now()}.bcf`; a.click()
  }

  const selectStyle = { width: '100%', padding: '6px 8px', borderRadius: 4, fontSize: 11, background: 'var(--bg-secondary)', border: '1px solid var(--border-primary)', color: 'var(--text-primary)', outline: 'none' }

  return (
    <DraggablePanel
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Zap size={16} style={{ color: '#ef4444' }} />
          <span style={{ fontSize: 13, fontWeight: 700 }}>Clash Detection</span>
          {results.length > 0 && (
            <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 10, background: 'rgba(239,68,68,0.15)', color: '#ef4444' }}>
              {results.length}
            </span>
          )}
        </div>
      }
      open={open}
      onClose={onClose}
      defaultPosition={defaultPosition || { x: 280, y: 16 }}
      width={340}
      zIndex={15}
    >
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', maxHeight: '450px' }}>
        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-primary)', flexShrink: 0 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 4 }}>MODEL A</div>
              <select value={modelA} onChange={e => setModelA(e.target.value)} style={selectStyle}>
                <option value="">Chọn...</option>
                {loadedModels.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 4 }}>MODEL B</div>
              <select value={modelB} onChange={e => setModelB(e.target.value)} style={selectStyle}>
                <option value="">Chọn...</option>
                {loadedModels.filter(m => m !== modelA).map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
          </div>
          <button className="btn btn-primary btn-sm" style={{ width: '100%', justifyContent: 'center' }} onClick={handleRun} disabled={!modelA || !modelB || running}>
            {running ? '⚡ Đang phân tích...' : <><Zap size={14} /> Chạy Clash Detection</>}
          </button>
        </div>

        <div style={{ overflow: 'auto', flex: 1, padding: 8 }}>
          {results.length === 0 ? (
            <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12 }}>
              <AlertTriangle size={28} style={{ opacity: 0.2, marginBottom: 8, margin: '0 auto 8px' }} />
              <div>Chọn 2 model để phát hiện va chạm</div>
            </div>
          ) : (
            results.map(r => (
              <div key={r.id} onClick={() => { setSelectedClash(r.id); onHighlightClash?.(r) }}
                style={{
                  padding: '10px 12px',
                  borderBottom: '1px solid var(--border-secondary)',
                  cursor: 'pointer',
                  borderRadius: 'var(--radius-sm)',
                  background: selectedClash === r.id ? 'rgba(239,68,68,0.08)' : 'transparent',
                  marginBottom: 4
                }}
                onMouseEnter={e => { if (selectedClash !== r.id) e.currentTarget.style.background = 'var(--bg-hover)' }}
                onMouseLeave={e => { if (selectedClash !== r.id) e.currentTarget.style.background = 'transparent' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontSize: 12, fontWeight: 600 }}>{r.elementA} <span style={{ color: typeColor[r.type] }}>↔</span> {r.elementB}</div>
                  <span style={{ fontSize: 9, fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: `${typeColor[r.type]}20`, color: typeColor[r.type] }}>{r.type}</span>
                </div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>({r.position.x.toFixed(1)}, {r.position.y.toFixed(1)}, {r.position.z.toFixed(1)}){r.distance > 0 && ` · ${r.distance}mm`}</div>
              </div>
            ))
          )}
        </div>

        {results.length > 0 && (
          <div style={{ padding: '8px 12px', borderTop: '1px solid var(--border-primary)', display: 'flex', gap: 8, flexShrink: 0 }}>
            <button className="btn btn-secondary btn-sm" style={{ flex: 1, fontSize: 11 }} onClick={handleExportBcf}><Download size={12} /> Export BCF</button>
            <button className="btn btn-secondary btn-sm" style={{ flex: 1, fontSize: 11 }} onClick={() => { setResults([]); setSelectedClash(null) }}>Xóa</button>
          </div>
        )}
      </div>
    </DraggablePanel>
  )
}
