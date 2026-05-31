import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  MapPin, Globe, FileText, AlertTriangle, Users, 
  Search, Plus, X, Loader, Navigation, CheckCircle2, ArrowRight
} from 'lucide-react';
import { projectsApi } from '../services/api';

// Hook to load Leaflet dynamically from unpkg CDN (supporting offline fallback if CDN fails)
function useLeaflet() {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if ((window as any).L) {
      setLoaded(true);
      return;
    }

    // Load CSS
    let link = document.querySelector('link[href*="leaflet.css"]');
    if (!link) {
      link = document.createElement('link');
      (link as any).rel = 'stylesheet';
      (link as any).href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    // Load JS
    let script = document.querySelector('script[src*="leaflet.js"]');
    if (!script) {
      script = document.createElement('script');
      (script as any).src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      (script as any).async = true;
      document.body.appendChild(script);
    }

    const handleLoad = () => {
      if ((window as any).L) {
        setLoaded(true);
      }
    };

    const handleError = () => {
      setError(true);
    };

    script.addEventListener('load', handleLoad);
    script.addEventListener('error', handleError);

    return () => {
      script.removeEventListener('load', handleLoad);
      script.removeEventListener('error', handleError);
    };
  }, []);

  return { loaded, error };
}

// Vietnam Coordinates boundaries for fallback calibration (stylized canvas map)
// Lat: ~8.5 to ~23.5 North
// Lng: ~102.0 to ~110.0 East
const VN_DEFAULT_LAT = 16.0544;
const VN_DEFAULT_LNG = 108.2022;

export default function MapPage() {
  const navigate = useNavigate();
  const { loaded: leafletLoaded, error: leafletError } = useLeaflet();
  
  const [projects, setProjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProject, setSelectedProject] = useState<any | null>(null);
  
  // Coordinate picking state
  const [pickingProject, setPickingProject] = useState<any | null>(null);
  const [pickCoords, setPickCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markersGroupRef = useRef<any>(null);

  const fetchProjects = async () => {
    try {
      const data = await projectsApi.list();
      setProjects(data);
    } catch (err: any) {
      showToast(`❌ Không thể tải danh sách dự án: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  // Show Toast Helper
  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  // Initialize Leaflet Map
  useEffect(() => {
    if (!leafletLoaded || !mapContainerRef.current || mapInstanceRef.current || leafletError) return;

    const L = (window as any).L;
    
    // Create map centered on Da Nang, Vietnam
    const map = L.map(mapContainerRef.current).setView([VN_DEFAULT_LAT, VN_DEFAULT_LNG], 6);
    mapInstanceRef.current = map;

    // Add Dark/Light themed tiles from OpenStreetMap or CartoDB (dark matter looks very nice in premium CDE theme)
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
      subdomains: 'abcd',
      maxZoom: 20
    }).addTo(map);

    // Create marker layer group
    markersGroupRef.current = L.featureGroup().addTo(map);

    // Map click event when picking coordinate
    map.on('click', (e: any) => {
      // Check if coordinate picking is active from React state using ref-less approach
      // Expressing click handling with map listeners
    });

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [leafletLoaded, leafletError]);

  // Handle map click picking coordinate logic
  useEffect(() => {
    if (!mapInstanceRef.current) return;
    
    const handleMapClick = (e: any) => {
      if (pickingProject) {
        setPickCoords({ lat: e.latlng.lat, lng: e.latlng.lng });
        setShowConfirmModal(true);
      }
    };

    mapInstanceRef.current.on('click', handleMapClick);
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.off('click', handleMapClick);
      }
    };
  }, [pickingProject]);

  // Update Markers when projects or map changes
  useEffect(() => {
    if (!mapInstanceRef.current || !markersGroupRef.current || !leafletLoaded) return;

    const L = (window as any).L;
    markersGroupRef.current.clearLayers();

    const mappedProjects = projects.filter(p => p.latitude !== null && p.longitude !== null);

    mappedProjects.forEach(p => {
      const lat = Number(p.latitude);
      const lng = Number(p.longitude);

      // Status indicator color
      const statusColor = p.status === 'ACTIVE' ? 'var(--color-success)' : p.status === 'COMPLETED' ? 'var(--color-primary)' : 'var(--text-muted)';

      const customIcon = L.divIcon({
        className: 'custom-div-icon',
        html: `
          <div style="position: relative;">
            <div style="
              width: 36px; height: 36px; border-radius: 50% 50% 50% 0;
              background: ${statusColor};
              position: absolute;
              transform: rotate(-45deg);
              left: -18px; top: -36px;
              display: flex; align-items: center; justify-content: center;
              border: 2px solid white;
              box-shadow: 0 4px 8px rgba(0,0,0,0.5);
              transition: all 0.2s;
            ">
              <div style="
                transform: rotate(45deg);
                width: 28px; height: 28px;
                background: var(--bg-secondary);
                border-radius: 50%;
                display: flex; align-items: center; justify-content: center;
                color: var(--text-primary);
                font-weight: 800; font-size: 10px; font-family: monospace;
              ">
                ${p.code.slice(0, 3)}
              </div>
            </div>
            <div style="
              width: 8px; height: 8px; border-radius: 50%;
              background: ${statusColor};
              position: absolute; left: -4px; top: -4px;
              box-shadow: 0 0 8px ${statusColor};
            "></div>
          </div>
        `,
        iconSize: [36, 36],
        iconAnchor: [0, 0]
      });

      const marker = L.marker([lat, lng], { icon: customIcon }).addTo(markersGroupRef.current);

      marker.on('click', (e: any) => {
        setSelectedProject(p);
        L.DomEvent.stopPropagation(e);
      });
    });

    // Auto-fit bounds if we have projects on map
    if (mappedProjects.length > 0 && !pickingProject) {
      const bounds = mappedProjects.map(p => [Number(p.latitude), Number(p.longitude)]);
      if (bounds.length === 1) {
        mapInstanceRef.current.setView(bounds[0], 11);
      } else {
        mapInstanceRef.current.fitBounds(bounds, { padding: [50, 50], maxZoom: 14 });
      }
    }
  }, [projects, leafletLoaded, pickingProject]);

  const handleSetActiveProject = (id: string, name: string, targetPath: string) => {
    localStorage.setItem('activeProjectId', id);
    localStorage.setItem('activeProjectName', name);
    // Dispatch storage event to update sidebar in parent app
    window.dispatchEvent(new Event('storage'));
    navigate(targetPath);
  };

  const handleSaveCoordinate = async () => {
    if (!pickingProject || !pickCoords) return;
    try {
      await projectsApi.update(pickingProject.id, {
        latitude: parseFloat(pickCoords.lat.toFixed(6)),
        longitude: parseFloat(pickCoords.lng.toFixed(6))
      });
      showToast(`✅ Đã định vị dự án ${pickingProject.name}`);
      setPickingProject(null);
      setPickCoords(null);
      setShowConfirmModal(false);
      fetchProjects();
    } catch (err: any) {
      showToast(`❌ Lỗi lưu tọa độ: ${err.message}`);
    }
  };

  const filteredProjects = projects.filter(p =>
    p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.code.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const mappedCount = projects.filter(p => p.latitude !== null && p.longitude !== null).length;
  const unmappedCount = projects.length - mappedCount;

  return (
    <>
      <header className="topbar" style={{ paddingRight: '28px' }}>
        <h1 className="topbar-title">
          <Globe size={20} style={{ marginRight: 8, verticalAlign: 'middle' }} />
          Bản đồ GIS Dự án
        </h1>
        <div className="topbar-actions">
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              Định vị: <strong>{mappedCount}</strong> / {projects.length} dự án
            </span>
          </div>
        </div>
      </header>

      <div className="page-content animate-fadeIn" style={{ height: 'calc(100vh - 64px)', padding: 0, display: 'flex', position: 'relative' }}>
        {/* Sidebar panels */}
        <div style={{
          width: 360,
          background: 'var(--bg-secondary)',
          borderRight: '1px solid var(--border-primary)',
          display: 'flex',
          flexDirection: 'column',
          zIndex: 10,
          flexShrink: 0
        }}>
          {/* Search */}
          <div style={{ padding: 16, borderBottom: '1px solid var(--border-primary)' }}>
            <div style={{ position: 'relative' }}>
              <Search size={16} style={{ position: 'absolute', left: 12, top: 12, color: 'var(--text-muted)' }} />
              <input 
                type="text" 
                placeholder="Tìm kiếm dự án..." 
                className="form-input" 
                style={{ paddingLeft: 36 }}
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
              />
            </div>
            
            {pickingProject && (
              <div style={{
                marginTop: 12, padding: 10, background: 'rgba(245,158,11,0.1)',
                border: '1px solid rgba(245,158,11,0.3)', borderRadius: 'var(--radius-sm)',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between'
              }}>
                <span style={{ fontSize: 12, color: 'var(--color-warning)' }}>
                  📍 Click trên bản đồ để định vị: <strong>{pickingProject.code}</strong>
                </span>
                <button 
                  className="btn btn-ghost btn-sm" 
                  style={{ padding: 2, height: 'auto', color: 'var(--text-muted)' }}
                  onClick={() => { setPickingProject(null); setPickCoords(null); }}
                >
                  <X size={14} />
                </button>
              </div>
            )}
          </div>

          {/* Project List */}
          <div style={{ flex: 1, overflowY: 'auto' }}>
            {loading ? (
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%', color: 'var(--text-muted)' }}>
                <Loader size={20} className="animate-spin" style={{ marginRight: 8 }} /> Đang tải danh sách...
              </div>
            ) : filteredProjects.length === 0 ? (
              <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                Không tìm thấy dự án nào
              </div>
            ) : (
              <div>
                {/* Mapped Section */}
                {filteredProjects.some(p => p.latitude !== null) && (
                  <div>
                    <div style={{ padding: '8px 16px', background: 'var(--bg-tertiary)', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5, color: 'var(--text-muted)' }}>
                      📍 Dự án đã định vị ({filteredProjects.filter(p => p.latitude !== null).length})
                    </div>
                    {filteredProjects.filter(p => p.latitude !== null).map(p => {
                      const active = selectedProject?.id === p.id;
                      return (
                        <div 
                          key={p.id}
                          onClick={() => {
                            setSelectedProject(p);
                            if (mapInstanceRef.current) {
                              mapInstanceRef.current.setView([p.latitude, p.longitude], 13);
                            }
                          }}
                          style={{
                            padding: '12px 16px',
                            borderBottom: '1px solid var(--border-primary)',
                            cursor: 'pointer',
                            background: active ? 'rgba(59,130,246,0.08)' : 'transparent',
                            borderLeft: active ? '4px solid var(--color-primary)' : '4px solid transparent',
                            transition: 'all 0.15s'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600, fontSize: 14 }}>
                            <span>{p.name}</span>
                            <span style={{ fontFamily: 'monospace', color: 'var(--text-accent)' }}>{p.code}</span>
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4, display: 'flex', gap: 12 }}>
                            <span>📄 {p._count?.documents || 0} tài liệu</span>
                            <span>⚠️ {p._count?.issues || 0} issues</span>
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6, display: 'flex', justifyContent: 'space-between' }}>
                            <span>{p.latitude.toFixed(4)}, {p.longitude.toFixed(4)}</span>
                            <button
                              className="btn btn-ghost btn-sm"
                              style={{ padding: '0 4px', fontSize: 11, color: 'var(--text-accent)' }}
                              onClick={(e) => {
                                e.stopPropagation();
                                setPickingProject(p);
                              }}
                            >
                              Đổi vị trí
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Unmapped Section */}
                {filteredProjects.some(p => p.latitude === null) && (
                  <div>
                    <div style={{ padding: '8px 16px', background: 'var(--bg-tertiary)', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5, color: 'var(--text-muted)', marginTop: 12 }}>
                      ⚪ Dự án chưa định vị ({filteredProjects.filter(p => p.latitude === null).length})
                    </div>
                    {filteredProjects.filter(p => p.latitude === null).map(p => {
                      const isPicking = pickingProject?.id === p.id;
                      return (
                        <div 
                          key={p.id}
                          style={{
                            padding: '12px 16px',
                            borderBottom: '1px solid var(--border-primary)',
                            background: isPicking ? 'rgba(245,158,11,0.05)' : 'transparent',
                            borderLeft: isPicking ? '4px solid var(--color-warning)' : '4px solid transparent'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600, fontSize: 14 }}>
                            <span style={{ color: 'var(--text-secondary)' }}>{p.name}</span>
                            <span style={{ fontFamily: 'monospace', color: 'var(--text-muted)' }}>{p.code}</span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Chưa có tọa độ</span>
                            <button 
                              className={`btn ${isPicking ? 'btn-secondary' : 'btn-primary'} btn-sm`}
                              style={{ padding: '4px 8px', fontSize: 12 }}
                              onClick={() => {
                                setPickingProject(isPicking ? null : p);
                                if (mapInstanceRef.current) {
                                  mapInstanceRef.current.setView([VN_DEFAULT_LAT, VN_DEFAULT_LNG], 6);
                                }
                              }}
                            >
                              {isPicking ? 'Hủy chọn' : '📍 Định vị'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Map Area */}
        <div style={{ flex: 1, height: '100%', position: 'relative', background: '#0e1220' }}>
          {leafletError ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', padding: 24, textAlign: 'center' }}>
              <AlertTriangle size={48} style={{ color: 'var(--color-warning)', marginBottom: 16 }} />
              <h3>Không thể tải thư viện Bản đồ Leaflet</h3>
              <p style={{ color: 'var(--text-secondary)', maxWidth: 400, marginTop: 8, fontSize: 14 }}>
                Hệ thống đang hoạt động ở chế độ ngoại tuyến và không thể tải thư viện bản đồ động từ CDN.
              </p>
              {/* Local Fallback View: Stylized Vector Map of Vietnam */}
              <div style={{ marginTop: 24, padding: 16, background: 'var(--bg-secondary)', border: '1px dashed var(--border-primary)', borderRadius: 'var(--radius-md)' }}>
                <p style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 600 }}>Dữ liệu tọa độ các dự án:</p>
                <div style={{ marginTop: 12, textAlign: 'left', maxHeight: 180, overflowY: 'auto' }}>
                  {projects.map(p => (
                    <div key={p.id} style={{ fontSize: 12, borderBottom: '1px solid var(--border-primary)', padding: '6px 0' }}>
                      <strong>{p.code}</strong> - {p.name}: {p.latitude !== null ? `${p.latitude}, ${p.longitude}` : 'Chưa định vị'}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : !leafletLoaded ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-muted)' }}>
              <Loader size={32} className="animate-spin" style={{ marginBottom: 12 }} />
              <span>Đang kết nối dịch vụ bản đồ vệ tinh GIS...</span>
            </div>
          ) : (
            <div ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />
          )}

          {/* Floating Selected Project Card */}
          {selectedProject && (
            <div 
              className="card animate-fadeIn" 
              style={{
                position: 'absolute',
                bottom: 24,
                left: 24,
                width: 380,
                zIndex: 1000,
                boxShadow: 'var(--shadow-lg)',
                border: '1px solid var(--border-hover)',
                background: 'rgba(17, 24, 39, 0.95)',
                backdropFilter: 'blur(16px)'
              }}
            >
              <div style={{ padding: 16, borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <span style={{ fontSize: 11, padding: '2px 6px', borderRadius: 4, background: 'rgba(59,130,246,0.1)', color: '#3b82f6', fontWeight: 600, textTransform: 'uppercase' }}>
                    {selectedProject.status}
                  </span>
                  <h3 style={{ margin: '6px 0 2px 0', fontSize: 16, fontWeight: 700 }}>{selectedProject.name}</h3>
                  <div style={{ fontSize: 12, color: 'var(--text-accent)', fontFamily: 'monospace' }}>Mã dự án: {selectedProject.code}</div>
                </div>
                <button 
                  className="btn btn-ghost btn-sm" 
                  style={{ padding: 4 }}
                  onClick={() => setSelectedProject(null)}
                >
                  <X size={16} />
                </button>
              </div>
              <div style={{ padding: 16 }}>
                {selectedProject.description && (
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16, lineHeight: 1.5 }}>
                    {selectedProject.description}
                  </p>
                )}
                
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 20 }}>
                  <div style={{ background: 'var(--bg-tertiary)', padding: 10, borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                    <FileText size={16} style={{ color: 'var(--color-primary)', marginBottom: 4 }} />
                    <div style={{ fontSize: 16, fontWeight: 700 }}>{selectedProject._count?.documents || 0}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Tài liệu</div>
                  </div>
                  <div style={{ background: 'var(--bg-tertiary)', padding: 10, borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                    <AlertTriangle size={16} style={{ color: 'var(--color-danger)', marginBottom: 4 }} />
                    <div style={{ fontSize: 16, fontWeight: 700 }}>{selectedProject._count?.issues || 0}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Issues</div>
                  </div>
                  <div style={{ background: 'var(--bg-tertiary)', padding: 10, borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                    <Users size={16} style={{ color: 'var(--color-success)', marginBottom: 4 }} />
                    <div style={{ fontSize: 16, fontWeight: 700 }}>{selectedProject._count?.members || 0}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Nhân sự</div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <button 
                    className="btn btn-secondary btn-sm" 
                    style={{ flex: 1, justifyContent: 'center' }}
                    onClick={() => handleSetActiveProject(selectedProject.id, selectedProject.name, '/documents')}
                  >
                    Tài liệu <ArrowRight size={12} />
                  </button>
                  <button 
                    className="btn btn-primary btn-sm" 
                    style={{ flex: 1, justifyContent: 'center' }}
                    onClick={() => handleSetActiveProject(selectedProject.id, selectedProject.name, '/viewer')}
                  >
                    BIM Viewer <ArrowRight size={12} />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Confirm Coordinates Modal */}
      {showConfirmModal && pickingProject && pickCoords && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="card animate-fadeIn" style={{ width: 420, padding: 0 }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>📍 Xác nhận Tọa độ Bản đồ</h3>
              <button 
                className="btn btn-ghost btn-sm" 
                onClick={() => { setShowConfirmModal(false); setPickCoords(null); }}
              >
                <X size={16} />
              </button>
            </div>
            <div style={{ padding: 20 }}>
              <p style={{ fontSize: 14, marginBottom: 16 }}>
                Bạn có chắc chắn muốn lưu tọa độ đã chọn cho dự án <strong>{pickingProject.name}</strong> ({pickingProject.code})?
              </p>
              
              <div style={{ background: 'var(--bg-tertiary)', padding: 12, borderRadius: 'var(--radius-sm)', marginBottom: 20 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Vĩ độ (Latitude):</span>
                  <strong style={{ fontFamily: 'monospace' }}>{pickCoords.lat.toFixed(6)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Kinh độ (Longitude):</span>
                  <strong style={{ fontFamily: 'monospace' }}>{pickCoords.lng.toFixed(6)}</strong>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button 
                  type="button" 
                  className="btn btn-secondary btn-sm" 
                  onClick={() => { setShowConfirmModal(false); setPickCoords(null); }}
                >
                  Hủy
                </button>
                <button 
                  type="button" 
                  className="btn btn-primary btn-sm" 
                  onClick={handleSaveCoordinate}
                >
                  Lưu tọa độ
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Toast Notification */}
      {toast && (
        <div style={{
          position: 'fixed',
          bottom: 24,
          right: 24,
          padding: '12px 20px',
          background: toast.includes('❌') ? 'rgba(239,68,68,0.95)' : 'rgba(16,185,129,0.95)',
          color: 'white',
          borderRadius: 'var(--radius-sm)',
          fontSize: 14,
          fontWeight: 500,
          zIndex: 99999,
          boxShadow: 'var(--shadow-lg)',
          animation: 'fadeIn 0.3s ease'
        }}>
          {toast}
        </div>
      )}
    </>
  );
}
