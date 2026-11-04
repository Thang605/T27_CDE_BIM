import { useState, useRef, useCallback, useEffect, useMemo } from 'react'
import { Box, Scissors, MousePointer, RotateCcw, Maximize, Info, Upload, Camera, AlertTriangle, Zap, Layers, RefreshCw, Database, MapPin, FolderOpen, List, Search, GitCompare, Type, Square, Circle, Cloud, ArrowUpRight, Edit3, Trash2, PenTool, Undo, Compass, Footprints, Eye, EyeOff } from 'lucide-react'
import { useViewer } from '../hooks/useViewer'
import ViewCube from '../components/ViewCube'
import { fragmentsApi, issuesApi } from '../services/api'
import { useSearchParams, useLocation } from 'react-router-dom'
import ViewerIssueDialog from '../components/ViewerIssueDialog'
import FolderUploadDialog from '../components/FolderUploadDialog'
import ElementExplorer from '../components/ElementExplorer'
import DraggablePanel from '../components/DraggablePanel'
import ClashPanel from '../components/ClashPanel'
import SearchBar from '../components/SearchBar'
import ModelComparePanel from '../components/ModelComparePanel'
import CanvasMarkupOverlay, { type CanvasMarkupRef } from '../components/CanvasMarkupOverlay'

interface FragmentDoc {
  id: string
  nameCode: string
  discipline: string
  fileName: string
  fileSize: number
  revision: string
  status: string
  isFragReady: boolean
  fragFileId: string
  uploader: { name: string }
  project: { name: string; code: string }
}

const DISCIPLINE_COLORS: Record<string, string> = {
  ARC: '#3b82f6', STR: '#10b981', MEP: '#f59e0b', ELE: '#8b5cf6',
  PLB: '#06b6d4', FPR: '#ef4444', LDS: '#84cc16', CIV: '#a855f7', GEN: '#6b7280',
}

export default function ViewerPage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const { state, actions, componentsRef, worldRef } = useViewer(containerRef)
  const [activeTool, setActiveTool] = useState('select')
  const [showProps, setShowProps] = useState(false)
  const [showModelPanel, setShowModelPanel] = useState(false)
  const [hiddenModels, setHiddenModels] = useState<Set<string>>(new Set())
  const [searchParams] = useSearchParams()
  const location = useLocation()

  const markupRef = useRef<CanvasMarkupRef>(null)
  const restoredIssueIdRef = useRef<string | null>(null)

  // Issue creation from viewer
  const [showIssueDialog, setShowIssueDialog] = useState(false)
  const [issueScreenshot, setIssueScreenshot] = useState<string | null>(null)
  const [issueCameraPos, setIssueCameraPos] = useState<any>(null)
  const [issueToast, setIssueToast] = useState<string | null>(null)

  // Folder upload
  const [showFolderUpload, setShowFolderUpload] = useState(false)

  // Element Explorer
  const [showElementExplorer, setShowElementExplorer] = useState(false)
  const [selectedIfcElement, setSelectedIfcElement] = useState<any | null>(null)
  const [ifcProps, setIfcProps] = useState<any[]>([])

  // Performance Optimization: O(1) lookup for IFC properties
  // Resolves O(N^2) rendering bottlenecks on large IFC models
  const ifcPropsMap = useMemo(() => {
    const map = new Map<number, any>()
    if (ifcProps && Array.isArray(ifcProps)) {
      for (const el of ifcProps) {
        if (el.expressID !== undefined) {
          map.set(el.expressID, el)
        }
      }
    }
    return map
  }, [ifcProps])

  useEffect(() => {
    fetch('/ifc_properties.json')
      .then(res => res.json())
      .then(data => {
        setIfcProps(data)
        console.log('Loaded IFC properties in ViewerPage:', data.length)
      })
      .catch(err => console.warn('Could not load ifc_properties.json in ViewerPage:', err))
  }, [])

  // Synchronize canvas selection with parsed IFC properties
  useEffect(() => {
    if (!state.selectedElement) {
      setSelectedIfcElement(null)
      return
    }
    const expressID = state.selectedElement['Express ID']
    if (expressID !== undefined) {
      const element = ifcPropsMap.get(expressID)
      if (element) {
        setSelectedIfcElement(element)
      } else {
        setSelectedIfcElement(null)
      }
    } else {
      setSelectedIfcElement(null)
    }
  }, [state.selectedElement, ifcPropsMap])

  // Phase 2C panels
  const [showClash, setShowClash] = useState(false)
  const [showSearch, setShowSearch] = useState(false)
  const [showCompare, setShowCompare] = useState(false)

  // Server fragments
  const [availableModels, setAvailableModels] = useState<FragmentDoc[]>([])
  const [loadingModels, setLoadingModels] = useState(false)

  // Fetch available fragments from server
  const fetchModels = useCallback(async () => {
    setLoadingModels(true)
    try {
      const activeProjectId = localStorage.getItem('activeProjectId') || undefined;
      const data = await fragmentsApi.listWithDocuments(activeProjectId);
      setAvailableModels(data.documents || [])
    } catch (err) {
      console.warn('Could not fetch fragments:', err)
      setAvailableModels([])
    }
    setLoadingModels(false)
  }, [])

  // Dynamically calculate default positions to prevent overlap
  const defaultPositions = useMemo(() => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1200
    // On screen widths <= 768px, the sidebar is hidden (margin-left: 0)
    const sidebarWidth = w <= 768 ? 0 : 260
    const containerWidth = w - sidebarWidth
    return {
      elementExplorer: { x: containerWidth - 340 - 16, y: 16 },
      modelSelector: { x: containerWidth - 320 - 16, y: 16 },
      properties: { x: containerWidth - 340 - 16, y: 16 },
      clash: { x: containerWidth - 340 - 16, y: 100 },
      search: { x: 68, y: 16 },
      compare: { x: containerWidth - 340 - 16, y: 16 },
    }
  }, [state.isReady])

  useEffect(() => {
    const token = localStorage.getItem('accessToken')
    if (token && token !== 'demo-token') {
      fetchModels()
    }
  }, [fetchModels])

  // Trigger window resize event when the viewer tab becomes active to ensure Three.js canvas sizes correctly
  useEffect(() => {
    if (location.pathname === '/viewer') {
      const timer = setTimeout(() => {
        window.dispatchEvent(new Event('resize'));
        console.log('🔄 Triggered window resize for keep-alive 3D canvas');
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [location.pathname]);

  // Auto-load model from URL params (from Documents page "Xem 3D" button)
  useEffect(() => {
    if (!state.isReady || state.isLoading) return;

    // Case 1: Fragment ready → load from fragment URL
    const modelName = searchParams.get('model');
    if (modelName && !state.loadedModels.includes(modelName)) {
      const fragUrl = fragmentsApi.getUrl(modelName);
      actions.loadFragmentFromUrl(fragUrl, modelName);
      return;
    }

    // Case 2: Direct IFC load from Documents page → download & load
    const docId = searchParams.get('doc');
    const docName = searchParams.get('name') || 'IFC Model';
    if (docId && !state.loadedModels.includes(docName)) {
      (async () => {
        try {
          const token = localStorage.getItem('accessToken');
          const response = await fetch(`/api/documents/${docId}/file`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!response.ok) throw new Error(`Download failed: ${response.status}`);
          const buffer = await response.arrayBuffer();
          const file = new File([buffer], `${docName}.ifc`, { type: 'application/x-step' });
          await actions.loadIfcFile(file);
        } catch (err: any) {
          console.error('Failed to load IFC from server:', err);
        }
      })();
    }
  }, [searchParams, state.isReady, state.loadedModels, actions]);

  // Load viewpoint from issueId query param
  useEffect(() => {
    const issueId = searchParams.get('issueId')
    if (!issueId) {
      restoredIssueIdRef.current = null
      return
    }
    if (!state.isReady || state.isLoading) return
    if (restoredIssueIdRef.current === issueId) return

    issuesApi.get(issueId)
      .then(issue => {
        if (issue && typeof issue.cameraX === 'number' && typeof issue.cameraY === 'number') {
          actions.setCameraPosition({
            x: issue.cameraX,
            y: issue.cameraY,
            z: issue.cameraZ ?? 0,
            tx: issue.targetX ?? 0,
            ty: issue.targetY ?? 0,
            tz: issue.targetZ ?? 0,
          })
          restoredIssueIdRef.current = issueId
          console.log('🎥 Restored camera viewpoint from issue:', issueId)
        }
      })
      .catch(err => {
        console.warn('Failed to load issue camera position:', err)
      })
  }, [searchParams, state.isReady, state.isLoading, actions])

  const handleFileUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    await actions.loadIfcFile(file)
  }, [actions])

  const handleLoadFragment = useCallback(async (doc: FragmentDoc) => {
    if (doc.isFragReady) {
      // Fast path: load pre-converted fragment
      const fragUrl = fragmentsApi.getUrl(doc.nameCode)
      await actions.loadFragmentFromUrl(fragUrl, doc.nameCode)
    } else {
      // Slow path: download and load IFC directly
      try {
        const token = localStorage.getItem('accessToken')
        const response = await fetch(`/api/documents/${doc.id}/file`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (!response.ok) throw new Error(`Download failed: ${response.status}`)
        const buffer = await response.arrayBuffer()
        const file = new File([buffer], `${doc.nameCode}.ifc`, { type: 'application/x-step' })
        await actions.loadIfcFile(file)
      } catch (err: any) {
        console.error('Failed to load IFC from server:', err)
      }
    }
  }, [actions])

  // Load all available models sequentially
  const handleLoadAll = useCallback(async () => {
    const unloaded = availableModels.filter(doc => !state.loadedModels.includes(doc.nameCode))
    for (const doc of unloaded) {
      await handleLoadFragment(doc)
    }
  }, [availableModels, state.loadedModels, handleLoadFragment])

  const getMergedScreenshot = useCallback((): Promise<string | null> => {
    return new Promise((resolve) => {
      const screenshot = actions.takeScreenshot()
      if (!screenshot) {
        resolve(null)
        return
      }

      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => {
        try {
          const tempCanvas = document.createElement('canvas')
          tempCanvas.width = img.width
          tempCanvas.height = img.height
          const tempCtx = tempCanvas.getContext('2d')
          if (!tempCtx) {
            resolve(screenshot)
            return
          }

          // Draw WebGL screenshot
          tempCtx.drawImage(img, 0, 0)

          // Draw markup canvas if exists
          const markupCanvas = markupRef.current?.getCanvas()
          if (markupCanvas) {
            tempCtx.drawImage(markupCanvas, 0, 0, img.width, img.height)
          }

          resolve(tempCanvas.toDataURL('image/png'))
        } catch (e) {
          console.error('Failed to merge screenshot:', e)
          resolve(screenshot)
        }
      }
      img.onerror = () => {
        resolve(screenshot)
      }
      img.src = screenshot
    })
  }, [actions])

  // Manual issue creation button
  const handleCreateIssue = useCallback(async () => {
    const screenshot = await getMergedScreenshot()
    const camPos = actions.getCameraPosition()
    setIssueScreenshot(screenshot)
    setIssueCameraPos(camPos)
    setShowIssueDialog(true)
  }, [actions, getMergedScreenshot])

  // Handle double-click on canvas → create issue
  const handleCanvasDoubleClick = useCallback(async () => {
    if (state.loadedModels.length === 0) return
    if (state.navigationMode === 'FirstPerson') return
    const screenshot = await getMergedScreenshot()
    const camPos = actions.getCameraPosition()
    setIssueScreenshot(screenshot)
    setIssueCameraPos(camPos)
    setShowIssueDialog(true)
  }, [actions, state.loadedModels, state.navigationMode, getMergedScreenshot])

  const handleToolClick = useCallback((toolId: string) => {
    if (!['clear-drawings', 'undo-drawing', 'reset', 'fit', 'screenshot'].includes(toolId)) {
      setActiveTool(toolId)
    }
    switch (toolId) {
      case 'clip-x': actions.toggleClipping('x'); break
      case 'clip-y': actions.toggleClipping('y'); break
      case 'clip-z': actions.toggleClipping('z'); break
      case 'issue': handleCreateIssue(); break
      case 'search': {
        setShowSearch(prev => {
          const next = !prev
          if (next) {
            setShowClash(false)
            setShowCompare(false)
            setShowModelPanel(false)
            setShowProps(false)
            setShowElementExplorer(false)
          }
          return next
        })
        break
      }
      case 'clash': {
        setShowClash(prev => {
          const next = !prev
          if (next) {
            setShowSearch(false)
            setShowCompare(false)
            setShowModelPanel(false)
            setShowProps(false)
            setShowElementExplorer(false)
          }
          return next
        })
        break
      }
      case 'compare': {
        setShowCompare(prev => {
          const next = !prev
          if (next) {
            setShowSearch(false)
            setShowClash(false)
            setShowModelPanel(false)
            setShowProps(false)
            setShowElementExplorer(false)
          }
          return next
        })
        break
      }
      case 'reset': actions.resetView(); break
      case 'fit': actions.zoomToFit(); break
      case 'undo-drawing': markupRef.current?.undo(); break
      case 'clear-drawings': markupRef.current?.clear(); break
      case 'screenshot': {
        getMergedScreenshot().then(img => {
          if (img) {
            const a = document.createElement('a')
            a.href = img
            a.download = `CDE-screenshot-${Date.now()}.png`
            a.click()
          }
        })
        break
      }
    }
  }, [actions, handleCreateIssue, getMergedScreenshot])

  const tools = [
    { id: 'select', icon: MousePointer, label: 'Chọn cấu kiện' },
    { id: 'freehand', icon: PenTool, label: 'Vẽ tự do (Freehand)' },
    { id: 'arrow', icon: ArrowUpRight, label: 'Vẽ mũi tên' },
    { id: 'rectangle', icon: Square, label: 'Vẽ hình chữ nhật' },
    { id: 'circle', icon: Circle, label: 'Vẽ hình tròn' },
    { id: 'cloud', icon: Cloud, label: 'Vẽ revision cloud' },
    { id: 'text', icon: Type, label: 'Viết chữ' },
    { id: 'undo-drawing', icon: Undo, label: 'Hoàn tác hình vẽ (Undo)' },
    { id: 'clear-drawings', icon: Trash2, label: 'Xóa tất cả hình vẽ' },
    { id: 'clip-x', icon: Scissors, label: 'Cắt theo X' },
    { id: 'clip-y', icon: Scissors, label: 'Cắt theo Y' },
    { id: 'clip-z', icon: Scissors, label: 'Cắt theo Z' },
    { id: 'issue', icon: MapPin, label: 'Tạo Issue tại đây' },
    { id: 'search', icon: Search, label: 'Tìm cấu kiện' },
    { id: 'clash', icon: Zap, label: 'Clash Detection' },
    { id: 'compare', icon: GitCompare, label: 'So sánh Model' },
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
          {state.isLoading && <span style={{ fontSize: 13, color: 'var(--status-wip)', marginLeft: 12 }}>⏳ {state.loadProgress || 'Đang tải...'}</span>}
          {state.loadedModels.length > 0 && (
            <span style={{ fontSize: 13, color: 'var(--color-success)', marginLeft: 12 }}>
              ✓ {state.loadedModels.length} model loaded
            </span>
          )}
        </h1>
        <div className="topbar-actions">
          <button 
            className={`btn btn-sm ${state.navigationMode === 'FirstPerson' ? 'btn-primary animate-pulse' : 'btn-secondary'}`}
            onClick={() => {
              const nextMode = state.navigationMode === 'FirstPerson' ? 'Orbit' : 'FirstPerson';
              actions.setNavigationMode(nextMode);
            }}
            title="Chế độ đi bộ (First-Person Walk Mode)"
          >
            <Footprints size={14} /> {state.navigationMode === 'FirstPerson' ? 'Walk Mode' : 'Orbit Mode'}
          </button>
          <button 
            className="btn btn-secondary btn-sm"
            onClick={actions.toggleProjection}
            title="Đổi phép chiếu Perspective/Orthographic"
          >
            <Compass size={14} /> {state.projectionMode === 'Orthographic' ? '2D (Ortho)' : '3D (Persp)'}
          </button>
          <button 
            className="btn btn-secondary btn-sm"
            onClick={actions.zoomToFit}
            title="Khôi phục khung nhìn ban đầu (Zoom to Fit)"
          >
            <RotateCcw size={14} /> Khôi phục view
          </button>
          <button
            className={`btn btn-sm ${showModelPanel ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              setShowModelPanel(prev => {
                const next = !prev
                if (next) {
                  setShowProps(false)
                  setShowElementExplorer(false)
                  setShowClash(false)
                  setShowSearch(false)
                  setShowCompare(false)
                }
                return next
              })
            }}
            title="Models Panel"
          >
            <Layers size={14} /> Models
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => actions.loadIfc('/small.ifc', 'Demo: Wall+Column+Slab')}>
            <Box size={14} /> Load mẫu
          </button>
          <label className="btn btn-primary btn-sm" style={{ cursor: 'pointer' }}>
            <Upload size={14} /> Load IFC
            <input type="file" accept=".ifc" onChange={handleFileUpload} style={{ display: 'none' }} />
          </label>
          <button className="btn btn-secondary btn-sm" onClick={() => setShowFolderUpload(true)} title="Upload thư mục chứa nhiều file IFC">
            <FolderOpen size={14} /> Load thư mục
          </button>
          <button
            className={`btn btn-sm ${showProps ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              setShowProps(prev => {
                const next = !prev
                if (next) {
                  setShowModelPanel(false)
                  setShowElementExplorer(false)
                  setShowClash(false)
                  setShowSearch(false)
                  setShowCompare(false)
                }
                return next
              })
            }}
          >
            <Info size={14} /> Properties
          </button>
          <button
            className={`btn btn-sm ${showElementExplorer ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              setShowElementExplorer(prev => {
                const next = !prev
                if (next) {
                  setShowModelPanel(false)
                  setShowProps(false)
                  setShowClash(false)
                  setShowSearch(false)
                  setShowCompare(false)
                }
                return next
              })
            }}
            title="Danh sách đối tượng IFC"
          >
            <List size={14} /> Đối tượng
          </button>
        </div>
      </header>

      <div className="viewer-container">
        {/* Actual 3D Canvas - double-click to create issue */}
        <div ref={containerRef} className="viewer-canvas" onDoubleClick={handleCanvasDoubleClick} />

        <CanvasMarkupOverlay
          ref={markupRef}
          tool={activeTool}
        />

        <ViewCube 
          world={worldRef.current}
          onAlign={actions.alignCamera}
        />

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
                {availableModels.length > 0
                  ? `Có ${availableModels.length} mô hình đã convert sẵn. Mở panel "Models" để chọn tải.`
                  : 'Bấm "Load IFC" hoặc kéo thả file .IFC vào đây để xem mô hình 3D'
                }
              </div>
              {availableModels.length > 0 ? (
                <button className="btn btn-primary" onClick={() => setShowModelPanel(true)}>
                  <Zap size={16} /> Chọn mô hình ({availableModels.length})
                </button>
              ) : (
                <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
                  <Upload size={16} /> Chọn file IFC
                  <input type="file" accept=".ifc" onChange={handleFileUpload} style={{ display: 'none' }} />
                </label>
              )}
              <div style={{ marginTop: 16, display: 'flex', gap: 8, justifyContent: 'center' }}>
                <span style={{ padding: '4px 12px', borderRadius: 100, background: 'rgba(59,130,246,0.15)', color: '#3b82f6', fontSize: 11, fontWeight: 600 }}>WebGL</span>
                <span style={{ padding: '4px 12px', borderRadius: 100, background: 'rgba(16,185,129,0.15)', color: '#10b981', fontSize: 11, fontWeight: 600 }}>IFC 4.0</span>
                <span style={{ padding: '4px 12px', borderRadius: 100, background: 'rgba(245,158,11,0.15)', color: '#f59e0b', fontSize: 11, fontWeight: 600 }}>Fragment x50</span>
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
              <div style={{ fontSize: 16, fontWeight: 600 }}>{state.loadProgress || 'Đang tải mô hình...'}</div>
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
            maxWidth: 500,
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

        {/* Model Selector Panel (Server Fragments) */}
        {showModelPanel && (
          <DraggablePanel
            title={
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Layers size={16} style={{ color: 'var(--color-primary)' }} />
                <span style={{ fontSize: 14, fontWeight: 700 }}>Mô hình 3D</span>
                {availableModels.length > 0 && (
                  <span style={{
                    fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 10,
                    background: 'var(--color-primary-light)', color: 'var(--color-primary)',
                  }}>{availableModels.length}</span>
                )}
              </div>
            }
            open={showModelPanel}
            onClose={() => setShowModelPanel(false)}
            defaultPosition={defaultPositions.modelSelector}
            width={320}
            zIndex={15}
          >
            {/* Custom refresh and load all buttons in body top bar */}
            <div style={{
              padding: '6px 12px', borderBottom: '1px solid var(--border-primary)',
              display: 'flex', justifyContent: 'flex-end', gap: 6, background: 'rgba(255,255,255,0.01)'
            }}>
              {availableModels.filter(d => !state.loadedModels.includes(d.nameCode)).length > 0 && (
                <button className="btn btn-primary btn-sm" style={{ fontSize: 10, padding: '4px 8px', height: 24 }}
                  onClick={handleLoadAll} disabled={state.isLoading}
                  title="Load tất cả mô hình chưa tải">
                  <Zap size={10} /> Tất cả
                </button>
              )}
              <button className="btn btn-ghost btn-sm" style={{ padding: 4, height: 24, width: 24 }} onClick={fetchModels} title="Refresh">
                <RefreshCw size={12} />
              </button>
            </div>

            {/* Panel Body */}
            <div style={{ overflow: 'auto', flex: 1, padding: 8, maxHeight: '350px' }}>
              {/* Loaded Models */}
              {state.loadedModels.length > 0 && (
                <div style={{ marginBottom: 12 }}>
                  <div style={{
                    fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase',
                    letterSpacing: 1, padding: '4px 8px', marginBottom: 4,
                  }}>
                    ✅ Đã tải ({state.loadedModels.length})
                  </div>
                  {state.loadedModels.map((name, i) => (
                    <div key={i} style={{
                      display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px',
                      borderRadius: 'var(--radius-sm)', background: 'rgba(16,185,129,0.08)',
                      marginBottom: 4,
                    }}>
                      <span style={{
                        width: 8, height: 8, borderRadius: 2, flexShrink: 0,
                        background: ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6'][i % 4],
                      }} />
                      <span style={{ fontSize: 12, fontWeight: 600, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', opacity: hiddenModels.has(name) ? 0.5 : 1 }}>
                        {name}
                      </span>
                      <button
                        className="btn btn-ghost btn-sm"
                        style={{ padding: '2px 4px', height: 'auto', display: 'flex', alignItems: 'center' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          const isHidden = hiddenModels.has(name);
                          const nextHidden = new Set(hiddenModels);
                          if (isHidden) {
                            nextHidden.delete(name);
                          } else {
                            nextHidden.add(name);
                          }
                          setHiddenModels(nextHidden);
                          actions.setModelVisibility(name, isHidden); // visible = !isHidden (which is currently isHidden)
                        }}
                        title={hiddenModels.has(name) ? "Hiện mô hình" : "Ẩn mô hình"}
                      >
                        {hiddenModels.has(name) ? <EyeOff size={14} style={{ color: 'var(--text-muted)' }} /> : <Eye size={14} style={{ color: 'var(--color-primary)' }} />}
                      </button>
                      <span style={{
                        fontSize: 9, padding: '2px 6px', borderRadius: 4,
                        background: hiddenModels.has(name) ? 'rgba(255,255,255,0.05)' : 'rgba(16,185,129,0.2)',
                        color: hiddenModels.has(name) ? 'var(--text-muted)' : '#10b981',
                        fontWeight: 700,
                      }}>{hiddenModels.has(name) ? "HIDDEN" : "LOADED"}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Available Server Models */}
              {loadingModels ? (
                <div style={{ textAlign: 'center', padding: 20, color: 'var(--text-muted)', fontSize: 13 }}>
                  <RefreshCw size={16} style={{ animation: 'spin 1s linear infinite', marginBottom: 8 }} />
                  <div>Đang tải danh sách...</div>
                </div>
              ) : availableModels.length > 0 ? (
                <>
                  <div style={{
                    fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase',
                    letterSpacing: 1, padding: '4px 8px', marginBottom: 4,
                  }}>
                    <Database size={10} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                    Server ({availableModels.length})
                  </div>
                  {availableModels.map(doc => {
                    const isLoaded = state.loadedModels.includes(doc.nameCode)
                    return (
                      <div key={doc.id} style={{
                        display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px',
                        borderRadius: 'var(--radius-sm)', marginBottom: 4,
                        background: isLoaded ? 'rgba(16,185,129,0.05)' : 'var(--bg-glass)',
                        border: '1px solid var(--border-secondary)',
                        cursor: isLoaded ? 'default' : 'pointer',
                        opacity: isLoaded ? 0.6 : 1,
                        transition: 'all 0.15s ease',
                      }}
                        onMouseEnter={e => { if (!isLoaded) e.currentTarget.style.borderColor = DISCIPLINE_COLORS[doc.discipline] || '#666' }}
                        onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border-secondary)' }}
                      >
                        <span style={{
                          width: 10, height: 10, borderRadius: 2, flexShrink: 0,
                          background: DISCIPLINE_COLORS[doc.discipline] || '#666',
                        }} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{
                            fontSize: 11, fontWeight: 700, fontFamily: 'monospace',
                            color: 'var(--text-accent)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                          }}>
                            {doc.nameCode}
                          </div>
                          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 1 }}>
                            {doc.discipline} · {doc.revision} · {doc.fileSize ? `${(doc.fileSize / 1024 / 1024).toFixed(0)} MB` : ''}
                          </div>
                        </div>
                        {isLoaded ? (
                          <span style={{
                            fontSize: 9, padding: '2px 6px', borderRadius: 4,
                            background: 'rgba(16,185,129,0.2)', color: '#10b981', fontWeight: 700,
                          }}>✓</span>
                        ) : (
                          <button
                            className="btn btn-primary btn-sm"
                            style={{ fontSize: 10, padding: '4px 10px', height: 24, flexShrink: 0 }}
                            onClick={(e) => { e.stopPropagation(); handleLoadFragment(doc) }}
                            disabled={state.isLoading}
                            title="Load mô hình IFC"
                          >
                            <Box size={10} /> Load
                          </button>
                        )}
                      </div>
                    )
                  })}
                </>
              ) : (
                <div style={{ textAlign: 'center', padding: 20, color: 'var(--text-muted)', fontSize: 12 }}>
                  <Box size={24} style={{ opacity: 0.3, margin: '0 auto 8px' }} />
                  <div>Chưa có mô hình fragment trên server</div>
                  <div style={{ fontSize: 11, marginTop: 4 }}>Upload file .IFC qua trang Documents</div>
                </div>
              )}
            </div>

            {/* Panel Footer */}
            <div style={{
              padding: '8px 12px', borderTop: '1px solid var(--border-primary)',
              display: 'flex', gap: 4,
            }}>
              <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer', flex: 1, fontSize: 11 }}>
                <Upload size={12} /> Load từ file
                <input type="file" accept=".ifc" onChange={handleFileUpload} style={{ display: 'none' }} />
              </label>
              <button className="btn btn-secondary btn-sm" style={{ flex: 1, fontSize: 11 }} onClick={() => setShowFolderUpload(true)}>
                <FolderOpen size={12} /> Load thư mục
              </button>
            </div>
          </DraggablePanel>
        )}

        {/* Properties Panel */}
        {showProps && (
          <DraggablePanel
            title={<span>🧱 Thuộc tính cấu kiện</span>}
            open={showProps}
            onClose={() => setShowProps(false)}
            defaultPosition={defaultPositions.properties}
            width={340}
            zIndex={14}
          >
            <div className="properties-body" style={{ maxHeight: 'calc(100vh - 180px)', overflow: 'auto', padding: '12px 16px' }}>
              {selectedIfcElement ? (
                <div>
                  <div className="prop-row" style={{ fontWeight: 'bold', borderBottom: '1px solid var(--border-primary)', paddingBottom: 6, marginBottom: 8 }}>
                    <span className="prop-key">Loại đối tượng</span>
                    <span className="prop-value" style={{ color: 'var(--color-primary)' }}>{selectedIfcElement.type}</span>
                  </div>
                  <div className="prop-row" style={{ fontWeight: 'bold', borderBottom: '1px solid var(--border-primary)', paddingBottom: 6, marginBottom: 8 }}>
                    <span className="prop-key">Express ID</span>
                    <span className="prop-value" style={{ color: 'var(--text-accent)' }}>#{selectedIfcElement.expressID}</span>
                  </div>
                  {selectedIfcElement.psets && selectedIfcElement.psets.length > 0 ? (
                    selectedIfcElement.psets
                      .filter((pset: any) => {
                        const nameLower = pset.name.trim().toLowerCase();
                        return !nameLower.includes('corridor model information') &&
                               !nameLower.includes('corridor shape information') &&
                               !nameLower.includes('corridor identity');
                      })
                      .map((pset: any, pidx: number) => (
                        <div key={pidx} style={{
                          marginTop: 10, background: 'rgba(255,255,255,0.02)',
                          padding: 8, borderRadius: 4, border: '1px solid var(--border-secondary)'
                        }}>
                          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--color-primary)', textTransform: 'uppercase', marginBottom: 6 }}>
                            {pset.name}
                          </div>
                          {pset.properties.map((prop: any, prIdx: number) => (
                            <div key={prIdx} className="prop-row" style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', fontSize: 11 }}>
                              <span className="prop-key" style={{ color: 'var(--text-muted)' }}>{prop.name}</span>
                              <span className="prop-value" style={{ fontWeight: 500 }}>{prop.value !== null ? String(prop.value) : '—'}</span>
                            </div>
                          ))}
                        </div>
                      ))
                  ) : (
                    <p style={{ fontSize: 12, color: 'var(--text-muted)', fontStyle: 'italic', padding: 8 }}>
                      Không có thuộc tính mở rộng (Property Sets).
                    </p>
                  )}
                </div>
              ) : state.selectedElement ? (
                Object.entries(state.selectedElement).map(([k, v]) => (
                  <div key={k} className="prop-row">
                    <span className="prop-key">{k}</span>
                    <span className="prop-value">{String(v)}</span>
                  </div>
                ))
              ) : (
                <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: 20 }}>
                  Chọn một cấu kiện trong danh sách hoặc click 3D để xem thuộc tính
                </p>
              )}
            </div>
          </DraggablePanel>
        )}

        {/* Element Explorer */}
        <ElementExplorer
          components={componentsRef.current}
          world={worldRef.current}
          open={showElementExplorer}
          onClose={() => setShowElementExplorer(false)}
          onSelectElement={setSelectedIfcElement}
          defaultPosition={defaultPositions.elementExplorer}
          ifcProps={ifcProps}
          actions={actions}
        />

        {/* Phase 2C: Clash Detection Panel */}
        <ClashPanel
          open={showClash}
          onClose={() => setShowClash(false)}
          loadedModels={state.loadedModels}
        />

        {/* Phase 2C: IFC Search Bar */}
        <SearchBar
          open={showSearch}
          onClose={() => setShowSearch(false)}
        />

        {/* Phase 2C: Model Comparison */}
        <ModelComparePanel
          open={showCompare}
          onClose={() => setShowCompare(false)}
          loadedModels={state.loadedModels}
        />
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
          {availableModels.length > 0 && (
            <span style={{ color: '#3b82f6' }}>
              <Database size={10} style={{ marginRight: 2, verticalAlign: 'middle' }} />
              {availableModels.length} fragments on server
            </span>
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

      {/* Issue Creation Dialog */}
      <ViewerIssueDialog
        open={showIssueDialog}
        onClose={() => setShowIssueDialog(false)}
        screenshot={issueScreenshot}
        cameraPosition={issueCameraPos}
        onCreated={() => {
          setIssueToast('✅ Issue đã tạo thành công với screenshot + camera position!')
          setTimeout(() => setIssueToast(null), 4000)
        }}
      />

      {/* Folder Upload Dialog */}
      <FolderUploadDialog
        open={showFolderUpload}
        onClose={() => setShowFolderUpload(false)}
        onUploaded={() => {
          fetchModels()
          setIssueToast('✅ Upload thư mục hoàn tất!')
          setTimeout(() => setIssueToast(null), 4000)
        }}
      />



      {/* Issue Toast */}
      {issueToast && (
        <div style={{
          position: 'fixed', bottom: 24, right: 24, zIndex: 200,
          padding: '12px 20px', borderRadius: 'var(--radius-md)',
          background: 'rgba(16,185,129,0.95)', color: 'white',
          fontSize: 14, fontWeight: 600, boxShadow: 'var(--shadow-lg)',
          animation: 'fadeIn 0.3s ease',
        }}>
          {issueToast}
        </div>
      )}
    </>
  )
}
