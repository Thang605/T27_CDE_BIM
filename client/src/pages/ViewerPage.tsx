import { useState, useRef, useCallback } from 'react'
import { Box, Scissors, Ruler, Eye, EyeOff, MousePointer, RotateCcw, Maximize, Info, Upload, Camera, AlertTriangle } from 'lucide-react'
import { useViewer } from '../hooks/useViewer'

export default function ViewerPage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const { state, actions } = useViewer(containerRef)
  const [activeTool, setActiveTool] = useState('select')
  const [showProps, setShowProps] = useState(false)
  const [showLayers, setShowLayers] = useState(true)

  const handleFileUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    await actions.loadIfcFile(file)
  }, [actions])

  const handleToolClick = useCallback((toolId: string) => {
    setActiveTool(toolId)
    switch (toolId) {
      case 'clip-x': actions.toggleClipping('x'); break
      case 'clip-y': actions.toggleClipping('y'); break
      case 'clip-z': actions.toggleClipping('z'); break
      case 'reset': actions.resetView(); break
      case 'fit': actions.zoomToFit(); break
      case 'screenshot': {
        const img = actions.takeScreenshot()
        if (img) {
          const a = document.createElement('a')
          a.href = img
          a.download = `CDE-screenshot-${Date.now()}.png`
          a.click()
        }
        break
      }
    }
  }, [actions])

  const tools = [
    { id: 'select', icon: MousePointer, label: 'Chọn cấu kiện' },
    { id: 'clip-x', icon: Scissors, label: 'Cắt theo X' },
    { id: 'clip-y', icon: Scissors, label: 'Cắt theo Y' },
    { id: 'clip-z', icon: Scissors, label: 'Cắt theo Z' },
    { id: 'reset', icon: RotateCcw, label: 'Reset view' },
    { id: 'fit', icon: Maximize, label: 'Zoom vừa khung' },
    { id: 'screenshot', icon: Camera, label: 'Chụp màn hình' },
  ]

  return (
    <>
      <header className="topbar">
        <h1 className="topbar-title">
          <Box size={20} style={{ marginRight: 8, verticalAlign: 'middle' }} />
          BIM 3D Viewer
          {state.isLoading && <span style={{ fontSize: 13, color: 'var(--status-wip)', marginLeft: 12 }}>⏳ Đang tải mô hình...</span>}
          {state.loadedModels.length > 0 && (
            <span style={{ fontSize: 13, color: 'var(--color-success)', marginLeft: 12 }}>
              ✓ {state.loadedModels.length} model loaded
            </span>
          )}
        </h1>
        <div className="topbar-actions">
          <button className="btn btn-secondary btn-sm" onClick={() => actions.loadIfc('/small.ifc', 'Demo: Wall+Column+Slab')}>
            <Box size={14} /> Load mẫu
          </button>
          <label className="btn btn-primary btn-sm" style={{ cursor: 'pointer' }}>
            <Upload size={14} /> Load IFC
            <input type="file" accept=".ifc" onChange={handleFileUpload} style={{ display: 'none' }} />
          </label>
          <button className="btn btn-secondary btn-sm" onClick={() => setShowProps(!showProps)}>
            <Info size={14} /> Properties
          </button>
        </div>
      </header>

      <div className="viewer-container">
        {/* Actual 3D Canvas */}
        <div ref={containerRef} className="viewer-canvas" />

        {/* Empty state overlay - only shown when no models loaded */}
        {state.isReady && state.loadedModels.length === 0 && !state.isLoading && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
            pointerEvents: 'none', zIndex: 5,
          }}>
            <div style={{ textAlign: 'center', pointerEvents: 'auto' }}>
              <Box size={64} style={{ color: 'var(--color-primary)', opacity: 0.2, marginBottom: 16 }} />
              <div style={{ fontSize: 18, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>
                Chưa có mô hình
              </div>
              <div style={{ fontSize: 14, color: 'var(--text-muted)', marginBottom: 20, maxWidth: 360 }}>
                Bấm "Load IFC" hoặc kéo thả file .IFC vào đây để xem mô hình 3D
              </div>
              <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
                <Upload size={16} /> Chọn file IFC
                <input type="file" accept=".ifc" onChange={handleFileUpload} style={{ display: 'none' }} />
              </label>
              <div style={{ marginTop: 16, display: 'flex', gap: 8, justifyContent: 'center' }}>
                <span style={{ padding: '4px 12px', borderRadius: 100, background: 'rgba(59,130,246,0.15)', color: '#3b82f6', fontSize: 11, fontWeight: 600 }}>WebGL</span>
                <span style={{ padding: '4px 12px', borderRadius: 100, background: 'rgba(16,185,129,0.15)', color: '#10b981', fontSize: 11, fontWeight: 600 }}>IFC 4.0</span>
                <span style={{ padding: '4px 12px', borderRadius: 100, background: 'rgba(245,158,11,0.15)', color: '#f59e0b', fontSize: 11, fontWeight: 600 }}>@thatopen</span>
              </div>
            </div>
          </div>
        )}

        {/* Loading overlay */}
        {state.isLoading && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'rgba(0,0,0,0.5)', zIndex: 20,
          }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{
                width: 48, height: 48, border: '3px solid var(--border-primary)',
                borderTopColor: 'var(--color-primary)', borderRadius: '50%',
                animation: 'spin 1s linear infinite', margin: '0 auto 16px',
              }} />
              <div style={{ fontSize: 16, fontWeight: 600 }}>Đang tải mô hình IFC...</div>
              <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>Đang parse và render 3D</div>
            </div>
          </div>
        )}

        {/* Error */}
        {state.error && (
          <div style={{
            position: 'absolute', top: 16, left: '50%', transform: 'translateX(-50%)',
            padding: '10px 20px', background: 'rgba(239,68,68,0.9)', borderRadius: 'var(--radius-sm)',
            color: 'white', fontSize: 13, zIndex: 30, display: 'flex', alignItems: 'center', gap: 8,
          }}>
            <AlertTriangle size={16} /> {state.error}
          </div>
        )}

        {/* Toolbar */}
        <div className="viewer-toolbar">
          {tools.map(t => (
            <button
              key={t.id}
              className={activeTool === t.id ? 'active' : ''}
              onClick={() => handleToolClick(t.id)}
              title={t.label}
            >
              <t.icon size={18} />
            </button>
          ))}
        </div>

        {/* Model Layers */}
        {showLayers && state.loadedModels.length > 0 && (
          <div className="model-layers">
            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>
              Mô hình đã tải ({state.loadedModels.length})
            </div>
            {state.loadedModels.map((name, i) => (
              <div key={i} className="model-layer-item">
                <input type="checkbox" defaultChecked />
                <span className="layer-color" style={{ background: ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6'][i % 4] }} />
                <span style={{ fontSize: 13 }}>{name}</span>
              </div>
            ))}
          </div>
        )}

        {/* Properties Panel */}
        {showProps && (
          <div className="properties-panel animate-slideIn">
            <div className="properties-header">
              <span>🧱 Thuộc tính cấu kiện</span>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowProps(false)}>✕</button>
            </div>
            <div className="properties-body">
              {state.selectedElement ? (
                Object.entries(state.selectedElement).map(([k, v]) => (
                  <div key={k} className="prop-row">
                    <span className="prop-key">{k}</span>
                    <span className="prop-value">{String(v)}</span>
                  </div>
                ))
              ) : (
                <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: 20 }}>
                  Click vào một cấu kiện trong mô hình 3D để xem thuộc tính
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Status Bar Footer */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '6px 16px', background: 'var(--bg-card)', borderTop: '1px solid var(--border-primary)',
        fontSize: 11, color: 'var(--text-muted)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: state.isReady ? '#10b981' : '#f59e0b', display: 'inline-block', marginRight: 4 }} />
            {state.isReady ? 'WebGL Ready' : 'Initializing...'}
          </span>
          <span>📦 {state.loadedModels.length} model{state.loadedModels.length !== 1 ? 's' : ''}</span>
          {state.loadedModels.length > 0 && (
            <span style={{ color: '#10b981' }}>✓ Rendered</span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span>IFC 4.0</span>
          <span>web-ifc v0.0.77</span>
          <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>That Open Company</span>
        </div>
      </div>

      {/* Spinner animation */}
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </>
  )
}
