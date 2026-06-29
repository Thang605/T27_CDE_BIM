/**
 * ProjectsPage — Multi-project dashboard (Phase 3.13)
 */
import { useState, useEffect, useRef } from 'react'
import { FolderOpen, Plus, X, Users, FileText, AlertTriangle, ArrowRight, Building, Trash2, Edit2, MapPin } from 'lucide-react'
import { projectsApi, companiesApi } from '../services/api'
import { useNavigate, useLocation } from 'react-router-dom'
import Footer from '../components/Footer'

const STATUS_MAP: Record<string, { label: string; color: string }> = {
  ACTIVE: { label: 'Đang hoạt động', color: '#10b981' },
  ARCHIVED: { label: 'Lưu trữ', color: '#6b7280' },
  COMPLETED: { label: 'Hoàn thành', color: '#3b82f6' },
}

export default function ProjectsPage() {
  const [projects, setProjects] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const location = useLocation()
  const [showCreate, setShowCreate] = useState(location.state?.showCreate || false)
  const [isNewCompany, setIsNewCompany] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const navigate = useNavigate()

  const [companies, setCompanies] = useState<any[]>([])
  
  const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
  const isAdmin = currentUser.role === 'ADMIN'
  const isManager = currentUser.role === 'ADMIN' || currentUser.role === 'BIM_MANAGER'
  
  const [showEdit, setShowEdit] = useState(false)
  const [editingProject, setEditingProject] = useState<any | null>(null)

  const [editLat, setEditLat] = useState<string>('')
  const [editLng, setEditLng] = useState<string>('')
  const [showEditMap, setShowEditMap] = useState(false)

  const [createLat, setCreateLat] = useState<string>('')
  const [createLng, setCreateLng] = useState<string>('')
  const [showCreateMap, setShowCreateMap] = useState(false)

  const editMapRef = useRef<HTMLDivElement | null>(null);
  const editMapInstanceRef = useRef<any>(null);
  const editMarkerRef = useRef<any>(null);

  const createMapRef = useRef<HTMLDivElement | null>(null);
  const createMapInstanceRef = useRef<any>(null);
  const createMarkerRef = useRef<any>(null);

  useEffect(() => {
    if (editingProject) {
      setEditLat(editingProject.latitude !== null && editingProject.latitude !== undefined ? editingProject.latitude.toString() : '');
      setEditLng(editingProject.longitude !== null && editingProject.longitude !== undefined ? editingProject.longitude.toString() : '');
      setShowEditMap(false);
    }
  }, [editingProject]);

  useEffect(() => {
    if (showCreate) {
      setCreateLat('');
      setCreateLng('');
      setShowCreateMap(false);
    }
  }, [showCreate]);

  const handleEditCoordsChange = (latVal: string, lngVal: string) => {
    setEditLat(latVal);
    setEditLng(lngVal);
    
    const L = (window as any).L;
    if (!L || !editMapInstanceRef.current) return;

    const lat = parseFloat(latVal);
    const lng = parseFloat(lngVal);
    if (!isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      const newLatLng = [lat, lng];
      editMapInstanceRef.current.setView(newLatLng, editMapInstanceRef.current.getZoom());
      if (editMarkerRef.current) {
        editMarkerRef.current.setLatLng(newLatLng);
      } else {
        editMarkerRef.current = L.marker(newLatLng).addTo(editMapInstanceRef.current);
      }
    }
  };

  const handleCreateCoordsChange = (latVal: string, lngVal: string) => {
    setCreateLat(latVal);
    setCreateLng(lngVal);
    
    const L = (window as any).L;
    if (!L || !createMapInstanceRef.current) return;

    const lat = parseFloat(latVal);
    const lng = parseFloat(lngVal);
    if (!isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      const newLatLng = [lat, lng];
      createMapInstanceRef.current.setView(newLatLng, createMapInstanceRef.current.getZoom());
      if (createMarkerRef.current) {
        createMarkerRef.current.setLatLng(newLatLng);
      } else {
        createMarkerRef.current = L.marker(newLatLng).addTo(createMapInstanceRef.current);
      }
    }
  };

  useEffect(() => {
    if (!showEditMap || !editMapRef.current) {
      if (editMapInstanceRef.current) {
        editMapInstanceRef.current.remove();
        editMapInstanceRef.current = null;
        editMarkerRef.current = null;
      }
      return;
    }

    const L = (window as any).L;
    if (!L) return;

    const initialLat = editLat ? parseFloat(editLat) : 12.2388;
    const initialLng = editLng ? parseFloat(editLng) : 109.1967;
    const initialZoom = editLat && editLng ? 12 : 6;

    const map = L.map(editMapRef.current).setView([initialLat, initialLng], initialZoom);
    editMapInstanceRef.current = map;

    const streets = L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; <a href="https://carto.com/attributions">CARTO</a>',
      maxZoom: 20
    });
    const satellite = L.tileLayer('http://{s}.google.com/vt/lyrs=s,h&x={x}&y={y}&z={z}', {
      maxZoom: 20,
      subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
      attribution: '&copy; Google Maps'
    });

    satellite.addTo(map);

    // Force Leaflet to recalculate container bounds after modal renders to fix grey tile areas
    setTimeout(() => {
      map.invalidateSize();
    }, 200);

    L.control.layers({
      "Vệ tinh": satellite,
      "Đường phố": streets
    }).addTo(map);

    if (editLat && editLng) {
      editMarkerRef.current = L.marker([initialLat, initialLng]).addTo(map);
    }

    map.on('click', (e: any) => {
      const { lat, lng } = e.latlng;
      setEditLat(lat.toFixed(6));
      setEditLng(lng.toFixed(6));

      if (editMarkerRef.current) {
        editMarkerRef.current.setLatLng(e.latlng);
      } else {
        editMarkerRef.current = L.marker(e.latlng).addTo(map);
      }
    });

    return () => {
      if (editMapInstanceRef.current) {
        editMapInstanceRef.current.remove();
        editMapInstanceRef.current = null;
        editMarkerRef.current = null;
      }
    };
  }, [showEditMap]);

  useEffect(() => {
    if (!showCreateMap || !createMapRef.current) {
      if (createMapInstanceRef.current) {
        createMapInstanceRef.current.remove();
        createMapInstanceRef.current = null;
        createMarkerRef.current = null;
      }
      return;
    }

    const L = (window as any).L;
    if (!L) return;

    const initialLat = createLat ? parseFloat(createLat) : 12.2388;
    const initialLng = createLng ? parseFloat(createLng) : 109.1967;
    const initialZoom = createLat && createLng ? 12 : 6;

    const map = L.map(createMapRef.current).setView([initialLat, initialLng], initialZoom);
    createMapInstanceRef.current = map;

    const streets = L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; <a href="https://carto.com/attributions">CARTO</a>',
      maxZoom: 20
    });
    const satellite = L.tileLayer('http://{s}.google.com/vt/lyrs=s,h&x={x}&y={y}&z={z}', {
      maxZoom: 20,
      subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
      attribution: '&copy; Google Maps'
    });

    satellite.addTo(map);

    // Force Leaflet to recalculate container bounds after modal renders to fix grey tile areas
    setTimeout(() => {
      map.invalidateSize();
    }, 200);

    L.control.layers({
      "Vệ tinh": satellite,
      "Đường phố": streets
    }).addTo(map);

    if (createLat && createLng) {
      createMarkerRef.current = L.marker([initialLat, initialLng]).addTo(map);
    }

    map.on('click', (e: any) => {
      const { lat, lng } = e.latlng;
      setCreateLat(lat.toFixed(6));
      setCreateLng(lng.toFixed(6));

      if (createMarkerRef.current) {
        createMarkerRef.current.setLatLng(e.latlng);
      } else {
        createMarkerRef.current = L.marker(e.latlng).addTo(map);
      }
    });

    return () => {
      if (createMapInstanceRef.current) {
        createMapInstanceRef.current.remove();
        createMapInstanceRef.current = null;
        createMarkerRef.current = null;
      }
    };
  }, [showCreateMap]);

  const fetchProjects = async () => {
    setLoading(true)
    try { 
      setProjects(await projectsApi.list()) 
      setCompanies(await companiesApi.list())
    } catch { /* silent */ }
    setLoading(false)
  }
  useEffect(() => { fetchProjects() }, [])

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const fd = new FormData(e.currentTarget)
    try {
      let companyId = fd.get('companyId') as string;
      if (companyId === 'NEW') {
        const newCompanyName = fd.get('newCompanyName') as string;
        if (!newCompanyName) throw new Error('Vui lòng nhập tên đơn vị mới');
        const newCompany = await companiesApi.create({ name: newCompanyName });
        companyId = newCompany.id;
      }
      const eastingStr = fd.get('mapEasting') as string;
      const northingStr = fd.get('mapNorthing') as string;
      const heightStr = fd.get('mapHeight') as string;
      const mapCrs = fd.get('mapCrs') as string || null;
      const latStr = fd.get('latitude') as string;
      const lngStr = fd.get('longitude') as string;

      const mapEasting = eastingStr ? parseFloat(eastingStr) : null;
      const mapNorthing = northingStr ? parseFloat(northingStr) : null;
      const mapHeight = heightStr ? parseFloat(heightStr) : null;
      const latitude = latStr ? parseFloat(latStr) : null;
      const longitude = lngStr ? parseFloat(lngStr) : null;

      await projectsApi.create({
        name: fd.get('name') as string,
        code: (fd.get('code') as string).toUpperCase(),
        description: fd.get('description') as string,
        address: fd.get('address') as string,
        companyId,
        latitude,
        longitude,
        mapEasting,
        mapNorthing,
        mapHeight,
        mapCrs,
      } as any)
      setShowCreate(false); setIsNewCompany(false); setToast('✅ Đã tạo dự án mới'); fetchProjects()
    } catch (err: any) { setToast(`❌ ${err.message}`) }
    setTimeout(() => setToast(null), 3000)
  }

  const handleEdit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingProject) return;
    const fd = new FormData(e.currentTarget);
    try {
      const name = fd.get('name') as string;
      const description = fd.get('description') as string;
      const status = fd.get('status') as string;
      const latStr = fd.get('latitude') as string;
      const lngStr = fd.get('longitude') as string;
      
      const latitude = latStr ? parseFloat(latStr) : null;
      const longitude = lngStr ? parseFloat(lngStr) : null;

      const eastingStr = fd.get('mapEasting') as string;
      const northingStr = fd.get('mapNorthing') as string;
      const heightStr = fd.get('mapHeight') as string;
      const mapCrs = fd.get('mapCrs') as string || null;

      const mapEasting = eastingStr ? parseFloat(eastingStr) : null;
      const mapNorthing = northingStr ? parseFloat(northingStr) : null;
      const mapHeight = heightStr ? parseFloat(heightStr) : null;

      await projectsApi.update(editingProject.id, {
        name,
        description,
        address: fd.get('address') as string,
        status,
        latitude,
        longitude,
        mapEasting,
        mapNorthing,
        mapHeight,
        mapCrs,
      });
      setShowEdit(false);
      setEditingProject(null);
      setToast('✅ Đã cập nhật thông tin dự án');
      fetchProjects();
    } catch (err: any) {
      setToast(`❌ ${err.message}`);
    }
    setTimeout(() => setToast(null), 3000);
  };

  const handleSetActive = (id: string, name: string) => {
    localStorage.setItem('activeProjectId', id);
    localStorage.setItem('activeProjectName', name);
    navigate('/dashboard')
  }

  const cardColors = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4', '#ef4444']

  return (
    <>
      <header className="topbar">
        <h1 className="topbar-title"><FolderOpen size={20} style={{ marginRight: 8, verticalAlign: 'middle' }} />Quản lý dự án</h1>
        <div className="topbar-actions">
          {isManager && (
            <button className="btn btn-primary btn-sm" onClick={() => setShowCreate(true)}><Plus size={14} /> Tạo dự án</button>
          )}
        </div>
      </header>
      <div className="page-content animate-fadeIn">
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Đang tải...</div>
        ) : projects.length === 0 ? (
          <div style={{ padding: 60, textAlign: 'center' }}>
            <FolderOpen size={48} style={{ color: 'var(--text-muted)', opacity: 0.3, marginBottom: 12 }} />
            <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>Chưa có dự án nào</div>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 20 }}>
            {projects.map((p, i) => {
              const color = cardColors[i % cardColors.length]; const active = localStorage.getItem('activeProjectId') === p.id
              return (
                <div key={p.id} className="card" style={{ overflow: 'hidden', cursor: 'pointer', border: active ? `2px solid ${color}` : undefined }}
                  onClick={() => handleSetActive(p.id, p.name)}>
                  <div style={{ height: 4, background: `linear-gradient(90deg, ${color}, ${color}88)` }} />
                  <div style={{ padding: 24 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                      <div>
                        <div style={{ fontSize: 18, fontWeight: 700 }}>{p.name}</div>
                        <div style={{ fontSize: 13, color: 'var(--text-accent)', fontFamily: 'monospace', marginTop: 2 }}>{p.code}</div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ padding: '3px 10px', borderRadius: 100, fontSize: 11, fontWeight: 600, background: `${STATUS_MAP[p.status]?.color || '#666'}20`, color: STATUS_MAP[p.status]?.color || '#666' }}>
                          {STATUS_MAP[p.status]?.label || p.status}
                        </span>
                        {isManager && (
                          <button
                            className="btn btn-ghost btn-sm"
                            style={{ color: 'var(--color-primary)', padding: '4px' }}
                            title="Chỉnh sửa dự án"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingProject(p);
                              setShowEdit(true);
                            }}
                          >
                            <Edit2 size={16} />
                          </button>
                        )}
                        <button 
                          className="btn btn-ghost btn-sm" 
                          style={{ color: '#ef4444', padding: '4px' }}
                          title="Xóa dự án"
                          onClick={async (e) => {
                            e.stopPropagation();
                            if (!isAdmin) {
                              setToast('❌ Bạn không có quyền xóa dự án. Chỉ Admin mới có thể thực hiện thao tác này.');
                              setTimeout(() => setToast(null), 3000);
                              return;
                            }
                            if (!confirm(`CẢNH BÁO: Bạn có chắc chắn muốn xóa dự án "${p.name}"?\n(Dự án có tài liệu hoặc issue sẽ không thể xóa được)`)) return;
                            try {
                              await projectsApi.delete(p.id);
                              setToast('✅ Đã xóa dự án');
                              if (localStorage.getItem('activeProjectId') === p.id) {
                                localStorage.removeItem('activeProjectId');
                                localStorage.removeItem('activeProjectName');
                              }
                              fetchProjects();
                            } catch (err: any) {
                              setToast(`❌ ${err.message}`);
                            }
                            setTimeout(() => setToast(null), 3000);
                          }}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                    {p.description && <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12, lineHeight: 1.5 }}>{p.description}</div>}
                    {p.address && <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 6 }}><MapPin size={14} /> {p.address}</div>}
                    <div style={{ display: 'flex', gap: 16, fontSize: 13, color: 'var(--text-muted)' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><FileText size={14} /> {p._count?.documents || 0}</span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><AlertTriangle size={14} /> {p._count?.issues || 0}</span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Users size={14} /> {p._count?.members || 0}</span>
                    </div>
                    {active && <div style={{ marginTop: 12, fontSize: 11, fontWeight: 700, color, display: 'flex', alignItems: 'center', gap: 4 }}>● Đang hoạt động <ArrowRight size={12} /></div>}
                  </div>
                </div>
              )
            })}
          </div>
        )}
        <Footer />
      </div>

      {/* Edit Project Modal */}
      {showEdit && editingProject && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="card animate-fadeIn" style={{ width: showEditMap ? 960 : 480, maxWidth: '95vw', padding: 0, transition: 'width 0.3s ease' }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>✏️ Chỉnh sửa dự án</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => { setShowEdit(false); setEditingProject(null); }}><X size={16} /></button>
            </div>
            
            <div style={{ display: 'flex', flexDirection: 'row' }}>
              <div style={{ width: showEditMap ? 480 : '100%', flexShrink: 0 }}>
                <form onSubmit={handleEdit} style={{ padding: 20 }}>
                  <div style={{ marginBottom: 16 }}>
                    <label className="form-label">Tên dự án *</label>
                    <input name="name" required defaultValue={editingProject.name} className="form-input" />
                  </div>
                  <div style={{ marginBottom: 16 }}>
                    <label className="form-label">Trạng thái *</label>
                    <select name="status" defaultValue={editingProject.status} required className="form-select">
                      <option value="ACTIVE">Đang hoạt động</option>
                      <option value="COMPLETED">Hoàn thành</option>
                      <option value="ARCHIVED">Lưu trữ</option>
                    </select>
                  </div>
                  <div style={{ marginBottom: 16 }}>
                    <label className="form-label">Mô tả</label>
                    <textarea name="description" rows={3} defaultValue={editingProject.description || ''} className="form-input" style={{ resize: 'vertical' }} />
                  </div>
                  <div style={{ marginBottom: 16 }}>
                    <label className="form-label">Địa chỉ</label>
                    <input name="address" defaultValue={editingProject.address || ''} placeholder="VD: 123 Đường ABC, Quận X..." className="form-input" />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
                    <div>
                      <label className="form-label">Vĩ độ (Latitude)</label>
                      <input name="latitude" type="number" step="any" min="-90" max="90" value={editLat} onChange={(e) => handleEditCoordsChange(e.target.value, editLng)} placeholder="VD: 12.2388" className="form-input" />
                    </div>
                    <div>
                      <label className="form-label">Kinh độ (Longitude)</label>
                      <input name="longitude" type="number" step="any" min="-180" max="180" value={editLng} onChange={(e) => handleEditCoordsChange(editLat, e.target.value)} placeholder="VD: 109.1967" className="form-input" />
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
                    <div>
                      <label className="form-label">VN-2000 X (Northing) Gốc</label>
                      <input name="mapNorthing" type="number" step="any" defaultValue={editingProject.mapNorthing !== null && editingProject.mapNorthing !== undefined ? editingProject.mapNorthing : ''} placeholder="VD: 2100502.12" className="form-input" />
                    </div>
                    <div>
                      <label className="form-label">VN-2000 Y (Easting) Gốc</label>
                      <input name="mapEasting" type="number" step="any" defaultValue={editingProject.mapEasting !== null && editingProject.mapEasting !== undefined ? editingProject.mapEasting : ''} placeholder="VD: 500203.45" className="form-input" />
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
                    <div>
                      <label className="form-label">Cao độ Z Gốc</label>
                      <input name="mapHeight" type="number" step="any" defaultValue={editingProject.mapHeight !== null && editingProject.mapHeight !== undefined ? editingProject.mapHeight : ''} placeholder="VD: 12.5" className="form-input" />
                    </div>
                    <div>
                      <label className="form-label">Góc xoay dự án (độ)</label>
                      <input name="mapCrs" type="number" step="any" defaultValue={editingProject.mapCrs || ''} placeholder="VD: 15.0" className="form-input" />
                    </div>
                  </div>
                  <div style={{ marginBottom: 20 }}>
                    <button type="button" className="btn btn-secondary btn-sm" style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }} onClick={() => setShowEditMap(!showEditMap)}>
                      <MapPin size={14} /> {showEditMap ? 'Ẩn bản đồ' : 'Chọn vị trí trực quan trên bản đồ'}
                    </button>
                  </div>
                  <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setShowEdit(false); setEditingProject(null); }}>Hủy</button>
                    <button type="submit" className="btn btn-primary btn-sm">Lưu thay đổi</button>
                  </div>
                </form>
              </div>
              
              {showEditMap && (
                <div style={{ flex: 1, borderLeft: '1px solid var(--border-primary)', padding: 20, display: 'flex', flexDirection: 'column' }}>
                  <div ref={editMapRef} style={{ width: '100%', flex: 1, minHeight: 400, borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-primary)', zIndex: 1 }} />
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 12, textAlign: 'center' }}>
                    Click chuột trên bản đồ để chọn tọa độ dự án
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create Project Modal */}
      {showCreate && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="card animate-fadeIn" style={{ width: showCreateMap ? 960 : 480, maxWidth: '95vw', padding: 0, transition: 'width 0.3s ease' }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>🆕 Tạo dự án mới</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowCreate(false)}><X size={16} /></button>
            </div>
            
            <div style={{ display: 'flex', flexDirection: 'row' }}>
              <div style={{ width: showCreateMap ? 480 : '100%', flexShrink: 0 }}>
                <form onSubmit={handleCreate} style={{ padding: 20 }}>
                  <div style={{ marginBottom: 16 }}>
                    <label className="form-label">Đơn vị chủ quản *</label>
                    <select name="companyId" required className="form-select" onChange={(e) => setIsNewCompany(e.target.value === 'NEW')}>
                      <option value="">-- Chọn Đơn vị --</option>
                      {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                      <option value="NEW" style={{ fontWeight: 'bold', color: 'var(--color-primary)' }}>+ Tạo đơn vị mới...</option>
                    </select>
                  </div>
                  {isNewCompany && (
                    <div style={{ marginBottom: 16, padding: 12, background: 'rgba(59,130,246,0.05)', border: '1px dashed var(--color-primary)', borderRadius: 'var(--radius-sm)' }}>
                      <label className="form-label">Tên đơn vị mới *</label>
                      <input name="newCompanyName" required placeholder="VD: Công ty CP Xây dựng ABC" className="form-input" />
                    </div>
                  )}
                  <div style={{ marginBottom: 16 }}><label className="form-label">Tên dự án *</label><input name="name" required placeholder="VD: Khu đô thị Sunrise - Phase 2" className="form-input" /></div>
                  <div style={{ marginBottom: 16 }}><label className="form-label">Mã dự án *</label><input name="code" required placeholder="VD: PRJ02" className="form-input" style={{ textTransform: 'uppercase' }} pattern="[A-Za-z0-9_]+" /></div>
                  <div style={{ marginBottom: 16 }}><label className="form-label">Mô tả</label><textarea name="description" rows={3} placeholder="Mô tả ngắn gọn về dự án..." className="form-input" style={{ resize: 'vertical' }} /></div>
                  <div style={{ marginBottom: 16 }}><label className="form-label">Địa chỉ</label><input name="address" placeholder="VD: 123 Đường ABC, Quận X..." className="form-input" /></div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
                    <div>
                      <label className="form-label">Vĩ độ (Latitude)</label>
                      <input name="latitude" type="number" step="any" min="-90" max="90" value={createLat} onChange={(e) => handleCreateCoordsChange(e.target.value, createLng)} placeholder="VD: 12.2388" className="form-input" />
                    </div>
                    <div>
                      <label className="form-label">Kinh độ (Longitude)</label>
                      <input name="longitude" type="number" step="any" min="-180" max="180" value={createLng} onChange={(e) => handleCreateCoordsChange(createLat, e.target.value)} placeholder="VD: 109.1967" className="form-input" />
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
                    <div>
                      <label className="form-label">VN-2000 X (Northing) Gốc</label>
                      <input name="mapNorthing" type="number" step="any" placeholder="VD: 2100502.12" className="form-input" />
                    </div>
                    <div>
                      <label className="form-label">VN-2000 Y (Easting) Gốc</label>
                      <input name="mapEasting" type="number" step="any" placeholder="VD: 500203.45" className="form-input" />
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
                    <div>
                      <label className="form-label">Cao độ Z Gốc</label>
                      <input name="mapHeight" type="number" step="any" placeholder="VD: 12.5" className="form-input" />
                    </div>
                    <div>
                      <label className="form-label">Góc xoay dự án (độ)</label>
                      <input name="mapCrs" type="number" step="any" placeholder="VD: 15.0" className="form-input" />
                    </div>
                  </div>
                  <div style={{ marginBottom: 20 }}>
                    <button type="button" className="btn btn-secondary btn-sm" style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }} onClick={() => setShowCreateMap(!showCreateMap)}>
                      <MapPin size={14} /> {showCreateMap ? 'Ẩn bản đồ' : 'Chọn vị trí trực quan trên bản đồ'}
                    </button>
                  </div>
                  <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowCreate(false)}>Hủy</button>
                    <button type="submit" className="btn btn-primary btn-sm"><Plus size={14} /> Tạo dự án</button>
                  </div>
                </form>
              </div>
              
              {showCreateMap && (
                <div style={{ flex: 1, borderLeft: '1px solid var(--border-primary)', padding: 20, display: 'flex', flexDirection: 'column' }}>
                  <div ref={createMapRef} style={{ width: '100%', flex: 1, minHeight: 400, borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-primary)', zIndex: 1 }} />
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 12, textAlign: 'center' }}>
                    Click chuột trên bản đồ để chọn tọa độ dự án
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {toast && <div style={{ position: 'fixed', bottom: 24, right: 24, padding: '12px 20px', background: toast.includes('✅') ? 'rgba(16,185,129,0.95)' : 'rgba(239,68,68,0.95)', color: 'white', borderRadius: 'var(--radius-sm)', fontSize: 14, fontWeight: 500, zIndex: 200, boxShadow: 'var(--shadow-lg)', animation: 'fadeIn 0.3s ease' }}>{toast}</div>}
    </>
  )
}
