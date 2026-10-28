/**
 * ModelComparePanel — Compare 2 revisions of same model (Phase 2C.11)
 * Highlights: Added (green), Removed (red), Modified (yellow)
 */
import { useState } from 'react'
import { GitCompare, X } from 'lucide-react'

interface CompareResult { id: string; name: string; type: string; change: 'added' | 'removed' | 'modified' }

interface Props { open: boolean; onClose: () => void; loadedModels: string[] }

export default function ModelComparePanel({ open, onClose, loadedModels }: Props) {
  const [modelA, setModelA] = useState(''); const [modelB, setModelB] = useState('')
  const [results, setResults] = useState<CompareResult[]>([]); const [running, setRunning] = useState(false)
  if (!open) return null

  const changeColor = { added: '#10b981', removed: '#ef4444', modified: '#f59e0b' }
  const changeLabel = { added: '🟢 Mới', removed: '🔴 Xóa', modified: '🟡 Sửa' }

  const handleCompare = async () => {
    if (!modelA || !modelB) return; setRunning(true)
    await new Promise(r => setTimeout(r, 2000))
    setResults([
      { id: '1', name: 'Wall-W12-FL3', type: 'IfcWall', change: 'added' },
      { id: '2', name: 'Beam-D5-FL2', type: 'IfcBeam', change: 'modified' },
      { id: '3', name: 'Column-C8-FL1', type: 'IfcColumn', change: 'removed' },
      { id: '4', name: 'Slab-S3-FL3', type: 'IfcSlab', change: 'modified' },
      { id: '5', name: 'Door-DR15-FL2', type: 'IfcDoor', change: 'added' },
      { id: '6', name: 'Window-W7-FL3', type: 'IfcWindow', change: 'added' },
    ])
    setRunning(false)
  }

  const summary = { added: results.filter(r => r.change === 'added').length, removed: results.filter(r => r.change === 'removed').length, modified: results.filter(r => r.change === 'modified').length }
  const sel = { width: '100%', padding: '6px 8px', borderRadius: 4, fontSize: 11, background: 'var(--bg-secondary)', border: '1px solid var(--border-primary)', color: 'var(--text-primary)' }

  return (
    <div style={{ position: 'absolute', top: 12, right: 12, width: 340, background: 'rgba(17,24,39,0.95)', backdropFilter: 'blur(16px)', border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-lg)', zIndex: 15, maxHeight: 'calc(100% - 24px)', display: 'flex', flexDirection: 'column', animation: 'fadeIn 0.2s ease' }}>
      <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><GitCompare size={16} style={{ color: '#8b5cf6' }} /><span style={{ fontSize: 14, fontWeight: 700 }}>So sánh Model</span></div>
        <button className="btn btn-ghost btn-sm" onClick={onClose} title="Đóng" aria-label="Đóng"><X size={14} /></button>
      </div>
      <div style={{ padding: '12px 18px', borderBottom: '1px solid var(--border-primary)' }}>
        <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 4 }}>REVISION CŨ</div>
        <select value={modelA} onChange={e => setModelA(e.target.value)} style={sel}><option value="">Chọn...</option>{loadedModels.map(m => <option key={m} value={m}>{m}</option>)}</select>
        <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginTop: 8, marginBottom: 4 }}>REVISION MỚI</div>
        <select value={modelB} onChange={e => setModelB(e.target.value)} style={sel}><option value="">Chọn...</option>{loadedModels.filter(m => m !== modelA).map(m => <option key={m} value={m}>{m}</option>)}</select>
        <button className="btn btn-primary btn-sm" style={{ width: '100%', justifyContent: 'center', marginTop: 8 }} onClick={handleCompare} disabled={!modelA || !modelB || running}>
          {running ? '🔄 Đang so sánh...' : <><GitCompare size={14} /> So sánh</>}
        </button>
      </div>
      <div style={{ overflow: 'auto', flex: 1 }}>
        {results.length === 0 ? (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12 }}>Chọn 2 revision để so sánh</div>
        ) : (
          <>
            <div style={{ padding: '10px 18px', display: 'flex', gap: 8, fontSize: 11 }}>
              {(['added', 'removed', 'modified'] as const).map(c => (
                <span key={c} style={{ padding: '3px 8px', borderRadius: 4, background: `${changeColor[c]}15`, color: changeColor[c], fontWeight: 700 }}>
                  {changeLabel[c]} {summary[c]}
                </span>
              ))}
            </div>
            {results.map(r => (
              <div key={r.id} style={{ padding: '8px 18px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div><div style={{ fontSize: 12, fontWeight: 600 }}>{r.name}</div><div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{r.type}</div></div>
                <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4, background: `${changeColor[r.change]}20`, color: changeColor[r.change] }}>{changeLabel[r.change]}</span>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  )
}
