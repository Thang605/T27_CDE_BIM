# Handoff Report: GIS Map Integration Analysis & Implementation Plan

This report outlines the analysis and proposed implementation steps for integrating GIS Map capabilities into the CDE-OpenBIM application.

---

## 1. Observation

Based on direct inspection of the codebase, we observed the following:

1. **Database Schema (`server/prisma/schema.prisma`)**:
   - Lines 77-97: The `Project` model definition does not contain any fields for latitude or longitude coordinates:
     ```prisma
     model Project {
       id          String        @id @default(uuid())
       name        String
       code        String        @unique  // e.g., "PRJ01"
       description String?
       status      ProjectStatus @default(ACTIVE)
       companyId   String        @map("company_id")
       driveRootId String?       @map("drive_root_id") // Google Drive folder ID
       createdAt   DateTime      @default(now()) @map("created_at")
       updatedAt   DateTime      @updatedAt @map("updated_at")
       // ... relations ...
     }
     ```

2. **Backend Project Routes (`server/src/routes/project.routes.ts`)**:
   - Lines 100-116: The `PATCH /api/projects/:id` endpoint only accepts and updates `name`, `description`, and `status`. It has no fields or validation logic for geo-coordinates:
     ```typescript
     projectRouter.patch('/:id', requirePermission('project:edit') as any, async (req: AuthRequest, res) => {
       try {
         const { name, description, status } = req.body;
         const project = await prisma.project.update({
           where: { id: req.params.id as string },
           data: {
             ...(name && { name }),
             ...(description !== undefined && { description }),
             ...(status && { status }),
           },
         });
         res.json(project);
       } catch (err: any) {
         res.status(400).json({ error: err.message });
       }
     });
     ```

3. **Frontend Packages (`client/package.json`)**:
   - Lines 11-20: The list of dependencies includes `@thatopen/components`, `@thatopen/fragments`, `lucide-react`, `react`, `react-router-dom`, `three`, and `web-ifc`. **No map libraries** (such as `leaflet`, `react-leaflet`, `mapbox-gl`, etc.) are installed.

4. **Frontend Navigation and Routes (`client/src/App.tsx`)**:
   - Lines 35-66: The sidebar navigation contains links for Dashboard, Tài liệu, BIM 3D Viewer, Va chạm & Issues, Phiếu yêu cầu (RFI), Quản lý Dự án, Quản lý Đơn vị, and Cài đặt. There is no Map link.
   - Lines 160-176: The routing configuration list lacks any route matching `/map`.

5. **Project Management Flow (`client/src/pages/ProjectsPage.tsx`)**:
   - There is no modal or form in the frontend to edit/update an existing project's fields (such as coordinates, name, or description). The page only supports project creation and project deletion.

6. **Frontend API Client (`client/src/services/api.ts`)**:
   - Lines 227-248: `projectsApi.update(id, data)` is already fully implemented, forwarding requests to the PATCH endpoint.

---

## 2. Logic Chain

1. **Storage Proposal**:
   - To store GIS location data, the `Project` model in `schema.prisma` should be expanded to include `latitude` and `longitude` fields as optional floating-point numbers (`Float?`). Since the backend provider is SQLite, this maps directly to SQLite's `REAL` data type.
   
2. **API Updates**:
   - The `PATCH /api/projects/:id` endpoint must be modified to read `latitude` and `longitude` from the request body.
   - To prevent corrupted or invalid data, the backend must validate that coordinates fit geographic bounds: latitude between `-90` and `90` degrees, longitude between `-180` and `180` degrees.
   - The `POST /api/projects/` endpoint should also be updated with optional coordinates.

3. **Frontend Map Library Strategy under CODE_ONLY Network Mode**:
   - Because we cannot download external libraries at compile-time (and to ensure robustness in air-gapped/offline intranet deployments), installing Leaflet npm packages is not viable.
   - **Proposed Solution**: Build a hybrid React component `MapPage.tsx` that:
     1. **Online mode**: Attempts to dynamically load Leaflet's CSS and JS from a CDN (`unpkg.com`) via DOM manipulation. If successful, it initializes a fully-featured Leaflet Map using OpenStreetMap tiles.
     2. **Offline fallback**: If loading fails (due to timeout, offline status, or sandbox blocks), it falls back to a custom, self-contained SVG map of Vietnam.
   - Coordinates are mapped to the SVG viewbox dynamically using a linear conversion formula based on Vietnam's coordinate boundaries.

4. **Default Coordinate Configuration**:
   - A configuration constant `DEFAULT_MAP_CENTER` representing Da Nang, Vietnam (`[16.0544, 108.2022]`) is selected as the default map center because it sits geographically in the center of Vietnam.
   - Projects without coordinates must not be plotted at `[0, 0]` or at the default center to prevent stacking. Instead, they will be listed in a sidebar designated as "Dự án chưa định vị" (Unpositioned Projects) with a "Định vị" button to prompt location assignment.

5. **UX and Navigation Flow**:
   - The Map navigation page will show a sidebar listing mapped and unmapped projects.
   - Clicking a marker on the Leaflet map (or clicking a point on the fallback SVG map) displays a popover / details card containing the project name, code, status, description, and document/issue/member counts.
   - The details card includes actionable links to:
     - **Vào Dashboard**: Triggers `localStorage.setItem('activeProjectId', project.id)` and routes to `/dashboard`.
     - **Tài liệu**: Sets active project and routes to `/documents`.
     - **BIM 3D Viewer**: Sets active project and routes to `/viewer`.

---

## 3. Caveats

1. **Intranet/Offline Client Browser limitations**: If the client browser is offline or running on a strictly firewalled intranet, the Leaflet CDN script will fail to load. In this scenario, the user will be presented with the custom interactive SVG map. The SVG map is styled to look professional, but it does not support zooming and panning to detailed street levels.
2. **SVG coordinate projection accuracy**: The conversion from geographic coordinates to 2D SVG coordinates uses simple linear equirectangular projection. This works well for the scale of Vietnam but does not account for the Earth's curvature.

---

## 4. Conclusion & Proposed Code Modifications

Here is the exact list of files to modify, alongside the proposed source code changes:

### A. Database Schema
**File to modify**: `server/prisma/schema.prisma`

Add `latitude` and `longitude` fields to the `Project` model (around line 85):

```prisma
<<<<
  driveRootId String?       @map("drive_root_id") // Google Drive folder ID
  createdAt   DateTime      @default(now()) @map("created_at")
  updatedAt   DateTime      @updatedAt @map("updated_at")
====
  driveRootId String?       @map("drive_root_id") // Google Drive folder ID
  latitude    Float?
  longitude   Float?
  createdAt   DateTime      @default(now()) @map("created_at")
  updatedAt   DateTime      @updatedAt @map("updated_at")
>>>>
```

---

### B. Backend API Routes
**File to modify**: `server/src/routes/project.routes.ts`

Update project creation validation and the `PATCH` endpoint to parse and validate geo-coordinates:

```typescript
// lines 57-62: update validation schema
const createProjectSchema = z.object({
  name: z.string().min(1).max(200),
  code: z.string().min(2).max(20).regex(/^[A-Z0-9]+$/, 'Code must be uppercase alphanumeric'),
  description: z.string().optional(),
  companyId: z.string().uuid(),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
});

// Update POST /api/projects
// inside line 79 prisma.project.create:
    const project = await prisma.project.create({
      data: {
        name: parsed.data.name,
        code: parsed.data.code,
        description: parsed.data.description,
        companyId,
        latitude: parsed.data.latitude,
        longitude: parsed.data.longitude,
      },
    });

// Update PATCH /api/projects/:id
projectRouter.patch('/:id', requirePermission('project:edit') as any, async (req: AuthRequest, res) => {
  try {
    const { name, description, status, latitude, longitude } = req.body;
    
    // Bounds Validation
    if (latitude !== undefined && latitude !== null) {
      const lat = Number(latitude);
      if (isNaN(lat) || lat < -90 || lat > 90) {
        res.status(400).json({ error: 'Latitude must be a number between -90 and 90' });
        return;
      }
    }
    if (longitude !== undefined && longitude !== null) {
      const lng = Number(longitude);
      if (isNaN(lng) || lng < -180 || lng > 180) {
        res.status(400).json({ error: 'Longitude must be a number between -180 and 180' });
        return;
      }
    }

    const project = await prisma.project.update({
      where: { id: req.params.id as string },
      data: {
        ...(name && { name }),
        ...(description !== undefined && { description }),
        ...(status && { status }),
        ...(latitude !== undefined && { latitude: latitude === null ? null : Number(latitude) }),
        ...(longitude !== undefined && { longitude: longitude === null ? null : Number(longitude) }),
      },
    });
    res.json(project);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});
```

---

### C. Frontend Routing & Sidebar
**File to modify**: `client/src/App.tsx`

Import `MapPin` from `lucide-react`, add the sidebar link, and configure the route mapping:

```typescript
// Line 3: Add MapPin to imports
import { LayoutDashboard, FileText, Box, AlertTriangle, Settings, LogOut, FolderOpen, Bot, Building, FileQuestion, MapPin } from 'lucide-react'
import MapPage from './pages/MapPage' // Import the new MapPage component

// Sidebar: Under "Hệ thống" section (Lines 56-65)
        <div className="nav-section-label">Hệ thống</div>
        <NavLink to="/map" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <MapPin /> Bản đồ Dự án
        </NavLink>
        <NavLink to="/projects" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <FolderOpen /> Quản lý Dự án
        </NavLink>

// App router: Add Route inside MainLayout wrapper (Lines 160-176)
          <Route element={<MainLayout onLogout={handleLogout} />}>
            <Route path="/" element={<Navigate to="/portal" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/projects" element={<ProjectsPage />} />
            <Route path="/companies" element={<CompaniesPage />} />
            <Route path="/documents" element={<DocumentsPage />} />
            <Route path="/viewer" element={<ViewerPage />} />
            <Route path="/issues" element={<IssuesPage />} />
            <Route path="/rfi" element={<RfiPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/map" element={<MapPage />} />
          </Route>
```

---

### D. Adding Coordinate Editing to Projects Page
**File to modify**: `client/src/pages/ProjectsPage.tsx`

Allow administrators or project managers to update project information (including coordinates) via a Project Edit Modal:

```typescript
// Import Edit2 icon from lucide-react (Line 5)
import { FolderOpen, Plus, X, Users, FileText, AlertTriangle, ArrowRight, Building, Trash2, Edit2, Check } from 'lucide-react'

// Add edit modal state to ProjectsPage:
  const [showEdit, setShowEdit] = useState(false)
  const [editingProject, setEditingProject] = useState<any>(null)

// Add edit button next to delete icon in project cards (Lines 96-124):
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <button 
                            className="btn btn-ghost btn-sm" 
                            style={{ color: 'var(--text-secondary)', padding: '4px' }}
                            title="Sửa thông tin"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingProject(p);
                              setShowEdit(true);
                            }}
                          >
                            <Edit2 size={16} />
                          </button>
                          <button 
                            className="btn btn-ghost btn-sm" 
                            style={{ color: '#ef4444', padding: '4px' }}
                            title="Xóa dự án"
                            onClick={async (e) => { /* delete action */ }}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>

// Form submission handler for editing:
  const handleUpdate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      const lat = fd.get('latitude') ? Number(fd.get('latitude')) : null;
      const lng = fd.get('longitude') ? Number(fd.get('longitude')) : null;
      
      await projectsApi.update(editingProject.id, {
        name: fd.get('name') as string,
        description: fd.get('description') as string,
        status: fd.get('status') as string,
        latitude: lat,
        longitude: lng,
      });
      setShowEdit(false);
      setToast('✅ Đã cập nhật dự án thành công');
      fetchProjects();
    } catch (err: any) {
      setToast(`❌ ${err.message}`);
    }
    setTimeout(() => setToast(null), 3000);
  }

// Edit Modal HTML (to render in return body):
      {showEdit && editingProject && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="card animate-fadeIn" style={{ width: 480, padding: 0 }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>✏️ Chỉnh sửa thông tin Dự án</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowEdit(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleUpdate} style={{ padding: 20 }}>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Tên dự án *</label>
                <input name="name" required defaultValue={editingProject.name} className="form-input" />
              </div>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Trạng thái *</label>
                <select name="status" defaultValue={editingProject.status} className="form-select">
                  <option value="ACTIVE">Đang hoạt động</option>
                  <option value="COMPLETED">Hoàn thành</option>
                  <option value="ARCHIVED">Lưu trữ</option>
                </select>
              </div>
              <div style={{ marginBottom: 16 }}>
                <label className="form-label">Mô tả</label>
                <textarea name="description" rows={3} defaultValue={editingProject.description || ''} className="form-input" />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 20 }}>
                <div>
                  <label className="form-label">Vĩ độ (Latitude)</label>
                  <input name="latitude" type="number" step="any" min="-90" max="90" placeholder="VD: 16.0544" defaultValue={editingProject.latitude ?? ''} className="form-input" />
                </div>
                <div>
                  <label className="form-label">Kinh độ (Longitude)</label>
                  <input name="longitude" type="number" step="any" min="-180" max="180" placeholder="VD: 108.2022" defaultValue={editingProject.longitude ?? ''} className="form-input" />
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowEdit(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary btn-sm"><Check size={14} /> Lưu thay đổi</button>
              </div>
            </form>
          </div>
        </div>
      )}
```

---

### E. Frontend Map Page
**New File to create**: `client/src/pages/MapPage.tsx`

This React component dynamically loads Leaflet (for high-fidelity online mapping) and provides an offline fallback to a self-contained SVG map of Vietnam with regional coordinates matching:

```tsx
import { useState, useEffect, useRef } from 'react'
import { MapPin, Globe, FolderOpen, FileText, AlertTriangle, Users, Navigation, X } from 'lucide-react'
import { projectsApi } from '../services/api'
import { useNavigate } from 'react-router-dom'

const DEFAULT_MAP_CENTER = { lat: 16.0544, lng: 108.2022 } // Da Nang, Vietnam
const DEFAULT_MAP_ZOOM = 6

export default function MapPage() {
  const [projects, setProjects] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedProject, setSelectedProject] = useState<any>(null)
  
  // Map library dynamic loading states
  const [leafletLoaded, setLeafletLoaded] = useState(false)
  const [useFallback, setUseFallback] = useState(false)
  
  const mapContainerRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<any>(null)
  const markersRef = useRef<any[]>([])
  const navigate = useNavigate()

  // 1. Fetch projects
  useEffect(() => {
    projectsApi.list()
      .then(data => setProjects(data))
      .catch(err => console.error(err))
      .finally(() => setLoading(false))
  }, [])

  // 2. Dynamically load Leaflet CDN assets (works if online)
  useEffect(() => {
    if ((window as any).L) {
      setLeafletLoaded(true)
      return
    }

    const cssLink = document.createElement('link')
    cssLink.rel = 'stylesheet'
    cssLink.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'
    cssLink.id = 'leaflet-css'
    document.head.appendChild(cssLink)

    const jsScript = document.createElement('script')
    jsScript.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
    jsScript.id = 'leaflet-js'
    jsScript.onload = () => setLeafletLoaded(true)
    jsScript.onerror = () => {
      console.warn('Leaflet load failed, using SVG fallback')
      setUseFallback(true)
    }
    document.body.appendChild(jsScript)
  }, [])

  // 3. Initialize Leaflet Map once loaded
  useEffect(() => {
    if (!leafletLoaded || useFallback || !mapContainerRef.current || loading) return

    const L = (window as any).L
    if (!L) return

    // Clear old instance if any
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove()
    }

    // Initialize Map
    const map = L.map(mapContainerRef.current).setView(
      [DEFAULT_MAP_CENTER.lat, DEFAULT_MAP_CENTER.lng], 
      DEFAULT_MAP_ZOOM
    )
    mapInstanceRef.current = map

    // OpenStreetMap dark styled tile layer
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO'
    }).addTo(map)

    // Clear and redraw markers
    markersRef.current.forEach(m => m.remove())
    markersRef.current = []

    const mappedProjects = projects.filter(p => p.latitude !== null && p.longitude !== null)

    mappedProjects.forEach(project => {
      const marker = L.marker([project.latitude, project.longitude]).addTo(map)
      
      // Popup binding
      marker.on('click', () => {
        setSelectedProject(project)
      })

      markersRef.current.push(marker)
    })

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove()
        mapInstanceRef.current = null
      }
    }
  }, [leafletLoaded, useFallback, projects, loading])

  // Map panning control helper
  const centerOnProject = (project: any) => {
    setSelectedProject(project)
    if (!useFallback && mapInstanceRef.current && (window as any).L) {
      mapInstanceRef.current.setView([project.latitude, project.longitude], 12)
    }
  }

  // Active Project Context Setter
  const handleEnterProject = (project: any, targetPath: string) => {
    localStorage.setItem('activeProjectId', project.id)
    localStorage.setItem('activeProjectName', project.name)
    navigate(targetPath)
  }

  // Linear projections for offline vector SVG map of Vietnam
  // Approx bounds: Lat: [8.0, 24.0] ; Lng: [101.5, 110.0]
  const mapLatToY = (lat: number) => {
    const minLat = 8.0, maxLat = 24.0, height = 550
    return height - ((lat - minLat) / (maxLat - minLat)) * height
  }
  const mapLngToX = (lng: number) => {
    const minLng = 101.5, maxLng = 110.0, width = 280
    return ((lng - minLng) / (maxLng - minLng)) * width
  }

  const mappedProjects = projects.filter(p => p.latitude !== null && p.longitude !== null)
  const unmappedProjects = projects.filter(p => p.latitude === null || p.longitude === null)

  return (
    <>
      <header className="topbar">
        <h1 className="topbar-title">
          <Globe size={20} style={{ marginRight: 8, verticalAlign: 'middle' }} />
          Bản đồ Dự án (GIS Map)
        </h1>
      </header>

      <div className="page-content animate-fadeIn" style={{ display: 'flex', gap: 20, height: 'calc(100vh - 120px)', padding: 20 }}>
        {/* Sidebar Panel */}
        <div style={{ width: 300, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Mapped projects */}
          <div className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <div className="card-header" style={{ padding: '12px 16px' }}>
              <h3 style={{ fontSize: 13, textTransform: 'uppercase', letterSpacing: 0.5, color: 'var(--text-secondary)' }}>
                📍 Đã định vị ({mappedProjects.length})
              </h3>
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: 8 }}>
              {loading ? (
                <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: 20 }}>Đang tải...</div>
              ) : mappedProjects.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: 20, fontSize: 13 }}>Chưa có dự án nào được định vị</div>
              ) : (
                mappedProjects.map(p => (
                  <div
                    key={p.id}
                    onClick={() => centerOnProject(p)}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      background: selectedProject?.id === p.id ? 'var(--color-primary-light)' : 'transparent',
                      border: `1px solid ${selectedProject?.id === p.id ? 'var(--color-primary)' : 'transparent'}`,
                      cursor: 'pointer',
                      marginBottom: 6,
                      transition: 'all 0.2s'
                    }}
                  >
                    <div style={{ fontWeight: 600, fontSize: 13, color: selectedProject?.id === p.id ? 'var(--color-primary)' : 'var(--text-primary)' }}>
                      {p.name}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'monospace', marginTop: 2 }}>
                      Lat: {p.latitude?.toFixed(4)}, Lng: {p.longitude?.toFixed(4)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Unmapped projects */}
          <div className="card" style={{ height: 200, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <div className="card-header" style={{ padding: '12px 16px' }}>
              <h3 style={{ fontSize: 13, textTransform: 'uppercase', letterSpacing: 0.5, color: 'var(--text-secondary)' }}>
                ◌ Chưa định vị ({unmappedProjects.length})
              </h3>
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: 8 }}>
              {loading ? (
                <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: 20 }}>Đang tải...</div>
              ) : unmappedProjects.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: 20, fontSize: 13 }}>Tất cả dự án đã được định vị</div>
              ) : (
                unmappedProjects.map(p => (
                  <div
                    key={p.id}
                    style={{
                      padding: '8px 10px',
                      borderBottom: '1px solid var(--border-primary)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}
                  >
                    <span style={{ fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '70%' }}>
                      {p.name}
                    </span>
                    <button
                      className="btn btn-secondary btn-sm"
                      style={{ padding: '2px 6px', fontSize: 11 }}
                      onClick={() => navigate('/projects', { state: { showCreate: false } })}
                    >
                      Định vị
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Map Area */}
        <div style={{ flex: 1, position: 'relative', display: 'flex', gap: 20 }}>
          <div className="card" style={{ flex: 1, overflow: 'hidden', position: 'relative', background: '#090d16' }}>
            {useFallback ? (
              /* --- SVG Fallback Map (Offline Mode) --- */
              <div style={{ width: '100%', height: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', position: 'relative' }}>
                <div style={{ position: 'absolute', top: 12, left: 12, fontSize: 11, color: 'var(--text-muted)', background: 'rgba(0,0,0,0.5)', padding: '4px 8px', borderRadius: 4 }}>
                  ⚠️ Offline Fallback Map (Không tải được thư viện GIS)
                </div>
                
                {/* SVG Outline representation of Vietnam */}
                <svg width="280" height="550" viewBox="0 0 280 550" style={{ background: '#0a0e1a' }}>
                  {/* Stylized Vietnam outline S-shape */}
                  <path
                    d="M 120 40 
                       Q 160 30 180 50 
                       Q 190 70 170 90 
                       T 130 130 
                       T 120 180 
                       T 150 230 
                       T 200 280 
                       T 190 340 
                       T 140 400 
                       T 100 450 
                       Q 80 480 90 510 
                       Q 80 530 65 520 
                       Q 50 490 70 470 
                       Q 80 440 90 410 
                       T 120 320 
                       T 110 240 
                       T 85 160 
                       T 95 100 
                       Q 95 70 120 40 Z"
                    fill="#1f2937"
                    stroke="#374151"
                    strokeWidth="2"
                  />
                  {/* Geographic major city points for orientation */}
                  <text x={mapLngToX(105.8542) - 30} y={mapLatToY(21.0285)} fill="var(--text-muted)" fontSize="9">Hà Nội •</text>
                  <text x={mapLngToX(108.2022) + 6} y={mapLatToY(16.0544) + 3} fill="var(--text-muted)" fontSize="9">• Đà Nẵng</text>
                  <text x={mapLngToX(106.6297) - 60} y={mapLatToY(10.8231)} fill="var(--text-muted)" fontSize="9">TP. HCM •</text>

                  {/* Project coordinate plots */}
                  {mappedProjects.map(p => (
                    <g key={p.id} cursor="pointer" onClick={() => setSelectedProject(p)}>
                      <circle
                        cx={mapLngToX(p.longitude)}
                        cy={mapLatToY(p.latitude)}
                        r={selectedProject?.id === p.id ? 8 : 5}
                        fill={selectedProject?.id === p.id ? 'var(--color-accent)' : 'var(--color-primary)'}
                        stroke="#fff"
                        strokeWidth="1.5"
                        style={{ transition: 'all 0.2s' }}
                      />
                      <circle
                        cx={mapLngToX(p.longitude)}
                        cy={mapLatToY(p.latitude)}
                        r={selectedProject?.id === p.id ? 16 : 0}
                        fill="transparent"
                        stroke="var(--color-accent)"
                        strokeWidth="1"
                        style={{ animation: 'pulse-glow 2s infinite' }}
                      />
                    </g>
                  ))}
                </svg>
              </div>
            ) : (
              /* --- Interactive GIS Leaflet Container (Online Mode) --- */
              <div ref={mapContainerRef} style={{ width: '100%', height: '100%', zIndex: 1 }} />
            )}

            {/* Selected Project Info Modal/Overlay */}
            {selectedProject && (
              <div
                className="card animate-fadeIn"
                style={{
                  position: 'absolute',
                  bottom: 20,
                  left: 20,
                  right: 20,
                  maxWidth: 420,
                  zIndex: 10,
                  background: 'rgba(17, 24, 39, 0.95)',
                  boxShadow: 'var(--shadow-lg)',
                  border: '1px solid var(--border-hover)'
                }}
              >
                <div style={{ padding: 16, borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <h4 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>{selectedProject.name}</h4>
                    <span style={{ fontSize: 11, color: 'var(--text-accent)', fontFamily: 'monospace' }}>{selectedProject.code}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{
                      padding: '2px 8px',
                      borderRadius: 100,
                      fontSize: 10,
                      fontWeight: 600,
                      background: selectedProject.status === 'ACTIVE' ? 'rgba(16,185,129,0.15)' : 'rgba(245,158,11,0.15)',
                      color: selectedProject.status === 'ACTIVE' ? '#10b981' : '#f59e0b'
                    }}>
                      {selectedProject.status}
                    </span>
                    <button className="btn btn-ghost" style={{ padding: 4 }} onClick={() => setSelectedProject(null)}><X size={14} /></button>
                  </div>
                </div>
                
                <div style={{ padding: 16 }}>
                  {selectedProject.description && (
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12, lineHeight: 1.4 }}>
                      {selectedProject.description}
                    </p>
                  )}
                  
                  {/* Stats counts summary */}
                  <div style={{ display: 'flex', gap: 16, fontSize: 12, color: 'var(--text-muted)', marginBottom: 16 }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><FileText size={13} /> {selectedProject._count?.documents || 0}</span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><AlertTriangle size={13} /> {selectedProject._count?.issues || 0}</span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Users size={13} /> {selectedProject._count?.members || 0}</span>
                  </div>

                  {/* Navigation Context Action links */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                    <button
                      className="btn btn-primary btn-sm"
                      style={{ fontSize: 11, padding: '6px 4px', justifyContent: 'center' }}
                      onClick={() => handleEnterProject(selectedProject, '/dashboard')}
                    >
                      <Navigation size={12} /> Dashboard
                    </button>
                    <button
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: 11, padding: '6px 4px', justifyContent: 'center' }}
                      onClick={() => handleEnterProject(selectedProject, '/documents')}
                    >
                      Tài liệu
                    </button>
                    <button
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: 11, padding: '6px 4px', justifyContent: 'center' }}
                      onClick={() => handleEnterProject(selectedProject, '/viewer')}
                    >
                      BIM Viewer
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
```

---

## 5. Verification Method

To independently verify the implementation after code insertion, execute the following steps:

1. **Verify Backend Models and Migration**:
   - Run Prisma verification:
     ```powershell
     npx prisma validate --schema=server/prisma/schema.prisma
     ```
   - Build a dry-run migration to assert schema compliance:
     ```powershell
     npx prisma migrate dev --name add_project_coordinates --create-only
     ```
     This creates a SQL migration file inside `server/prisma/migrations/`. Inspect this file to ensure it appends `latitude` and `longitude` to the `projects` table as numeric variables.

2. **Verify Project Route Endpoint Integration**:
   - Start the backend server (`npm run dev` in `server`).
   - Using Postman, cURL, or `Invoke-RestMethod`, run a PATCH payload targeting a mock project ID:
     ```powershell
     # Update project with valid coordinates
     Invoke-RestMethod -Uri "http://localhost:3001/api/projects/<id>" -Method Patch -Headers @{ "Authorization" = "Bearer <token>"; "Content-Type" = "application/json" } -Body '{"latitude": 16.0544, "longitude": 108.2022}'
     ```
   - Test out-of-bounds inputs to verify server validation rejects improper coordinate values:
     ```powershell
     # Should receive 400 Bad Request
     Invoke-RestMethod -Uri "http://localhost:3001/api/projects/<id>" -Method Patch -Headers @{ "Authorization" = "Bearer <token>"; "Content-Type" = "application/json" } -Body '{"latitude": 125.0, "longitude": 200.0}'
     ```

3. **Verify Frontend Route Matching**:
   - Compile the client project to confirm TypeScript validation compiles with zero errors:
     ```powershell
     cd client; npm run build
     ```
   - Open a browser and load the dashboard. Check the sidebar: click on the new "**Bản đồ Dự án**" nav button. Verify it correctly maps to the url `/map`.
   - Toggle browser developer tools -> Network panel -> Block Request URL: `*unpkg.com*` to mimic offline mode. Confirm the page falls back dynamically to the vector SVG outline map of Vietnam without crashing.
   - Click a dot or marker to confirm the details card popover overlay renders and that the action buttons change the active project and route back to the active viewer/dashboard pages.
