import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Map, MapPin, Navigation, FileText, AlertTriangle, Users, Building, Plus, Trash2, X, Check, Edit2 } from 'lucide-react'
import { projectsApi } from '../services/api'

// Define coordinate constants for Vietnam
const VN_CENTER = { lat: 16.0544, lng: 108.2022 } // Da Nang

// SVG Coordinate mapping bounds
const SVG_MAP_BOUNDS = {
  minLat: 8.5,
  maxLat: 23.5,
  minLng: 102.0,
  maxLng: 109.5,
  width: 300,
  height: 600
}

interface Project {
  id: string
  name: string
  code: string
  description?: string
  status: string
  latitude: number | null
  longitude: number | null
  company?: { name: string }
  _count?: {
    documents: number
    issues: number
    members: number
  }
}

export default function MapPage() {
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedProject, setSelectedProject] = useState<Project | null>(null)
  
  // Leaflet integration states
  const [leafletLoaded, setLeafletLoaded] = useState(false)
  const [leafletLoadError, setLeafletLoadError] = useState(false)
  const mapRef = useRef<any>(null)
  const markersGroupRef = useRef<any>(null)
  
  // Manual placement states
  const [isPlacing, setIsPlacing] = useState(false)
  const [projectToPlace, setProjectToPlace] = useState<Project | null>(null)
  const [placedCoords, setPlacedCoords] = useState<{ lat: number; lng: number } | null>(null)
  const tempMarkerRef = useRef<any>(null)

  const [toast, setToast] = useState<string | null>(null)
  const navigate = useNavigate()

  const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
  const canEdit = currentUser.role === 'ADMIN' || currentUser.role === 'BIM_MANAGER'

  // Fetch projects from backend
  const fetchProjects = async () => {
    try {
      const data = await projectsApi.list()
      setProjects(data)
    } catch (err: any) {
      showToast(`❌ Không thể tải danh sách dự án: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 3000)
  }

  // Load Leaflet dynamically from CDN (online mode)
  useEffect(() => {
    fetchProjects()

    // Setup global callback for Leaflet popup buttons
    ;(window as any).enterProjectFromMap = (id: string, name: string, path: string) => {
      localStorage.setItem('activeProjectId', id)
      localStorage.setItem('activeProjectName', name)
      navigate(path)
    }

    if ((window as any).L) {
      setLeafletLoaded(true)
      return
    }

    // Load CSS
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'
    link.setAttribute('crossorigin', '')
    document.head.appendChild(link)

    // Load JS
    const script = document.createElement('script')
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
    script.setAttribute('crossorigin', '')
    script.async = true
    script.onload = () => {
      setLeafletLoaded(true)
    }
    script.onerror = () => {
      console.warn('Leaflet script failed to load. Falling back to SVG Map.')
      setLeafletLoadError(true)
    }
    document.body.appendChild(script)

    return () => {
      // Clean up global callback
      delete (window as any).enterProjectFromMap
    }
  }, [])

  // Initialize and update Leaflet Map
  useEffect(() => {
    if (!leafletLoaded || loading) return

    const L = (window as any).L
    if (!L) return

    if (!mapRef.current) {
      // Initialize map centered at Vietnam center
      mapRef.current = L.map('leaflet-map-container').setView([VN_CENTER.lat, VN_CENTER.lng], 6)

      // Add OpenStreetMap tiles
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18,
        attribution: '&copy; <a href="https://openstreetmap.org/copyright">OpenStreetMap</a>'
      }).addTo(mapRef.current)

      // Layer group for project markers
      markersGroupRef.current = L.layerGroup().addTo(mapRef.current)

      // Click event for placing markers
      mapRef.current.on('click', (e: any) => {
        if (!isPlacing || !projectToPlace) return

        const { lat, lng } = e.latlng
        setPlacedCoords({ lat, lng })

        // Update or create temporary marker
        if (tempMarkerRef.current) {
          tempMarkerRef.current.setLatLng([lat, lng])
        } else {
          const tempIcon = L.icon({
            iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
            iconSize: [25, 41],
            iconAnchor: [12, 41],
            className: 'temp-marker-pulse'
          })
          tempMarkerRef.current = L.marker([lat, lng], { icon: tempIcon }).addTo(mapRef.current)
          tempMarkerRef.current.bindPopup('<b>Vị trí mới đề xuất</b><br/>Bấm "Lưu vị trí" ở thanh bên để cập nhật.').openPopup()
        }
      })
    }

    // Refresh markers whenever projects change
    const markersGroup = markersGroupRef.current
    markersGroup.clearLayers()

    projects.forEach((proj) => {
      if (proj.latitude !== null && proj.longitude !== null) {
        const marker = L.marker([proj.latitude, proj.longitude])
        
        // Define Custom HTML Popup compatible with tailwind/standard style
        const popupContent = `
          <div style="font-family: var(--font-sans), sans-serif; min-width: 220px; color: #111827; padding: 4px;">
            <div style="font-weight: 700; font-size: 15px; margin-bottom: 2px;">${proj.name}</div>
            <div style="font-size: 11px; color: #4b5563; font-family: monospace; margin-bottom: 8px;">Mã: ${proj.code}</div>
            <div style="display: flex; gap: 12px; font-size: 12px; margin-bottom: 12px; background: #f3f4f6; padding: 6px 10px; border-radius: 6px;">
              <span>📄 <b>${proj._count?.documents || 0}</b> tài liệu</span>
              <span>⚠️ <b>${proj._count?.issues || 0}</b> issues</span>
            </div>
            <div style="display: flex; flex-direction: column; gap: 6px;">
              <button onclick="window.enterProjectFromMap('${proj.id}', '${proj.name}', '/dashboard')" style="background: #3b82f6; color: white; border: none; padding: 6px; border-radius: 4px; font-weight: 600; font-size: 11px; cursor: pointer; text-align: center; transition: background 0.2s;">Dashboard</button>
              <button onclick="window.enterProjectFromMap('${proj.id}', '${proj.name}', '/documents')" style="background: #10b981; color: white; border: none; padding: 6px; border-radius: 4px; font-weight: 600; font-size: 11px; cursor: pointer; text-align: center; transition: background 0.2s;">Tài liệu</button>
              <button onclick="window.enterProjectFromMap('${proj.id}', '${proj.name}', '/viewer')" style="background: #8b5cf6; color: white; border: none; padding: 6px; border-radius: 4px; font-weight: 600; font-size: 11px; cursor: pointer; text-align: center; transition: background 0.2s;">BIM 3D Viewer</button>
            </div>
          </div>
        `
        
        marker.bindPopup(popupContent)
        
        // Listen to marker click to update React state details panel
        marker.on('click', () => {
          setSelectedProject(proj)
        })

        markersGroup.addLayer(marker)
      }
    })

    // Adjust zoom if a project is selected
    if (selectedProject && selectedProject.latitude !== null && selectedProject.longitude !== null) {
      mapRef.current.setView([selectedProject.latitude, selectedProject.longitude], 12)
    }

  }, [leafletLoaded, loading, projects, selectedProject])

  // Clean up temporary marker if leaving placement mode
  useEffect(() => {
    if (!isPlacing && tempMarkerRef.current && mapRef.current) {
      mapRef.current.removeLayer(tempMarkerRef.current)
      tempMarkerRef.current = null
      setPlacedCoords(null)
    }
  }, [isPlacing])

  // Save Project Coordinates to Backend
  const handleSaveCoordinates = async () => {
    if (!projectToPlace || !placedCoords) return

    try {
      await projectsApi.update(projectToPlace.id, {
        latitude: placedCoords.lat,
        longitude: placedCoords.lng
      })
      showToast(`✅ Đã cập nhật tọa độ cho dự án ${projectToPlace.name}`)
      setIsPlacing(false)
      setProjectToPlace(null)
      fetchProjects()
    } catch (err: any) {
      showToast(`❌ Không thể lưu tọa độ: ${err.message}`)
    }
  }

  // Remove coordinates
  const handleRemoveCoordinates = async (proj: Project) => {
    if (!confirm(`Bạn có chắc chắn muốn xóa tọa độ địa lý của dự án "${proj.name}"?`)) return

    try {
      await projectsApi.update(proj.id, {
        latitude: null,
        longitude: null
      })
      showToast(`✅ Đã gỡ định vị dự án ${proj.name}`)
      setSelectedProject(null)
      fetchProjects()
    } catch (err: any) {
      showToast(`❌ Không thể xóa tọa độ: ${err.message}`)
    }
  }

  const startPlacement = (proj: Project) => {
    setIsPlacing(true)
    setProjectToPlace(proj)
    setPlacedCoords(null)
    showToast(`📍 Chế độ định vị: Bấm vào vị trí trên bản đồ để chọn tọa độ cho ${proj.name}`)
  }

  const handleSetActive = (proj: Project, path: string) => {
    localStorage.setItem('activeProjectId', proj.id)
    localStorage.setItem('activeProjectName', proj.name)
    navigate(path)
  }

  // --- SVG Coordinates calculations for Fallback Map ---
  const getSvgCoordinates = (lat: number, lng: number) => {
    const { minLat, maxLat, minLng, maxLng, width, height } = SVG_MAP_BOUNDS
    
    // Simple linear interpolation
    const x = ((lng - minLng) / (maxLng - minLng)) * width
    const y = height - ((lat - minLat) / (maxLat - minLat)) * height
    
    return { x, y }
  }

  const handleSvgMapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!isPlacing || !projectToPlace) return

    const rect = e.currentTarget.getBoundingClientRect()
    const clickX = e.clientX - rect.left
    const clickY = e.clientY - rect.top

    // Convert SVG pixels back to Latitude and Longitude
    const { minLat, maxLat, minLng, maxLng, width, height } = SVG_MAP_BOUNDS
    
    const scaleX = clickX / rect.width
    const scaleY = clickY / rect.height

    const lng = minLng + scaleX * (maxLng - minLng)
    const lat = maxLat - scaleY * (maxLat - minLat)

    setPlacedCoords({
      lat: Math.round(lat * 1000000) / 1000000,
      lng: Math.round(lng * 1000000) / 1000000
    })
  }

  return (
    <>
      <header className="topbar">
        <h1 className="topbar-title">
          <Map size={20} style={{ marginRight: 8, verticalAlign: 'middle' }} />
          Bản đồ dự án GIS
        </h1>
        <div className="topbar-actions">
          {isPlacing && (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', background: 'rgba(245,158,11,0.1)', padding: '4px 12px', borderRadius: 100, border: '1px solid rgba(245,158,11,0.2)' }}>
              <span style={{ fontSize: 13, color: '#f59e0b', fontWeight: 600 }}>
                📍 Đang định vị: {projectToPlace?.name}
              </span>
              {placedCoords && (
                <button className="btn btn-success btn-sm" onClick={handleSaveCoordinates} style={{ padding: '2px 8px', fontSize: 11 }}>
                  <Check size={12} /> Lưu ({placedCoords.lat.toFixed(4)}, {placedCoords.lng.toFixed(4)})
                </button>
              )}
              <button className="btn btn-secondary btn-sm" onClick={() => setIsPlacing(false)} style={{ padding: '2px 8px', fontSize: 11, background: 'rgba(255,255,255,0.1)' }}>
                <X size={12} /> Hủy
              </button>
            </div>
          )}
        </div>
      </header>

      <div className="page-content animate-fadeIn" style={{ display: 'flex', gap: 20, height: 'calc(100vh - 120px)', padding: 20 }}>
        {/* Sidebar list of projects */}
        <div style={{ width: 300, display: 'flex', flexDirection: 'column', gap: 16, overflowY: 'auto' }}>
          <div className="card" style={{ padding: 16 }}>
            <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Building size={16} /> Danh sách dự án
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {projects.map((proj) => {
                const hasCoords = proj.latitude !== null && proj.longitude !== null
                const isSelected = selectedProject?.id === proj.id
                return (
                  <div
                    key={proj.id}
                    onClick={() => {
                      if (!isPlacing) {
                        setSelectedProject(proj)
                        if (hasCoords && mapRef.current) {
                          mapRef.current.setView([proj.latitude, proj.longitude], 12)
                        }
                      }
                    }}
                    style={{
                      padding: 10,
                      borderRadius: 'var(--radius-sm)',
                      background: isSelected ? 'var(--color-primary-light)' : 'var(--bg-tertiary)',
                      border: isSelected ? '1px solid var(--color-primary)' : '1px solid var(--border-primary)',
                      cursor: 'pointer',
                      transition: 'all 0.2s'
                    }}
                  >
                    <div style={{ fontWeight: 600, fontSize: 13, display: 'flex', justifyContent: 'space-between' }}>
                      <span>{proj.name}</span>
                      <span style={{ fontSize: 11, fontFamily: 'monospace', color: 'var(--text-accent)' }}>{proj.code}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, fontSize: 11, color: 'var(--text-secondary)' }}>
                      <span>
                        {hasCoords ? (
                          <span style={{ color: '#10b981', display: 'flex', alignItems: 'center', gap: 2 }}>
                            <MapPin size={10} /> Đã định vị
                          </span>
                        ) : (
                          <span style={{ color: '#f59e0b', display: 'flex', alignItems: 'center', gap: 2 }}>
                            ⚠️ Chưa định vị
                          </span>
                        )}
                      </span>
                      {canEdit && !hasCoords && !isPlacing && (
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '2px 6px', fontSize: 10, height: 'auto' }}
                          onClick={(e) => {
                            e.stopPropagation()
                            startPlacement(proj)
                          }}
                        >
                          Định vị
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {/* Map Workspace */}
        <div style={{ flex: 1, position: 'relative', display: 'flex', flexDirection: 'column' }}>
          {leafletLoadError ? (
            /* Fallback SVG Interactive Map */
            <div className="card" style={{ flex: 1, display: 'flex', background: 'var(--bg-secondary)', overflow: 'hidden' }}>
              <div style={{ flex: 1, position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
                <div style={{ position: 'absolute', top: 12, left: 12, zIndex: 10 }}>
                  <span style={{ fontSize: 12, padding: '4px 10px', background: 'rgba(239,68,68,0.1)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 100 }}>
                    ⚠️ Ngoại tuyến: Đang dùng Bản đồ SVG Fallback
                  </span>
                </div>
                
                {/* SVG Visual map of Vietnam */}
                <svg
                  viewBox={`0 0 ${SVG_MAP_BOUNDS.width} ${SVG_MAP_BOUNDS.height}`}
                  onClick={handleSvgMapClick}
                  style={{
                    height: '100%',
                    maxHeight: '600px',
                    background: '#0d111d',
                    borderRadius: 'var(--radius-lg)',
                    border: '1px solid var(--border-primary)',
                    cursor: isPlacing ? 'crosshair' : 'default'
                  }}
                >
                  {/* Stylized S-shape coastline of Vietnam */}
                  <path
                    d="M 132,15 Q 140,50 152,100 T 144,196 T 220,284 T 248,300 T 288,392 T 284,452 T 184,508 T 116,585"
                    fill="none"
                    stroke="rgba(59, 130, 246, 0.15)"
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M 132,15 Q 140,50 152,100 T 144,196 T 220,284 T 248,300 T 288,392 T 284,452 T 184,508 T 116,585"
                    fill="none"
                    stroke="rgba(59, 130, 246, 0.4)"
                    strokeWidth="2"
                    strokeDasharray="4 4"
                  />

                  {/* Reference Cities */}
                  {/* Hanoi */}
                  <circle cx="154" cy="99" r="4" fill="rgba(255,255,255,0.4)" />
                  <text x="162" y="103" fill="rgba(255,255,255,0.3)" fontSize="10">Hà Nội</text>
                  
                  {/* Da Nang */}
                  <circle cx="248" cy="298" r="4" fill="rgba(255,255,255,0.4)" />
                  <text x="206" y="302" fill="rgba(255,255,255,0.3)" fontSize="10">Đà Nẵng</text>

                  {/* HCMC */}
                  <circle cx="185" cy="507" r="4" fill="rgba(255,255,255,0.4)" />
                  <text x="195" y="511" fill="rgba(255,255,255,0.3)" fontSize="10">TP. HCM</text>

                  {/* Project Markers */}
                  {projects
                    .filter(p => p.latitude !== null && p.longitude !== null)
                    .map(p => {
                      const { x, y } = getSvgCoordinates(p.latitude!, p.longitude!)
                      const isSelected = selectedProject?.id === p.id
                      return (
                        <g key={p.id} onClick={(e) => {
                          e.stopPropagation()
                          setSelectedProject(p)
                        }} style={{ cursor: 'pointer' }}>
                          <circle
                            cx={x}
                            cy={y}
                            r={isSelected ? 8 : 5}
                            fill={isSelected ? '#06d6a0' : '#3b82f6'}
                            stroke="white"
                            strokeWidth={isSelected ? 2 : 1}
                          />
                          <text
                            x={x + 10}
                            y={y + 4}
                            fill={isSelected ? '#06d6a0' : 'var(--text-secondary)'}
                            fontSize="9"
                            fontWeight={isSelected ? 'bold' : 'normal'}
                          >
                            {p.code}
                          </text>
                        </g>
                      )
                    })
                  }

                  {/* Draft Placed Marker */}
                  {isPlacing && placedCoords && (() => {
                    const { x, y } = getSvgCoordinates(placedCoords.lat, placedCoords.lng)
                    return (
                      <g>
                        <circle cx={x} cy={y} r={6} fill="#f59e0b" stroke="white" strokeWidth="2" className="animate-pulse" />
                        <text x={x + 10} y={y - 6} fill="#f59e0b" fontSize="9" fontWeight="bold">Vị trí mới</text>
                      </g>
                    )
                  })()}
                </svg>
              </div>
            </div>
          ) : (
            /* Online Leaflet Map container */
            <div className="card" style={{ flex: 1, overflow: 'hidden', background: '#0a0e1a' }}>
              <div id="leaflet-map-container" style={{ width: '100%', height: '100%', minHeight: '500px', zIndex: 1 }} />
              {!leafletLoaded && (
                <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(10,14,26,0.8)', zIndex: 10 }}>
                  <div style={{ color: 'var(--text-secondary)' }}>Đang tải bản đồ Leaflet...</div>
                </div>
              )}
            </div>
          )}

          {/* Bottom details card for clicked project */}
          {selectedProject && (
            <div className="card animate-fadeIn" style={{ position: 'absolute', bottom: 16, left: 16, right: 16, zIndex: 10, background: 'rgba(17, 24, 39, 0.95)', border: '1px solid var(--border-primary)', backdropFilter: 'blur(12px)' }}>
              <div style={{ padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', gap: 16 }}>
                  <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'var(--color-primary-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-primary)' }}>
                    <MapPin size={22} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>
                      {selectedProject.name} <span style={{ color: 'var(--text-accent)', fontSize: 13, fontFamily: 'monospace' }}>({selectedProject.code})</span>
                    </h3>
                    <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '4px 0 8px 0' }}>
                      {selectedProject.description || 'Chưa có mô tả dự án'}
                    </p>
                    <div style={{ display: 'flex', gap: 16, fontSize: 12, color: 'var(--text-muted)' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><FileText size={14} /> <b>{selectedProject._count?.documents || 0}</b> tài liệu</span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><AlertTriangle size={14} /> <b>{selectedProject._count?.issues || 0}</b> issues</span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Users size={14} /> <b>{selectedProject._count?.members || 0}</b> thành viên</span>
                    </div>
                  </div>
                </div>
                
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn btn-primary btn-sm" onClick={() => handleSetActive(selectedProject, '/dashboard')}>Vào Dashboard</button>
                    <button className="btn btn-secondary btn-sm" onClick={() => handleSetActive(selectedProject, '/documents')}>Tài liệu</button>
                    <button className="btn btn-secondary btn-sm" style={{ borderColor: 'var(--color-primary)' }} onClick={() => handleSetActive(selectedProject, '/viewer')}>Viewer 3D</button>
                    {canEdit && (
                      <>
                        <button className="btn btn-ghost btn-sm" title="Định vị lại" onClick={() => startPlacement(selectedProject)}>
                          <Edit2 size={14} />
                        </button>
                        {selectedProject.latitude !== null && (
                          <button className="btn btn-ghost btn-sm" style={{ color: '#ef4444' }} title="Xóa định vị" onClick={() => handleRemoveCoordinates(selectedProject)}>
                            <Trash2 size={14} />
                          </button>
                        )}
                      </>
                    )}
                    <button className="btn btn-ghost btn-sm" onClick={() => setSelectedProject(null)}><X size={16} /></button>
                  </div>
                  {selectedProject.latitude !== null && (
                    <span style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                      Tọa độ: {selectedProject.latitude.toFixed(6)}, {selectedProject.longitude?.toFixed(6)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {toast && <div style={{ position: 'fixed', bottom: 24, right: 24, padding: '12px 20px', background: toast.includes('❌') ? 'rgba(239,68,68,0.95)' : 'rgba(59,130,246,0.95)', color: 'white', borderRadius: 'var(--radius-sm)', fontSize: 14, fontWeight: 500, zIndex: 200, boxShadow: 'var(--shadow-lg)', animation: 'fadeIn 0.3s ease' }}>{toast}</div>}
    </>
  )
}
