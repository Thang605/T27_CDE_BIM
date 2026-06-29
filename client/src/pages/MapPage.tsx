import { useState, useEffect, useRef } from 'react'
import { MapPin, FolderOpen, RefreshCw, X, ExternalLink } from 'lucide-react'
import { projectsApi } from '../services/api'
import { useNavigate } from 'react-router-dom'

// Projection boundary coordinates for Vietnam outline
const BOUNDARY_COORDS = [
  { lat: 23.37, lng: 105.28 }, // North pole
  { lat: 22.8, lng: 106.5 },
  { lat: 21.5, lng: 108.0 },
  { lat: 20.8, lng: 106.8 }, // Haiphong
  { lat: 18.6, lng: 105.7 }, // Vinh
  { lat: 17.0, lng: 107.0 },
  { lat: 16.0, lng: 108.2 }, // Da Nang
  { lat: 12.2, lng: 109.2 }, // Nha Trang
  { lat: 10.8, lng: 109.0 },
  { lat: 8.5, lng: 104.8 }, // Ca Mau
  { lat: 10.0, lng: 104.5 },
  { lat: 10.2, lng: 106.0 }, // Mekong Delta
  { lat: 10.8, lng: 106.7 }, // HCMC
  { lat: 11.5, lng: 107.5 },
  { lat: 14.0, lng: 107.5 }, // Central Highlands
  { lat: 16.2, lng: 107.2 },
  { lat: 21.0, lng: 104.0 }, // Northwest
  { lat: 22.5, lng: 102.2 }, // West pole
  { lat: 23.37, lng: 105.28 }
];

const CITIES = [
  { name: 'Hà Nội', lat: 21.0285, lng: 105.8542 },
  { name: 'Đà Nẵng', lat: 16.0544, lng: 108.2022 },
  { name: 'Nha Trang', lat: 12.2388, lng: 109.1967 },
  { name: 'TP. Hồ Chí Minh', lat: 10.8231, lng: 106.6297 }
];

// Linear projection bounds and function for Vietnam map
const width = 500;
const height = 800;
const getCoordinates = (lat: number, lng: number) => {
  const minLat = 8.0;
  const maxLat = 24.0;
  const minLng = 102.0;
  const maxLng = 110.0;

  const clampedLat = Math.max(minLat, Math.min(maxLat, lat));
  const clampedLng = Math.max(minLng, Math.min(maxLng, lng));
  
  const x = ((clampedLng - minLng) / (maxLng - minLng)) * width;
  const y = height - ((clampedLat - minLat) / (maxLat - minLat)) * height;
  
  return { x, y };
};

const boundaryPoints = BOUNDARY_COORDS.map(c => {
  const { x, y } = getCoordinates(c.lat, c.lng);
  return `${x},${y}`;
}).join(' ');

// Hoverable list item helper for cleaner UX
function ProjectItem({ proj, onClick }: { proj: any; onClick: () => void }) {
  const [hover, setHover] = useState(false);
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        padding: '10px 12px',
        borderRadius: 'var(--radius-sm)',
        cursor: 'pointer',
        background: hover ? 'var(--bg-hover)' : 'var(--bg-glass)',
        border: hover ? '1px solid var(--color-primary)' : '1px solid var(--border-primary)',
        marginBottom: 8,
        transition: 'all 0.2s'
      }}
    >
      <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--text-primary)' }}>{proj.name}</div>
      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4, fontFamily: 'monospace' }}>
        Lat: {proj.latitude?.toFixed(4)}, Lng: {proj.longitude?.toFixed(4)}
      </div>
    </div>
  );
}

export default function MapPage() {
  const [projects, setProjects] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [mapLoaded, setMapLoaded] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [selectedProject, setSelectedProject] = useState<any | null>(null)
  const [mapTheme, setMapTheme] = useState<'dark' | 'light' | 'satellite'>(() => 
    (localStorage.getItem('mapTheme') as 'dark' | 'light' | 'satellite') || 'dark'
  )
  
  const mapContainerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<any>(null)
  const tileLayerRef = useRef<any>(null)
  const markersRef = useRef<any[]>([])
  const navigate = useNavigate()

  const fetchProjects = async () => {
    try {
      const data = await projectsApi.list()
      setProjects(data)
    } catch (err) {
      console.error('Lỗi tải danh sách dự án:', err)
    } finally {
      setLoading(false)
    }
  }

  // Load Leaflet dynamically from unpkg CDN
  useEffect(() => {
    fetchProjects();

    if ((window as any).L) {
      setMapLoaded(true);
      return;
    }

    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    document.head.appendChild(link);

    const script = document.createElement('script');
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.async = true;
    script.onload = () => {
      setMapLoaded(true);
    };
    script.onerror = () => {
      setLoadError(true);
    };
    document.body.appendChild(script);
  }, []);

  // Initialize Map
  useEffect(() => {
    if (!mapLoaded || !mapContainerRef.current || mapRef.current) return;

    const L = (window as any).L;
    if (!L) return;

    // Center map on Nha Trang [12.2388, 109.1967] as default
    const map = L.map(mapContainerRef.current).setView([12.2388, 109.1967], 6);
    mapRef.current = map;
  }, [mapLoaded]);

  // Handle Tile Layer Updates (Theme Toggle)
  useEffect(() => {
    if (!mapRef.current || !mapLoaded) return;
    const L = (window as any).L;
    if (!L) return;

    // Remove old tile layer if exists
    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
    }

    let tileUrl = '';
    let attribution = '';
    
    if (mapTheme === 'dark') {
      tileUrl = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';
      attribution = '&copy; <a href="https://carto.com/attributions">CARTO</a>';
    } else if (mapTheme === 'light') {
      tileUrl = 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';
      attribution = '&copy; <a href="https://carto.com/attributions">CARTO</a>';
    } else {
      tileUrl = 'http://{s}.google.com/vt/lyrs=s,h&x={x}&y={y}&z={z}';
      attribution = '&copy; Google Maps';
    }

    const tileLayer = L.tileLayer(tileUrl, {
      attribution,
      subdomains: mapTheme === 'satellite' ? ['mt0', 'mt1', 'mt2', 'mt3'] : 'abcd',
      maxZoom: 20
    }).addTo(mapRef.current);

    tileLayerRef.current = tileLayer;
    localStorage.setItem('mapTheme', mapTheme);
  }, [mapTheme, mapLoaded]);

  // Handle markers rendering
  useEffect(() => {
    if (!mapRef.current) return;
    const L = (window as any).L;
    if (!L) return;

    // Clear old markers
    markersRef.current.forEach(m => m.remove());
    markersRef.current = [];

    const positionedProjects = projects.filter(
      p => p.latitude !== null && p.latitude !== undefined && p.longitude !== null && p.longitude !== undefined
    );

    positionedProjects.forEach(proj => {
      const marker = L.marker([proj.latitude, proj.longitude]).addTo(mapRef.current);
      markersRef.current.push(marker);

      const popupContent = document.createElement('div');
      popupContent.style.padding = '8px';
      popupContent.style.minWidth = '220px';
      popupContent.style.color = '#fff';

      popupContent.innerHTML = `
        <h4 style="margin: 0 0 8px 0; font-size: 15px; color: #3b82f6; font-weight: 700;">${proj.name}</h4>
        <div style="font-size: 12px; color: #9ca3af; margin-bottom: 4px;">Mã: ${proj.code}</div>
        <div style="font-size: 12px; color: #9ca3af; margin-bottom: 8px;">Công ty: ${proj.company?.name || 'N/A'}</div>
        <hr style="border-color: #374151; margin: 8px 0;" />
        <div style="display: flex; justify-content: space-around; margin-bottom: 12px; font-size: 12px; text-align: center;">
          <div>
            <strong>${proj._count?.documents || 0}</strong>
            <div style="color: #6b7280; font-size: 10px;">Tài liệu</div>
          </div>
          <div>
            <strong>${proj._count?.issues || 0}</strong>
            <div style="color: #6b7280; font-size: 10px;">Issues</div>
          </div>
          <div>
            <strong>${proj._count?.members || 0}</strong>
            <div style="color: #6b7280; font-size: 10px;">Thành viên</div>
          </div>
        </div>
        <div style="display: flex; flex-direction: column; gap: 6px;">
          <button class="popup-nav-btn" data-path="/dashboard" style="background: #3b82f6; color: white; border: none; padding: 6px; border-radius: 4px; font-size: 11px; cursor: pointer; text-align: center; font-weight: 600;">Dashboard</button>
          <button class="popup-nav-btn" data-path="/documents" style="background: #4b5563; color: white; border: none; padding: 6px; border-radius: 4px; font-size: 11px; cursor: pointer; text-align: center; font-weight: 600;">Tài liệu</button>
          <button class="popup-nav-btn" data-path="/viewer" style="background: #10b981; color: white; border: none; padding: 6px; border-radius: 4px; font-size: 11px; cursor: pointer; text-align: center; font-weight: 600;">BIM 3D Viewer</button>
        </div>
      `;

      const buttons = popupContent.querySelectorAll('.popup-nav-btn');
      buttons.forEach((btn: any) => {
        btn.addEventListener('click', (e: Event) => {
          e.preventDefault();
          const path = btn.getAttribute('data-path');
          localStorage.setItem('activeProjectId', proj.id);
          localStorage.setItem('activeProjectName', proj.name);
          navigate(path);
        });
      });

      marker.bindPopup(popupContent);
    });
  }, [projects, mapLoaded]);

  const positionedProjects = projects.filter(
    p => p.latitude !== null && p.latitude !== undefined && p.longitude !== null && p.longitude !== undefined
  );

  const unpositionedProjects = projects.filter(
    p => p.latitude === null || p.latitude === undefined || p.longitude === null || p.longitude === undefined
  );

  const handleNavigate = (proj: any, path: string) => {
    localStorage.setItem('activeProjectId', proj.id);
    localStorage.setItem('activeProjectName', proj.name);
    navigate(path);
  };

  const handleSelectProjectFromSidebar = (proj: any) => {
    if (mapLoaded && mapRef.current) {
      mapRef.current.setView([proj.latitude, proj.longitude], 12);
      // Pan and locate on dynamic map
    } else {
      setSelectedProject(proj);
    }
  };

  return (
    <>
      <header className="topbar">
        <h1 className="topbar-title">
          <MapPin size={20} style={{ marginRight: 8, verticalAlign: 'middle' }} />
          Bản đồ Dự án
          <span style={{
            marginLeft: 12, fontSize: 11, padding: '3px 10px', borderRadius: 100,
            background: loadError ? 'rgba(239,68,68,0.15)' : 'rgba(16,185,129,0.15)',
            color: loadError ? '#ef4444' : '#10b981', fontWeight: 600,
          }}>
            {loadError ? 'OFFLINE (SVG)' : 'ONLINE'}
          </span>
        </h1>
        <div className="topbar-actions" style={{ display: 'flex', gap: 10 }}>
          <button 
            className="btn btn-secondary btn-sm"
            onClick={() => setMapTheme(prev => prev === 'dark' ? 'light' : prev === 'light' ? 'satellite' : 'dark')}
            title={mapTheme === 'dark' ? 'Chuyển sang bản đồ sáng' : mapTheme === 'light' ? 'Chuyển sang vệ tinh' : 'Chuyển sang bản đồ tối'}
          >
            {mapTheme === 'dark' ? '☀️ Bản đồ sáng' : mapTheme === 'light' ? '🌍 Vệ tinh' : '🌙 Bản đồ tối'}
          </button>
          <button className="btn btn-secondary btn-sm" onClick={fetchProjects}>
            <RefreshCw size={14} style={{ marginRight: 4 }} /> Tải lại
          </button>
        </div>
      </header>
      
      <div className="page-content animate-fadeIn" style={{ display: 'flex', gap: 20, height: 'calc(100vh - 100px)', paddingBottom: 20 }}>
        
        {/* Sidebar Panel */}
        <div className="card" style={{ width: 340, display: 'flex', flexDirection: 'column', padding: 0 }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-primary)' }}>
            <h3 style={{ margin: 0, fontSize: 15, display: 'flex', alignItems: 'center', gap: 8 }}>
              <FolderOpen size={16} /> Danh sách dự án
            </h3>
          </div>
          
          <div style={{ flex: 1, overflowY: 'auto', padding: '12px 16px' }}>
            {loading ? (
              <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)' }}>Đang tải...</div>
            ) : (
              <>
                {/* Positioned Projects */}
                <div style={{ marginBottom: 20 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 8 }}>
                    Đã định vị ({positionedProjects.length})
                  </div>
                  {positionedProjects.length === 0 ? (
                    <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '8px 0' }}>Chưa có dự án nào được định vị.</div>
                  ) : (
                    positionedProjects.map(proj => (
                      <ProjectItem 
                        key={proj.id} 
                        proj={proj} 
                        onClick={() => handleSelectProjectFromSidebar(proj)} 
                      />
                    ))
                  )}
                </div>

                {/* Unpositioned Projects */}
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 8 }}>
                    Chưa định vị ({unpositionedProjects.length})
                  </div>
                  {unpositionedProjects.length === 0 ? (
                    <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '8px 0' }}>Tất cả dự án đã được định vị.</div>
                  ) : (
                    unpositionedProjects.map(proj => (
                      <div
                        key={proj.id}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 'var(--radius-sm)',
                          background: 'rgba(239, 68, 68, 0.02)',
                          border: '1px dashed rgba(239, 68, 68, 0.2)',
                          marginBottom: 8
                        }}
                      >
                        <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--text-primary)' }}>{proj.name}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                          Chưa có tọa độ latitude/longitude.
                        </div>
                        <div style={{ marginTop: 8 }}>
                          <button
                            className="btn btn-secondary btn-sm"
                            style={{ width: '100%', fontSize: 11, padding: '4px 8px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}
                            onClick={() => navigate('/projects')}
                          >
                            <ExternalLink size={12} /> Định vị tại Quản lý Dự án
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
          
          <div style={{ padding: 16, borderTop: '1px solid var(--border-primary)', background: 'rgba(0,0,0,0.1)' }}>
            <button className="btn btn-primary btn-sm" style={{ width: '100%' }} onClick={() => navigate('/projects')}>
              Quản lý Dự án
            </button>
          </div>
        </div>
        
        {/* Map Display Panel */}
        <div className="card" style={{ flex: 1, position: 'relative', overflow: 'hidden', padding: 0, display: 'flex', flexDirection: 'column' }}>
          
          {/* Online Leaflet Map container */}
          <div 
            ref={mapContainerRef} 
            style={{ 
              width: '100%', 
              height: '100%', 
              display: (loadError || !mapLoaded) ? 'none' : 'block',
              background: '#111827'
            }} 
          />

          {/* Offline SVG Fallback container */}
          {(loadError || !mapLoaded) && (
            <div style={{ 
              width: '100%', 
              height: '100%', 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center', 
              background: '#0b0f19',
              position: 'relative',
              overflow: 'auto',
              padding: 20
            }}>
              
              <div style={{ width: width, height: height, position: 'relative' }}>
                <svg width={width} height={height} style={{ border: '1px dashed #1e293b', borderRadius: 8, background: '#111827' }}>
                  {/* Grid background */}
                  <defs>
                    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
                    </pattern>
                  </defs>
                  <rect width="100%" height="100%" fill="url(#grid)" />

                  {/* Outlined Vietnam Polyline map */}
                  <polygon
                    points={boundaryPoints}
                    fill="rgba(59, 130, 246, 0.05)"
                    stroke="rgba(59, 130, 246, 0.3)"
                    strokeWidth="2"
                    strokeDasharray="4 2"
                  />

                  {/* Reference Cities */}
                  {CITIES.map(c => {
                    const { x, y } = getCoordinates(c.lat, c.lng);
                    return (
                      <g key={c.name}>
                        <circle cx={x} cy={y} r="5" fill="#4b5563" opacity="0.6" />
                        <text x={x + 8} y={y + 4} fill="#9ca3af" fontSize="10" style={{ fontFamily: 'sans-serif', pointerEvents: 'none' }}>
                          {c.name}
                        </text>
                      </g>
                    )
                  })}

                  {/* Project dots */}
                  {positionedProjects.map(proj => {
                    const { x, y } = getCoordinates(proj.latitude, proj.longitude);
                    const isSelected = selectedProject?.id === proj.id;
                    return (
                      <g 
                        key={proj.id} 
                        style={{ cursor: 'pointer' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedProject(proj);
                        }}
                      >
                        <circle 
                          cx={x} 
                          cy={y} 
                          r={isSelected ? "10" : "7"} 
                          fill={isSelected ? "#ef4444" : "#3b82f6"} 
                          stroke="#ffffff" 
                          strokeWidth="1.5"
                        />
                        <text 
                          x={x + 12} 
                          y={y + 4} 
                          fill={isSelected ? "#ef4444" : "#ffffff"} 
                          fontSize="11" 
                          fontWeight={isSelected ? "bold" : "normal"}
                          style={{ fontFamily: 'sans-serif', textShadow: '0 1px 3px rgba(0,0,0,0.8)' }}
                        >
                          {proj.name}
                        </text>
                      </g>
                    )
                  })}
                </svg>
                
                {/* Help text */}
                <div style={{
                  position: 'absolute',
                  top: 12,
                  right: 12,
                  background: 'rgba(0,0,0,0.7)',
                  padding: '6px 12px',
                  borderRadius: 4,
                  fontSize: 11,
                  color: 'var(--text-muted)',
                  pointerEvents: 'none'
                }}>
                  Bản đồ ngoại tuyến (SVG)
                </div>
              </div>
            </div>
          )}

          {/* SVG Mode/Selected Project Detail Panel */}
          {selectedProject && (
            <div style={{
              position: 'absolute',
              bottom: 24,
              left: '50%',
              transform: 'translateX(-50%)',
              width: '90%',
              maxWidth: 400,
              background: 'var(--bg-overlay)',
              backdropFilter: 'blur(12px)',
              border: '1px solid var(--border-primary)',
              borderRadius: 12,
              padding: 16,
              boxShadow: 'var(--shadow-lg)',
              zIndex: 10
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                <h4 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#3b82f6' }}>{selectedProject.name}</h4>
                <button className="btn btn-ghost btn-sm" style={{ padding: 4 }} onClick={() => setSelectedProject(null)}>
                  <X size={16} />
                </button>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12 }}>
                Mã: {selectedProject.code} | Đơn vị: {selectedProject.company?.name || 'N/A'}
              </div>
              
              <div style={{ display: 'flex', justifyContent: 'space-around', margin: '16px 0', textAlign: 'center', background: 'var(--bg-glass)', padding: '8px 0', borderRadius: 8 }}>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>{selectedProject._count?.documents || 0}</div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Tài liệu</div>
                </div>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>{selectedProject._count?.issues || 0}</div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Issues</div>
                </div>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>{selectedProject._count?.members || 0}</div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Thành viên</div>
                </div>
              </div>
              
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                <button className="btn btn-primary btn-sm" onClick={() => handleNavigate(selectedProject, '/dashboard')}>Dashboard</button>
                <button className="btn btn-secondary btn-sm" onClick={() => handleNavigate(selectedProject, '/documents')}>Tài liệu</button>
                <button className="btn btn-sm" style={{ backgroundColor: '#10b981', color: 'white' }} onClick={() => handleNavigate(selectedProject, '/viewer')}>Viewer</button>
              </div>
            </div>
          )}

        </div>
        
      </div>
    </>
  )
}
