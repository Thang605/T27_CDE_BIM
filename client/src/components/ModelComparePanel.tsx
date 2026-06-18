import { useState } from 'react'
import { GitCompare } from 'lucide-react'
import DraggablePanel from './DraggablePanel'

interface CompareResult { id: string; name: string; type: string; change: 'added' | 'removed' | 'modified' }

interface Props {
  open: boolean; onClose: () => void; loadedModels: string[]
  defaultPosition?: { x: number; y: number }
}

export default function ModelComparePanel({ open, onClose, loadedModels, defaultPosition }: Props) {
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

  const summary = {
    added: results.filter(r => r.change === 'added').length,
    removed: results.filter(r => r.change === 'removed').length,
    modified: results.filter(r => r.change === 'modified').length
  }
  const sel = { width: '100%', padding: '6px 8px', borderRadius: 4, fontSize: 11, background: 'var(--bg-secondary)', border: '1px solid var(--border-primary)', color: 'var(--text-primary)', outline: 'none' }

  return (
    <DraggablePanel
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <GitCompare size={16} style={{ color: '#8b5cf6' }} />
          <span style={{ fontSize: 13, fontWeight: 700 }}>So sánh Model</span>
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
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 4 }}>REVISION CŨ</div>
          <select value={modelA} onChange={e => setModelA(e.target.value)} style={sel}>
            <option value="">Chọn...</option>
            {loadedModels.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginTop: 8, marginBottom: 4 }}>REVISION MỚI</div>
          <select value={modelB} onChange={e => setModelB(e.target.value)} style={sel}>
            <option value="">Chọn...</option>
            {loadedModels.filter(m => m !== modelA).map(m => <option key={m} value={m}>{m}</option>)}
          </select>
          <button className="btn btn-primary btn-sm" style={{ width: '100%', justifyContent: 'center', marginTop: 8 }} onClick={handleCompare} disabled={!modelA || !modelB || running}>
            {running ? '🔄 Đang so sánh...' : <><GitCompare size={14} /> So sánh</>}
          </button>
        </div>

        <div style={{ overflow: 'auto', flex: 1, padding: 8 }}>
          {results.length === 0 ? (
            <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12 }}>
              Chọn 2 revision để so sánh
            </div>
          ) : (
            <>
              <div style={{ padding: '6px 8px', display: 'flex', gap: 8, fontSize: 11, borderBottom: '1px solid var(--border-secondary)', marginBottom: 8, flexWrap: 'wrap' }}>
                {(['added', 'removed', 'modified'] as const).map(c => (
                  <span key={c} style={{ padding: '3px 8px', borderRadius: 4, background: `${changeColor[c]}15`, color: changeColor[c], fontWeight: 700 }}>
                    {changeLabel[c]} {summary[c]}
                  </span>
                ))}
              </div>
              {results.map(r => (
                <div key={r.id} style={{
                  padding: '8px 10px',
                  borderBottom: '1px solid var(--border-secondary)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderRadius: 'var(--radius-sm)',
                  marginBottom: 4
                }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-hover)')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                >
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 600 }}>{r.name}</div>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{r.type}</div>
                  </div>
                  <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4, background: `${changeColor[r.change]}20`, color: changeColor[r.change] }}>
                    {changeLabel[r.change]}
                  </span>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </DraggablePanel>
  )
}
