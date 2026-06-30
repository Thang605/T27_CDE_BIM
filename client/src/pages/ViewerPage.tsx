import { useState, useRef, useCallback, useEffect, useMemo } from 'react'
import { Box, Scissors, MousePointer, RotateCcw, Maximize, Info, Upload, Camera, AlertTriangle, Zap, Layers, RefreshCw, Database, MapPin, FolderOpen, List, Search, GitCompare, Type, Square, Circle, Cloud, ArrowUpRight, Edit3, Trash2, PenTool, Undo, Compass, Footprints, Eye, EyeOff, Play, Pause, Plus, Video } from 'lucide-react'
import { useViewer } from '../hooks/useViewer'
import ViewCube from '../components/ViewCube'
import { fragmentsApi, issuesApi, documentsApi, projectsApi } from '../services/api'
import { useSearchParams, useLocation } from 'react-router-dom'
import ViewerIssueDialog from '../components/ViewerIssueDialog'
import FolderUploadDialog from '../components/FolderUploadDialog'
import ElementExplorer from '../components/ElementExplorer'
import DraggablePanel from '../components/DraggablePanel'
import ClashPanel from '../components/ClashPanel'
import SearchBar from '../components/SearchBar'
import ModelComparePanel from '../components/ModelComparePanel'
import CanvasMarkupOverlay, { type CanvasMarkupRef } from '../components/CanvasMarkupOverlay'
import { findBestProjection } from '../utils/geo'
import AttributeGridPanel from '../components/AttributeGridPanel'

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
  const user = JSON.parse(localStorage.getItem('user') || '{"name":"Demo User","role":"BIM_MANAGER"}')
  const isManager = user.role === 'ADMIN' || user.role === 'BIM_MANAGER'

  const [activeTool, setActiveTool] = useState('select')
  const [showProps, setShowProps] = useState(false)
  const [showModelPanel, setShowModelPanel] = useState(false)
  const [showMapPanel, setShowMapPanel] = useState(false)
  const [projectDetails, setProjectDetails] = useState<any | null>(null)
  const [isSettingsLoaded, setIsSettingsLoaded] = useState(false)
  const [labelPos, setLabelPos] = useState<{ x: number; y: number; visible: boolean } | null>(null)
  const [showTourPanel, setShowTourPanel] = useState(false)
  const [tourKeyframes, setTourKeyframes] = useState<any[]>([])
  const [isPlayingTour, setIsPlayingTour] = useState(false)
  const [currentKeyframeIndex, setCurrentKeyframeIndex] = useState(-1)
  const [hiddenModels, setHiddenModels] = useState<Set<string>>(new Set())
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const activeProjectId = localStorage.getItem('activeProjectId')

  const closeAllPanels = useCallback((exclude?: 'search' | 'clash' | 'compare' | 'models' | 'props' | 'explorer' | 'map' | 'tour' | 'grid') => {
    if (exclude !== 'search') setShowSearch(false)
    if (exclude !== 'clash') setShowClash(false)
    if (exclude !== 'compare') setShowCompare(false)
    if (exclude !== 'models') setShowModelPanel(false)
    if (exclude !== 'props') setShowProps(false)
    if (exclude !== 'explorer') setShowElementExplorer(false)
    if (exclude !== 'map') setShowMapPanel(false)
    if (exclude !== 'tour') setShowTourPanel(false)
    if (exclude !== 'grid') setShowGrid(false)
  }, [])


  const handleDeleteServerModel = async (docId: string, nameCode: string) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa vĩnh viễn mô hình ${nameCode} khỏi máy chủ?\n(Hành động này sẽ xóa file IFC và tất cả dữ liệu liên quan)`)) return;
    try {
      await documentsApi.delete(docId);
      setIssueToast(`🗑️ Đã xóa thành công: ${nameCode}`);
      setTimeout(() => setIssueToast(null), 4000);
      fetchModels();
      
      const isLoaded = state.loadedModels.includes(nameCode);
      if (isLoaded) {
        try {
          await actions.unloadModel(nameCode);
        } catch (err) {
          console.warn('Could not automatically unload deleted model:', err);
        }
      }
    } catch (err: any) {
      setIssueToast(`❌ Lỗi: ${err.message}`);
      setTimeout(() => setIssueToast(null), 4000);
    }
  };

  const handleSaveBasemapConfig = async () => {
    if (!projectDetails) return

    const activeProjectId = projectDetails.id
    const lat = projectDetails.latitude
    const lon = projectDetails.longitude

    if (lat === null || lat === undefined || lon === null || lon === undefined) {
      alert('Tọa độ gốc của dự án chưa được thiết lập trên hệ thống!')
      return
    }

    const latDegreeMeters = 111132
    const lonDegreeMeters = 111320 * Math.cos((lat * Math.PI) / 180)

    // Check if the first loaded model is georeferenced
    const origins = Object.values(state.localOrigins)
    const hasOrigin = origins.length > 0
    const anchor = hasOrigin ? (origins[0] as any) : { x: 0, y: 0, z: 0 }
    const isGeoreferenced = hasOrigin && Math.abs(anchor.x) > 1000

    let trueLat = lat + state.mapOffsetZ / latDegreeMeters
    let trueLon = lon - state.mapOffsetX / lonDegreeMeters
    const trueHeight = state.mapHeight

    if (isGeoreferenced) {
      const localEasting = anchor.x
      const localNorthing = -anchor.z
      const proj = findBestProjection(lat, lon, localEasting, localNorthing)
      
      const dE = localEasting - proj.easting
      const dN = localNorthing - proj.northing
      
      const dLat = dN / latDegreeMeters
      const dLon = dE / lonDegreeMeters
      
      const modelBaseLat = lat + dLat
      const modelBaseLon = lon + dLon
      
      trueLat = modelBaseLat + state.mapOffsetZ / latDegreeMeters
      trueLon = modelBaseLon - state.mapOffsetX / lonDegreeMeters
    }

    // Always reset offsets in database to 0 since they are fully absorbed into trueLat/trueLon
    const dbOffsetX = 0
    const dbOffsetZ = 0

    try {
      setIssueToast('⏳ Đang lưu cấu hình định vị...')

      const updatedProject = await projectsApi.update(activeProjectId, {
        latitude: trueLat,
        longitude: trueLon,
        mapHeight: trueHeight,
        mapEasting: dbOffsetX,
        mapNorthing: dbOffsetZ
      })

      // Update local project details
      setProjectDetails(updatedProject)
      actions.setProjectGeoreference(updatedProject.mapEasting, updatedProject.mapNorthing, updatedProject.mapHeight, updatedProject.mapCrs)

      // Always reset offsets in state to 0
      actions.setMapOffset(0, 0)

      // Update localStorage saved settings to reflect the new state
      const savedSettingsJson = localStorage.getItem(`basemap_settings_${activeProjectId}`)
      if (savedSettingsJson) {
        try {
          const settings = JSON.parse(savedSettingsJson)
          settings.mapOffsetX = 0
          settings.mapOffsetZ = 0
          settings.mapHeight = trueHeight
          settings.latitude = trueLat
          settings.longitude = trueLon
          localStorage.setItem(`basemap_settings_${activeProjectId}`, JSON.stringify(settings))
        } catch (e) {}
      }

      setIssueToast('✅ Đã cố định cấu hình vị trí bản đồ nền thành công!')
      setTimeout(() => setIssueToast(null), 3000)
    } catch (err: any) {
      console.error('Failed to save basemap config:', err)
      setIssueToast(`❌ Lỗi: ${err.message}`)
      setTimeout(() => setIssueToast(null), 4000)
    }
  }

  const markupRef = useRef<CanvasMarkupRef>(null)
  const restoredIssueIdRef = useRef<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleLocalFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      const url = URL.createObjectURL(file)
      actions.loadIfc(url, file.name)
    }
  }, [actions])

  const triggerFileInput = useCallback(() => {
    fileInputRef.current?.click()
  }, [])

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
  const [showGrid, setShowGrid] = useState(false)

  useEffect(() => {
    fetch('/ifc_properties.json')
      .then(res => res.json())
      .then(data => {
        setIfcProps(data)
        console.log('Loaded IFC properties in ViewerPage:', data.length)
      })
      .catch(err => console.warn('Could not load ifc_properties.json in ViewerPage:', err))
  }, [])

  // Update floating label position in screen space
  useEffect(() => {
    if (!state.selectedElement || !state.isReady) {
      setLabelPos(null)
      return
    }

    let active = true
    const updatePosition = () => {
      if (!active) return
      
      const center = actions.getSelectedElementCenter()
      if (center) {
        const screenPos = actions.project3DTo2D(center)
        setLabelPos(screenPos)
      } else {
        setLabelPos(null)
      }
      
      requestAnimationFrame(updatePosition)
    }

    // Start loop
    updatePosition()

    return () => {
      active = false
    }
  }, [state.selectedElement, state.isReady, actions])

  // Load saved tour keyframes when activeProjectId changes
  useEffect(() => {
    if (activeProjectId) {
      const savedTour = localStorage.getItem(`camera_tour_${activeProjectId}`)
      if (savedTour) {
        try {
          setTourKeyframes(JSON.parse(savedTour))
        } catch (e) {
          console.warn('Failed to parse saved tour:', e)
          setTourKeyframes([])
        }
      } else {
        setTourKeyframes([])
      }
    } else {
      setTourKeyframes([])
    }
    setShowTourPanel(false)
    setIsPlayingTour(false)
    setCurrentKeyframeIndex(-1)
  }, [activeProjectId])

  const isPlayingTourRef = useRef(isPlayingTour)
  const tourKeyframesRef = useRef(tourKeyframes)
  const currentKeyframeIndexRef = useRef(currentKeyframeIndex)

  useEffect(() => {
    isPlayingTourRef.current = isPlayingTour
    tourKeyframesRef.current = tourKeyframes
    currentKeyframeIndexRef.current = currentKeyframeIndex
  }, [isPlayingTour, tourKeyframes, currentKeyframeIndex])

  // Play the tour loop
  useEffect(() => {
    if (!isPlayingTour || tourKeyframes.length === 0) return

    let active = true
    let timer: any = null
    let idx = currentKeyframeIndexRef.current === -1 ? 0 : currentKeyframeIndexRef.current

    const step = () => {
      if (!active || !isPlayingTourRef.current) return
      
      setCurrentKeyframeIndex(idx)
      const kf = tourKeyframesRef.current[idx]
      if (kf) {
        actions.setCameraPosition(kf)
      }
      
      idx = (idx + 1) % tourKeyframesRef.current.length
      
      timer = setTimeout(() => {
        step()
      }, 4000) // 4 seconds per keyframe
    }

    step()

    return () => {
      active = false
      if (timer) clearTimeout(timer)
    }
  }, [isPlayingTour, actions])

  const handleAddKeyframe = useCallback(() => {
    const pos = actions.getCameraPosition()
    if (!pos) {
      alert('Không thể xác định vị trí camera. Hãy di chuyển camera trước.')
      return
    }
    const newKf = {
      ...pos,
      name: `Điểm dừng #${tourKeyframes.length + 1}`
    }
    const nextKfs = [...tourKeyframes, newKf]
    setTourKeyframes(nextKfs)
    if (activeProjectId) {
      localStorage.setItem(`camera_tour_${activeProjectId}`, JSON.stringify(nextKfs))
    }
  }, [actions, tourKeyframes, activeProjectId])

  const handleDeleteKeyframe = useCallback((index: number) => {
    const nextKfs = tourKeyframes.filter((_, i) => i !== index)
    setTourKeyframes(nextKfs)
    if (activeProjectId) {
      localStorage.setItem(`camera_tour_${activeProjectId}`, JSON.stringify(nextKfs))
    }
    if (currentKeyframeIndex === index) {
      setCurrentKeyframeIndex(-1)
    }
  }, [tourKeyframes, currentKeyframeIndex, activeProjectId])

  const handleClearKeyframes = useCallback(() => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa toàn bộ điểm dừng?')) return
    setTourKeyframes([])
    if (activeProjectId) {
      localStorage.removeItem(`camera_tour_${activeProjectId}`)
    }
    setIsPlayingTour(false)
    setCurrentKeyframeIndex(-1)
  }, [activeProjectId])

  // Load project details on mount/change for map coordinates and load settings
  useEffect(() => {
    if (activeProjectId) {
      projectsApi.get(activeProjectId)
        .then(data => {
          setProjectDetails(data)
          console.log('🌐 Loaded project details for georeferencing:', data)
          actions.setProjectGeoreference(data.mapEasting, data.mapNorthing, data.mapHeight, data.mapCrs)
          
          // Load settings from localStorage or DB
          const savedSettingsJson = localStorage.getItem(`basemap_settings_${activeProjectId}`)
          if (savedSettingsJson) {
            try {
              const settings = JSON.parse(savedSettingsJson)
              console.log('🌐 Loaded saved basemap settings:', settings)
              
              if (settings.mapStyle) actions.setMapStyle(settings.mapStyle)
              
              const height = data.mapHeight !== null && data.mapHeight !== undefined ? data.mapHeight : (settings.mapHeight !== undefined ? settings.mapHeight : -0.5)
              actions.setMapHeight(height)
              
              if (settings.mapZoom !== undefined) actions.setMapZoom(settings.mapZoom)
              
              // Validate that the project coordinates match the cached ones to avoid loading stale offsets from old runs
              let finalOffsetX = data.mapEasting !== null && data.mapEasting !== undefined ? data.mapEasting : 0
              let finalOffsetZ = data.mapNorthing !== null && data.mapNorthing !== undefined ? data.mapNorthing : 0
              
              // Prevent absolute VN-2000 coordinates in DB from breaking map view
              if (Math.abs(finalOffsetX) > 100000 || Math.abs(finalOffsetZ) > 500000) {
                finalOffsetX = 0
                finalOffsetZ = 0
              }

              const isCoordMatching = settings.latitude !== undefined && settings.longitude !== undefined &&
                Math.abs(settings.latitude - data.latitude) < 0.000001 &&
                Math.abs(settings.longitude - data.longitude) < 0.000001;

              if (isCoordMatching && settings.mapOffsetX !== undefined && settings.mapOffsetZ !== undefined) {
                // Prevent absolute VN-2000 coordinates in cache from breaking map view
                if (Math.abs(settings.mapOffsetX) > 100000 || Math.abs(settings.mapOffsetZ) > 500000) {
                  finalOffsetX = 0
                  finalOffsetZ = 0
                  console.log(`⚠️ Relative offsets in cache are too large (${settings.mapOffsetX}, ${settings.mapOffsetZ}). Resetting to 0 in UI.`)
                } else {
                  finalOffsetX = settings.mapOffsetX
                  finalOffsetZ = settings.mapOffsetZ
                  console.log(`🌐 Cache coordinates matched DB. Using cached offsets: ${finalOffsetX}, ${finalOffsetZ}`)
                }
              } else {
                console.log(`🌐 Cache coordinates mismatched or missing. DB coords: (${data.latitude}, ${data.longitude}), Cache coords: (${settings.latitude}, ${settings.longitude}). Resetting offsets to DB defaults: (${finalOffsetX}, ${finalOffsetZ})`)
              }
              actions.setMapOffset(finalOffsetX, finalOffsetZ)
              
              if (settings.mapScale !== undefined) actions.setMapScale(settings.mapScale)
              
              if (settings.mapVisible && data.latitude && data.longitude) {
                actions.toggleMap(true, data.latitude, data.longitude)
              }
            } catch (e) {
              console.warn('Failed to parse saved basemap settings:', e)
            }
          } else {
            // Apply DB values if available
            if (data.mapHeight !== null && data.mapHeight !== undefined) {
              actions.setMapHeight(data.mapHeight)
            }
            if (data.mapEasting !== null && data.mapNorthing !== null && data.mapEasting !== undefined && data.mapNorthing !== undefined) {
              let dbOffsetX = data.mapEasting
              let dbOffsetZ = data.mapNorthing
              if (Math.abs(dbOffsetX) > 100000 || Math.abs(dbOffsetZ) > 500000) {
                dbOffsetX = 0
                dbOffsetZ = 0
                console.log(`⚠️ DB offsets are too large (${data.mapEasting}, ${data.mapNorthing}). Resetting to 0 in UI.`)
              }
              actions.setMapOffset(dbOffsetX, dbOffsetZ)
            }
          }
          
          // Use timeout to allow states to settle before enabling autosave
          setTimeout(() => setIsSettingsLoaded(true), 100)
        })
        .catch(err => {
          console.warn('Could not load project details:', err)
          setIsSettingsLoaded(true)
        })
    } else {
      setProjectDetails(null)
      setIsSettingsLoaded(true)
    }
  }, [activeProjectId])

  // Autosave basemap settings to localStorage on state changes
  useEffect(() => {
    if (!isSettingsLoaded) return
    const activeProjectId = localStorage.getItem('activeProjectId')
    if (!activeProjectId || !projectDetails) return

    const settings = {
      mapVisible: state.mapVisible,
      mapStyle: state.mapStyle,
      mapHeight: state.mapHeight,
      mapZoom: state.mapZoom,
      mapOffsetX: state.mapOffsetX,
      mapOffsetZ: state.mapOffsetZ,
      mapScale: state.mapScale,
      latitude: projectDetails.latitude,
      longitude: projectDetails.longitude,
    }

    localStorage.setItem(`basemap_settings_${activeProjectId}`, JSON.stringify(settings))
    console.log('🌐 Autosaved basemap settings to localStorage:', settings)
  }, [
    isSettingsLoaded,
    state.mapVisible,
    state.mapStyle,
    state.mapHeight,
    state.mapZoom,
    state.mapOffsetX,
    state.mapOffsetZ,
    state.mapScale,
    projectDetails
  ])

  // Listen to keyboard arrow keys to adjust map offsets when map panel is open
  useEffect(() => {
    if (!showMapPanel || !state.mapVisible) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is typing in an input or textarea
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' && (target as HTMLInputElement).type !== 'range') return;
      if (target.tagName === 'TEXTAREA') return;

      const step = e.shiftKey ? 10 : 1; // 10m with Shift, 1m otherwise

      switch (e.key) {
        case 'ArrowLeft':
          e.preventDefault();
          actions.setMapOffset(state.mapOffsetX - step, state.mapOffsetZ);
          break;
        case 'ArrowRight':
          e.preventDefault();
          actions.setMapOffset(state.mapOffsetX + step, state.mapOffsetZ);
          break;
        case 'ArrowUp':
          e.preventDefault();
          actions.setMapOffset(state.mapOffsetX, state.mapOffsetZ - step);
          break;
        case 'ArrowDown':
          e.preventDefault();
          actions.setMapOffset(state.mapOffsetX, state.mapOffsetZ + step);
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showMapPanel, state.mapVisible, state.mapOffsetX, state.mapOffsetZ, actions]);

  // Synchronize canvas selection with parsed IFC properties
  useEffect(() => {
    if (!state.selectedElement) {
      setSelectedIfcElement(null)
      return
    }
    const expressID = state.selectedElement['Express ID']
    if (expressID !== undefined) {
      const element = ifcProps.find(el => el.expressID === expressID)
      if (element) {
        setSelectedIfcElement(element)
      } else {
        setSelectedIfcElement(null)
      }
    } else {
      setSelectedIfcElement(null)
    }
  }, [state.selectedElement, ifcProps])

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
      const data = await fragmentsApi.listWithDocuments(activeProjectId || undefined);
      setAvailableModels(data.documents || [])
    } catch (err) {
      console.warn('Could not fetch fragments:', err)
      setAvailableModels([])
    }
    setLoadingModels(false)
  }, [activeProjectId])

  const activeDocumentId = useMemo(() => {
    const docId = searchParams.get('doc')
    if (docId) return docId
    const modelName = searchParams.get('model')
    if (modelName && availableModels.length > 0) {
      const match = availableModels.find(
        (doc) => doc.nameCode === modelName || doc.nameCode.replace(/\.ifc$/i, '') === modelName.replace(/\.ifc$/i, '')
      )
      if (match) return match.id
    }
    return null
  }, [searchParams, availableModels])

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
      map: { x: 68, y: 16 },
      tour: { x: 68, y: 80 },
    }
  }, [state.isReady])

  useEffect(() => {
    const token = localStorage.getItem('accessToken')
    if (token) {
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
    if (modelName && !state.loadedModels.includes(modelName) && !state.loadedModels.includes(`${modelName}.ifc`)) {
      const fragUrl = fragmentsApi.getUrl(modelName);
      actions.loadFragmentFromUrl(fragUrl, modelName);
      return;
    }

    // Case 2: Direct IFC load from Documents page → download & load
    const docId = searchParams.get('doc');
    const docName = searchParams.get('name') || 'IFC Model';
    if (docId && !state.loadedModels.includes(docName) && !state.loadedModels.includes(`${docName}.ifc`)) {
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
        return
      }
    }

    // Load properties for the newly loaded model
    try {
      const token = localStorage.getItem('accessToken')
      const propsRes = await fetch(`/api/fragments/${encodeURIComponent(doc.nameCode)}/properties`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (propsRes.ok) {
        const propsData = await propsRes.json()
        setIfcProps(prev => {
          const prevMap = new Map(prev.map(p => [p.expressID, p]))
          for (const p of propsData) {
            prevMap.set(p.expressID, p)
          }
          return Array.from(prevMap.values())
        })
        console.log(`[Viewer] Successfully loaded ${propsData.length} properties dynamically for ${doc.nameCode}`)
      }
    } catch (err) {
      console.warn(`[Viewer] Could not load properties dynamically for ${doc.nameCode}:`, err)
    }
  }, [actions, setIfcProps])

  // Load all available models sequentially
  const handleLoadAll = useCallback(async () => {
    const unloaded = availableModels.filter(doc => !state.loadedModels.includes(doc.nameCode))
    for (const doc of unloaded) {
      await handleLoadFragment(doc)
    }
  }, [availableModels, state.loadedModels, handleLoadFragment])

  const handleUnloadModel = useCallback((name: string) => {
    actions.unloadModel(name)
    setHiddenModels(prev => {
      const next = new Set(prev)
      next.delete(name)
      return next
    })
  }, [actions])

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
    const camPos = actions.getCameraPosition()
    if (camPos) {
      let offset = { x: 0, y: 0, z: 0 }
      const origins = Object.values(state.localOrigins)
      if (origins.length > 0) offset = origins[0]
      const threeTx = camPos.tx - offset.x
      const threeTy = camPos.tz - offset.y
      const threeTz = -camPos.ty - offset.z
      actions.showMarker(threeTx, threeTy, threeTz)
    }
    const screenshot = await getMergedScreenshot()
    setIssueScreenshot(screenshot)
    setIssueCameraPos(camPos)
    setShowIssueDialog(true)
  }, [actions, state.localOrigins, getMergedScreenshot])

  // Handle double-click on canvas → create issue
  const handleCanvasDoubleClick = useCallback(async (e: React.MouseEvent) => {
    if (state.loadedModels.length === 0) return
    if (state.navigationMode === 'FirstPerson') return
    const camPos = actions.getCameraPosition(e.clientX, e.clientY)
    if (camPos) {
      let offset = { x: 0, y: 0, z: 0 }
      const origins = Object.values(state.localOrigins)
      if (origins.length > 0) offset = origins[0]
      const threeTx = camPos.tx - offset.x
      const threeTy = camPos.tz - offset.y
      const threeTz = -camPos.ty - offset.z
      actions.showMarker(threeTx, threeTy, threeTz)
    }
    const screenshot = await getMergedScreenshot()
    setIssueScreenshot(screenshot)
    setIssueCameraPos(camPos)
    setShowIssueDialog(true)
  }, [actions, state.loadedModels, state.navigationMode, state.localOrigins, getMergedScreenshot])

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
          if (next) closeAllPanels('search')
          return next
        })
        break
      }
      case 'clash': {
        setShowClash(prev => {
          const next = !prev
          if (next) closeAllPanels('clash')
          return next
        })
        break
      }
      case 'compare': {
        setShowCompare(prev => {
          const next = !prev
          if (next) closeAllPanels('compare')
          return next
        })
        break
      }
      case 'tour': {
        setShowTourPanel(prev => {
          const next = !prev
          if (next) closeAllPanels('tour')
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
    { id: 'tour', icon: Video, label: 'Trình chiếu Tour' },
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
                if (next) closeAllPanels('models')
                return next
              })
            }}
            title="Models Panel"
          >
            <Layers size={14} /> Models
          </button>
          <button
            className={`btn btn-sm ${showMapPanel ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              setShowMapPanel(prev => {
                const next = !prev
                if (next) closeAllPanels('map')
                return next
              })
            }}
            title="Cài đặt bản đồ nền"
          >
            <MapPin size={14} /> Bản đồ nền
          </button>
          <button
            className={`btn btn-sm ${showGrid ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              setShowGrid(prev => {
                const next = !prev
                if (next) closeAllPanels('grid')
                return next
              })
            }}
            title="Bảng thuộc tính Grid tập trung"
          >
            <Database size={14} /> Grid Table
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => actions.loadIfc('/small.ifc', 'Demo: Wall+Column+Slab')}>
            <Box size={14} /> Load mẫu
          </button>

          <button
            className={`btn btn-sm ${showProps ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              setShowProps(prev => {
                const next = !prev
                if (next) closeAllPanels('props')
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
                if (next) closeAllPanels('explorer')
                return next
              })
            }}
            title="Danh sách đối tượng IFC"
          >
            <List size={14} /> Đối tượng
          </button>
        </div>
      </header>

      <div 
        className="viewer-container"
        onDragOver={(e) => {
          e.preventDefault()
          e.stopPropagation()
        }}
        onDrop={(e) => {
          e.preventDefault()
          e.stopPropagation()
          const file = e.dataTransfer.files?.[0]
          if (file && file.name.toLowerCase().endsWith('.ifc')) {
            const url = URL.createObjectURL(file)
            actions.loadIfc(url, file.name)
          }
        }}
      >
        <input 
          type="file" 
          accept=".ifc" 
          style={{ display: 'none' }} 
          ref={fileInputRef} 
          onChange={handleLocalFileChange} 
        />
        {/* Actual 3D Canvas - double-click to create issue */}
        <div ref={containerRef} className="viewer-canvas" onDoubleClick={handleCanvasDoubleClick} />

        <CanvasMarkupOverlay
          ref={markupRef}
          tool={activeTool}
        />

        {/* 3D Floating Label Overlay */}
        {labelPos && labelPos.visible && state.selectedElement && (
          <div style={{
            position: 'absolute',
            left: labelPos.x,
            top: labelPos.y,
            transform: 'translate(-50%, -100%) translateY(-24px)',
            zIndex: 10,
            pointerEvents: 'auto',
            transition: 'left 0.05s linear, top 0.05s linear',
          }}>
            {/* Dynamic Connector Line & Dot */}
            <div style={{
              position: 'absolute',
              bottom: -24,
              left: '50%',
              width: 1,
              height: 24,
              background: 'linear-gradient(to top, var(--color-primary), transparent)',
              transform: 'translateX(-50%)',
            }} />
            <div style={{
              position: 'absolute',
              bottom: -27,
              left: '50%',
              width: 6,
              height: 6,
              borderRadius: '50%',
              backgroundColor: 'var(--color-primary)',
              boxShadow: '0 0 8px var(--color-primary)',
              transform: 'translateX(-50%)',
            }} />

            {/* Glassmorphic Badge */}
            <div style={{
              background: 'rgba(15, 23, 42, 0.85)',
              backdropFilter: 'blur(8px)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              borderRadius: 8,
              padding: '10px 14px',
              color: '#f8fafc',
              boxShadow: 'var(--shadow-lg), 0 10px 25px -5px rgba(0, 0, 0, 0.3)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              minWidth: 180,
              maxWidth: 260,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-primary-light)' }}>
                  <span style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    backgroundColor: DISCIPLINE_COLORS[state.selectedElement['Bộ môn'] || 'GEN'] || '#6b7280'
                  }} />
                  {state.selectedElement['Bộ môn'] || 'Chung'}
                </div>
                <button 
                  onClick={() => actions.selectElement(null)}
                  style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 0, fontSize: 13, lineHeight: 1 }}
                  title="Bỏ chọn"
                >
                  ×
                </button>
              </div>
              
              <div style={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {state.selectedElement['Tên đối tượng'] || state.selectedElement['Name'] || 'Unnamed'}
              </div>
              
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10.5, color: '#94a3b8' }}>
                <span>ID: #{state.selectedElement['Express ID']}</span>
                <button 
                  onClick={() => actions.zoomToSelected()}
                  style={{
                    background: 'rgba(59, 130, 246, 0.2)',
                    border: '1px solid rgba(59, 130, 246, 0.4)',
                    borderRadius: 4,
                    padding: '2px 6px',
                    color: '#60a5fa',
                    fontSize: 10,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 3
                  }}
                >
                  <ArrowUpRight size={10} /> Focus
                </button>
              </div>
            </div>
          </div>
        )}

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
            <div style={{
              textAlign: 'center',
              pointerEvents: 'auto',
              background: 'rgba(20, 20, 25, 0.85)',
              backdropFilter: 'blur(10px)',
              padding: '32px 40px',
              borderRadius: '12px',
              border: '1px solid var(--border-primary)',
              boxShadow: '0 8px 32px rgba(0, 0, 0, 0.5)',
              maxWidth: '420px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center'
            }}>
              <Box size={64} style={{ color: 'var(--color-primary)', opacity: 0.9, marginBottom: 16 }} />
              <div style={{ fontSize: 18, fontWeight: 700, color: '#ffffff', marginBottom: 8 }}>
                Chưa có mô hình
              </div>
              <div style={{ fontSize: 14, color: '#94a3b8', marginBottom: 20, maxWidth: 360 }}>
                {availableModels.length > 0
                  ? `Có ${availableModels.length} mô hình đã convert sẵn. Mở panel "Models" để chọn tải.`
                  : 'Bấm "Load file IFC cục bộ" hoặc kéo thả file .IFC vào đây để xem mô hình 3D'
                }
              </div>
              {availableModels.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
                  <button className="btn btn-primary" onClick={() => setShowModelPanel(true)} style={{ width: '100%', justifyContent: 'center' }}>
                    <Zap size={16} /> Chọn mô hình ({availableModels.length})
                  </button>
                  <button className="btn btn-secondary" onClick={triggerFileInput} style={{ width: '100%', justifyContent: 'center', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Upload size={14} /> Load file IFC cục bộ
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
                  <button className="btn btn-primary" onClick={triggerFileInput} style={{ width: '100%', justifyContent: 'center', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Upload size={16} /> Load file IFC cục bộ
                  </button>
                  <div style={{ padding: '8px 16px', background: 'rgba(59,130,246,0.1)', color: '#3b82f6', borderRadius: 8, fontSize: 13, fontWeight: 500, textAlign: 'center' }}>
                    Chưa có mô hình nào trên hệ thống. Vui lòng vào trang Documents để đăng tải file IFC.
                  </div>
                </div>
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
              display: 'flex', justifyContent: 'flex-end', gap: 6, background: 'var(--bg-glass)'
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
                          actions.zoomToModel(name);
                        }}
                        title="Zoom đến mô hình"
                      >
                        <Search size={14} style={{ color: 'var(--color-primary)' }} />
                      </button>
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
                      <button
                        className="btn btn-ghost btn-sm"
                        style={{ padding: '2px 4px', height: 'auto', display: 'flex', alignItems: 'center' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (window.confirm(`Bạn có chắc chắn muốn unload mô hình "${name}"?`)) {
                            handleUnloadModel(name);
                          }
                        }}
                        title="Unload mô hình"
                      >
                        <Trash2 size={14} style={{ color: 'var(--color-danger)' }} />
                      </button>
                      <span style={{
                        fontSize: 9, padding: '2px 6px', borderRadius: 4,
                        background: hiddenModels.has(name) ? 'var(--bg-hover)' : 'rgba(16,185,129,0.2)',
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
                        {isManager && (
                          <button
                            className="btn btn-ghost btn-sm"
                            style={{ color: 'var(--color-danger)', padding: '4px', height: 24, flexShrink: 0 }}
                            onClick={(e) => { e.stopPropagation(); handleDeleteServerModel(doc.id, doc.nameCode) }}
                            title="Xóa vĩnh viễn khỏi server"
                          >
                            <Trash2 size={12} />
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

          </DraggablePanel>
        )}

        {/* Properties Panel */}
        {showProps && (
          <DraggablePanel
            title={
              <div style={{ display: 'flex', alignItems: 'center', width: '100%', gap: 8 }}>
                <span>🧱 Thuộc tính cấu kiện</span>
                {(selectedIfcElement || state.selectedElement) && (
                  <button
                    className="btn btn-primary btn-sm"
                    style={{
                      fontSize: 10, padding: '2px 6px', height: 20,
                      display: 'flex', alignItems: 'center', gap: 4,
                      marginLeft: 'auto', marginRight: 16
                    }}
                    onClick={() => {
                      if (selectedIfcElement) {
                        actions.selectElement(selectedIfcElement.expressID);
                      }
                      actions.zoomToSelected();
                    }}
                    title="Zoom đến cấu kiện"
                  >
                    <Maximize size={10} /> Zoom
                  </button>
                )}
              </div>
            }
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
                          marginTop: 10, background: 'var(--bg-glass)',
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

        {/* Map Background Settings Panel */}
        {showMapPanel && (
          <DraggablePanel
            title={
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <MapPin size={16} style={{ color: 'var(--color-primary)' }} />
                <span style={{ fontSize: 14, fontWeight: 700 }}>Bản đồ nền 3D</span>
              </div>
            }
            open={showMapPanel}
            onClose={() => setShowMapPanel(false)}
            defaultPosition={defaultPositions.map}
            width={320}
            zIndex={15}
          >
            <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Map Toggle Switch */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 13, fontWeight: 600 }}>Kích hoạt bản đồ nền</span>
                <button
                  className={`btn btn-sm ${state.mapVisible ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => {
                    if (projectDetails?.latitude && projectDetails?.longitude) {
                      actions.toggleMap(!state.mapVisible, projectDetails.latitude, projectDetails.longitude);
                    } else {
                      alert('Dự án này chưa được cấu hình tọa độ latitude/longitude trên hệ thống!');
                    }
                  }}
                  disabled={!projectDetails}
                >
                  {state.mapVisible ? 'ĐANG BẬT' : 'ĐANG TẮT'}
                </button>
              </div>

              {projectDetails?.latitude && projectDetails?.longitude ? (
                <div style={{
                  fontSize: 11,
                  color: 'var(--text-secondary)',
                  background: 'rgba(255, 255, 255, 0.03)',
                  padding: '8px 12px',
                  borderRadius: 4,
                  border: '1px solid var(--border-secondary)',
                  lineHeight: '1.4'
                }}>
                  📍 Tọa độ dự án: {projectDetails.latitude.toFixed(6)}, {projectDetails.longitude.toFixed(6)}
                  <br />
                  🗺️ Hệ tọa độ: {projectDetails.mapCrs || 'VN-2000'}
                  {state.loadedModels.length > 0 && Object.keys(state.localOrigins).length > 0 ? (
                    <div style={{ color: '#10b981', marginTop: 4, fontWeight: 600 }}>
                      ✓ Đã tự động khớp tọa độ mô hình VN-2000
                    </div>
                  ) : (
                    <div style={{ color: '#f59e0b', marginTop: 4 }}>
                      ⚠ Chờ tải mô hình để căn chỉnh tọa độ
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ fontSize: 12, color: '#ef4444', padding: 8, background: 'rgba(239, 68, 68, 0.08)', borderRadius: 4 }}>
                  ⚠ Dự án chưa được cấu hình định vị tọa độ. Hãy cấu hình tại trang bản đồ 2D trước.
                </div>
              )}

              {state.mapVisible && (
                <>
                  {/* Style Select */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <span style={{ fontSize: 12, fontWeight: 600 }}>Loại bản đồ</span>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      {([
                        { id: 'satellite', label: 'Vệ tinh (Esri)' },
                        { id: 'light', label: 'Bản đồ Sáng' },
                        { id: 'dark', label: 'Bản đồ Tối' },
                        { id: 'osm', label: 'OpenStreetMap' }
                      ] as const).map(s => (
                        <button
                          key={s.id}
                          className={`btn btn-sm ${state.mapStyle === s.id ? 'btn-primary' : 'btn-secondary'}`}
                          style={{ fontSize: 11, padding: '6px 4px', height: 'auto' }}
                          onClick={() => actions.setMapStyle(s.id)}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Height Slider */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                      <span style={{ fontWeight: 600 }}>Độ cao nền map (Cao độ Y)</span>
                      <span style={{ fontFamily: 'monospace', color: 'var(--color-primary)', fontWeight: 600 }}>
                        {state.mapHeight.toFixed(1)}m
                      </span>
                    </div>
                    <input
                      type="range"
                      min="-100"
                      max="100"
                      step="0.5"
                      value={state.mapHeight}
                      onChange={(e) => actions.setMapHeight(parseFloat(e.target.value))}
                      style={{ width: '100%', cursor: 'pointer' }}
                    />
                  </div>

                  {/* Zoom Slider */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                      <span style={{ fontWeight: 600 }}>Độ phân giải map (Zoom)</span>
                      <span style={{ fontFamily: 'monospace', color: 'var(--color-primary)', fontWeight: 600 }}>
                        Cấp {state.mapZoom}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="15"
                      max="19"
                      step="1"
                      value={state.mapZoom}
                      onChange={(e) => actions.setMapZoom(parseInt(e.target.value))}
                      style={{ width: '100%', cursor: 'pointer' }}
                    />
                    <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                      Zoom 18-19 phù hợp nhất cho mô hình hạ tầng chi tiết.
                    </span>
                  </div>

                  {/* Offset X (East-West) Slider */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                      <span style={{ fontWeight: 600 }}>Dịch chuyển Đông - Tây (X Offset)</span>
                      <span style={{ fontFamily: 'monospace', color: 'var(--color-primary)', fontWeight: 600 }}>
                        {state.mapOffsetX > 0 ? `+${state.mapOffsetX.toFixed(1)}` : state.mapOffsetX.toFixed(1)}m
                      </span>
                    </div>
                    <input
                      type="range"
                      min="-1000"
                      max="1000"
                      step="1"
                      value={state.mapOffsetX}
                      onChange={(e) => actions.setMapOffset(parseFloat(e.target.value), state.mapOffsetZ)}
                      style={{ width: '100%', cursor: 'pointer' }}
                    />
                  </div>

                  {/* Offset Z (North-South) Slider */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                      <span style={{ fontWeight: 600 }}>Dịch chuyển Bắc - Nam (Z Offset)</span>
                      <span style={{ fontFamily: 'monospace', color: 'var(--color-primary)', fontWeight: 600 }}>
                        {state.mapOffsetZ > 0 ? `+${state.mapOffsetZ.toFixed(1)}` : state.mapOffsetZ.toFixed(1)}m
                      </span>
                    </div>
                    <input
                      type="range"
                      min="-1000"
                      max="1000"
                      step="1"
                      value={state.mapOffsetZ}
                      onChange={(e) => actions.setMapOffset(state.mapOffsetX, parseFloat(e.target.value))}
                      style={{ width: '100%', cursor: 'pointer' }}
                    />
                  </div>

                  {/* Map Scale Slider */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                      <span style={{ fontWeight: 600 }}>Tỷ lệ bản đồ (Scale)</span>
                      <span style={{ fontFamily: 'monospace', color: 'var(--color-primary)', fontWeight: 600 }}>
                        {state.mapScale.toFixed(2)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0.1"
                      max="10.0"
                      step="0.01"
                      value={state.mapScale}
                      onChange={(e) => actions.setMapScale(parseFloat(e.target.value))}
                      style={{ width: '100%', cursor: 'pointer' }}
                    />
                  </div>

                  {/* Keyboard Shortcuts Hint */}
                  <div style={{
                    fontSize: 10,
                    color: 'var(--text-secondary)',
                    background: 'rgba(255, 255, 255, 0.02)',
                    padding: '6px 10px',
                    borderRadius: 4,
                    border: '1px dashed var(--border-secondary)',
                    lineHeight: '1.4',
                    marginTop: 4
                  }}>
                    💡 <b>Mẹo dịch nhanh:</b> Sử dụng phím mũi tên <b>← → ↑ ↓</b> để di chuyển map (giữ <b>Shift</b> để tịnh tiến nhanh 10m).
                  </div>

                  {/* Action Buttons */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
                    {isManager && (
                      <button
                        className="btn btn-primary btn-sm"
                        style={{ fontSize: 11, padding: '6px 8px', width: '100%', fontWeight: 600 }}
                        onClick={handleSaveBasemapConfig}
                      >
                        🔒 Cố định & Lưu cấu hình
                      </button>
                    )}

                    {(state.mapOffsetX !== (projectDetails?.mapEasting || 0) || 
                      state.mapOffsetZ !== (projectDetails?.mapNorthing || 0) || 
                      state.mapHeight !== (projectDetails?.mapHeight !== null && projectDetails?.mapHeight !== undefined ? projectDetails.mapHeight : -0.5) || 
                      state.mapScale !== 1.0) && (
                      <button
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: 11, padding: '4px 8px', width: '100%' }}
                        onClick={() => {
                          const dbX = projectDetails?.mapEasting || 0;
                          const dbZ = projectDetails?.mapNorthing || 0;
                          const dbHeight = projectDetails?.mapHeight !== null && projectDetails?.mapHeight !== undefined ? projectDetails.mapHeight : -0.5;
                          actions.setMapOffset(dbX, dbZ);
                          actions.setMapHeight(dbHeight);
                          actions.setMapScale(1.0);
                        }}
                      >
                        Reset vị trí & tỷ lệ bản đồ
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </DraggablePanel>
        )}

        {/* Phase 2C: Clash Detection Panel */}
        {showClash && (
          <ClashPanel
            open={showClash}
            onClose={() => setShowClash(false)}
            loadedModels={state.loadedModels}
            defaultPosition={defaultPositions.clash}
          />
        )}

        {/* Phase 2C: IFC Search Bar */}
        {showSearch && (
          <SearchBar
            open={showSearch}
            onClose={() => setShowSearch(false)}
            defaultPosition={defaultPositions.search}
          />
        )}

        {/* Phase 2C: Model Comparison */}
        {showCompare && (
          <ModelComparePanel
            open={showCompare}
            onClose={() => setShowCompare(false)}
            loadedModels={state.loadedModels}
            defaultPosition={defaultPositions.compare}
          />
        )}

        {/* virtual camera tour panel */}
        {showTourPanel && (
          <DraggablePanel
            title="Trình chiếu Tour (Virtual Tour)"
            open={showTourPanel}
            onClose={() => setShowTourPanel(false)}
            defaultPosition={defaultPositions.tour}
            width={340}
            height={400}
          >
            <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '16px', height: '100%', overflowY: 'auto' }}>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={handleAddKeyframe}
                  style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                >
                  <Plus size={14} /> Điểm dừng
                </button>
                <button
                  className={`btn btn-sm ${isPlayingTour ? 'btn-danger animate-pulse' : 'btn-secondary'}`}
                  onClick={() => setIsPlayingTour(prev => !prev)}
                  disabled={tourKeyframes.length === 0}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', minWidth: '90px' }}
                >
                  {isPlayingTour ? (
                    <>
                      <Pause size={14} /> Dừng
                    </>
                  ) : (
                    <>
                      <Play size={14} /> Chạy Tour
                    </>
                  )}
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={handleClearKeyframes}
                  disabled={tourKeyframes.length === 0}
                  title="Xóa hết"
                >
                  <Trash2 size={14} />
                </button>
              </div>

              {tourKeyframes.length === 0 ? (
                <div style={{
                  flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                  padding: '24px 16px', border: '1px dashed var(--border-primary)', borderRadius: '8px',
                  color: 'var(--text-muted)', fontSize: '13px', textAlign: 'center', gap: '8px'
                }}>
                  <Video size={32} style={{ opacity: 0.5 }} />
                  <div>Chưa có điểm dừng nào.</div>
                  <div style={{ fontSize: '11px', opacity: 0.8 }}>Di chuyển camera trong viewport và bấm "+ Điểm dừng" để ghi nhớ góc nhìn.</div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
                  <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                    Danh sách điểm dừng ({tourKeyframes.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', overflowY: 'auto', maxHeight: '240px' }}>
                    {tourKeyframes.map((kf, i) => {
                      const isActive = currentKeyframeIndex === i
                      return (
                        <div
                          key={i}
                          style={{
                            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                            padding: '8px 12px', borderRadius: '6px',
                            background: isActive ? 'rgba(59, 130, 246, 0.15)' : 'var(--bg-card)',
                            border: isActive ? '1px solid var(--color-primary)' : '1px solid var(--border-primary)',
                            transition: 'all 0.2s',
                          }}
                        >
                          <button
                            onClick={() => {
                              setCurrentKeyframeIndex(i)
                              actions.setCameraPosition(kf)
                            }}
                            style={{
                              background: 'none', border: 'none', color: isActive ? 'var(--color-primary-light)' : 'inherit',
                              fontSize: '13px', fontWeight: isActive ? 600 : 500, textAlign: 'left',
                              cursor: 'pointer', flex: 1, padding: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
                            }}
                          >
                            🎥 {kf.name || `Điểm dừng #${i + 1}`}
                          </button>
                          
                          <button
                            onClick={() => handleDeleteKeyframe(i)}
                            style={{
                              background: 'none', border: 'none', color: 'var(--status-rejected)',
                              cursor: 'pointer', padding: '4px', display: 'flex', alignItems: 'center'
                            }}
                            title="Xóa"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          </DraggablePanel>
        )}
      </div>

      <AttributeGridPanel
        open={showGrid}
        onClose={() => setShowGrid(false)}
        ifcProps={ifcProps}
        selectedElement={state.selectedElement}
        actions={{
          selectElement: actions.selectElement,
          zoomToSelected: actions.zoomToSelected
        }}
      />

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
          <span id="vn2000-coordinates" style={{ color: 'var(--text-secondary)', fontWeight: 600, fontFamily: 'monospace' }}></span>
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
        onClose={() => {
          setShowIssueDialog(false)
          actions.clearMarker()
        }}
        screenshot={issueScreenshot}
        cameraPosition={issueCameraPos}
        documentId={activeDocumentId}
        onCreated={() => {
          setIssueToast('✅ Issue đã tạo thành công với screenshot + camera position!')
          setTimeout(() => setIssueToast(null), 4000)
          actions.clearMarker()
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
