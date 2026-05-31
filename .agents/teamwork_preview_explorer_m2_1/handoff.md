# Handoff Report: GIS Map Integration (Milestone 2)

## 1. Observation
The following file paths, structures, and dependencies were directly observed within the workspace:

### A. Database Schema
In `server/prisma/schema.prisma` (lines 77-97):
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
  ...
}
```
*Note*: No geographic coordinates fields currently exist on the `Project` model.

### B. Backend Routes
In `server/src/routes/project.routes.ts` (lines 101-116):
```typescript
// PATCH /api/projects/:id — update project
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

### C. Client Dependencies
In `client/package.json` (lines 11-20):
```json
  "dependencies": {
    "@thatopen/components": "^3.4.6",
    "@thatopen/fragments": "^3.4.5",
    "lucide-react": "^0.500.0",
    "react": "^19.1.0",
    "react-dom": "^19.1.0",
    "react-router-dom": "^7.5.0",
    "three": "^0.184.0",
    "web-ifc": "^0.0.77"
  },
```
*Note*: No GIS or mapping libraries (such as Leaflet or React-Leaflet) are installed.

### D. Client Sidebar and Routing
In `client/src/App.tsx` (lines 56-65):
```tsx
        <div className="nav-section-label">Hệ thống</div>
        <NavLink to="/projects" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <FolderOpen /> Quản lý Dự án
        </NavLink>
        <NavLink to="/companies" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <Building /> Quản lý Đơn vị
        </NavLink>
```
And (lines 160-176):
```tsx
        <Routes>
          <Route path="/portal" element={<PortalPage onLogout={handleLogout} />} />
          
          <Route element={<MainLayout onLogout={handleLogout} />}>
            <Route path="/" element={<Navigate to="/portal" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/projects" element={<ProjectsPage />} />
            ...
          </Route>
        </Routes>
```

### E. Client API Service
In `client/src/services/api.ts` (lines 227-235):
```typescript
export const projectsApi = {
  list: () => request<any[]>('/projects'),
  get: (id: string) => request<any>(`/projects/${id}`),
  create: (data: { name: string; code: string; description?: string }) =>
    request<any>('/projects', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: any) =>
    request<any>(`/projects/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
...
```

---

## 2. Logic Chain
Based on the observations above, the logic chain is as follows:

1. **Storage Choice (Prisma & SQLite)**:
   - *Observation A* shows the Prisma database provider is `sqlite`. SQLite does not support native spatial or geometric data types out-of-the-box (like PostGIS in PostgreSQL).
   - Therefore, the simplest, most performant, and standard approach to store GIS coordinates is as two double-precision nullable floating point numbers: `latitude Float?` and `longitude Float?`.

2. **Backend API Changes**:
   - *Observation B* shows that the PATCH `/api/projects/:id` handler only extracts and maps `name`, `description`, and `status`.
   - To support coordinate updates, we must extract `latitude` and `longitude` from `req.body`, validate them (latitude: [-90, 90], longitude: [-180, 180], or null), and include them in the `prisma.project.update` call.
   - Similarly, the project creation route (`POST /api/projects`) can be updated to accept coordinates during project creation using Zod schema.

3. **Frontend Integration**:
   - *Observation C* shows that no npm mapping library is installed. Since we are in `CODE_ONLY` network mode, we cannot install new npm packages (such as `leaflet` or `react-leaflet`) during compile time.
   - To solve this without adding bundler-dependent npm packages, the Map component can dynamically inject the Leaflet stylesheet and script files from the unpkg.com CDN at runtime.
   - *Observation D* shows the system layout structure in `App.tsx`. We can append the "Bản đồ" link inside the "Hệ thống" section of the Sidebar navigation and register its route path `/map`.
   - If the client browser is offline or the CDN load fails (e.g. timeout or fetch failure), we implement an offline interactive SVG Map fallback that visually represents Vietnam's S-shape coastline and plots project markers on a Cartesian grid projected linearly from Vietnam's latitudinal and longitudinal boundaries.

4. **Default Coordinates Configuration**:
   - When coordinates are not set (i.e. are `null`), we should center the main map on a default coordinate point representing the geographical center of Vietnam (Da Nang: `16.0544`, `108.2022`).
   - Ungeolocated projects should be shown in a sidebar of "Chưa định vị" (Unconfigured projects). Clicking an unconfigured project should allow the user to toggle "Pin placement mode", click on the map to set a coordinate draft, and click "Save Location" (calling `projectsApi.update(id, { latitude, longitude })`).

5. **Selecting/Clicking Project Markers**:
   - *Observation E* shows that `projectsApi` contains list and update functions.
   - When a project pin is clicked, the popup/card details should list the project name, code, description, and counts (documents, issues, members).
   - In accordance with the dashboard's design, to navigate to project-specific paths, we must set `activeProjectId` and `activeProjectName` in `localStorage` first, then trigger `react-router-dom` navigation to `/dashboard`, `/documents`, or `/viewer`.

---

## 3. Caveats
- **Offline Leaflet Limitations**: If the system is deployed in an intranet/air-gapped environment with no internet access at all, Leaflet CDN script loading will fail. The proposed component resolves this by falling back to the custom interactive SVG Map of Vietnam, which is self-contained and functions fully offline.
- **Geocoding API**: No automatic geocoding from addresses to coordinates is proposed as it requires third-party API keys (e.g. Google Maps, Mapbox, or Nominatim). The system relies on manual pin placement on the map or manual entry of coordinates.

---

## 4. Conclusion
Integrating GIS map capabilities requires modifying **3 existing files** and creating **1 new file**:

1. **`server/prisma/schema.prisma`**: Add `latitude` and `longitude` fields to the `Project` model.
2. **`server/src/routes/project.routes.ts`**: Parse and validate coordinates on POST and PATCH routes.
3. **`client/src/App.tsx`**: Add sidebar navigation and route for `/map`.
4. **`client/src/pages/MapPage.tsx`** (New File): Interactive GIS map page loading Leaflet with a self-contained SVG map fallback.

The complete code content for the new file `client/src/pages/MapPage.tsx` has been written to `c:\Dropbox\CDE-OpenBIM\.agents\teamwork_preview_explorer_m2_1\proposed_MapPage.tsx`.

### Proposed Code Modifications

#### A. Database Schema
File: `server/prisma/schema.prisma`
```prisma
// Target: Model Project (around line 77)
model Project {
  id          String        @id @default(uuid())
  name        String
  code        String        @unique  // e.g., "PRJ01"
  description String?
  status      ProjectStatus @default(ACTIVE)
  companyId   String        @map("company_id")
  driveRootId String?       @map("drive_root_id") // Google Drive folder ID
  latitude    Float?                               // <-- Add latitude field
  longitude   Float?                               // <-- Add longitude field
  createdAt   DateTime      @default(now()) @map("created_at")
  updatedAt   DateTime      @updatedAt @map("updated_at")
  ...
}
```

#### B. Backend Route Updates
File: `server/src/routes/project.routes.ts`

1. **Modify createProjectSchema and POST endpoint** (around lines 57-86):
```typescript
const createProjectSchema = z.object({
  name: z.string().min(1).max(200),
  code: z.string().min(2).max(20).regex(/^[A-Z0-9]+$/, 'Code must be uppercase alphanumeric'),
  description: z.string().optional(),
  companyId: z.string().uuid(),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
});

// Inside POST handler:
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
```

2. **Modify PATCH endpoint** (around lines 101-116):
```typescript
// PATCH /api/projects/:id — update project
projectRouter.patch('/:id', requirePermission('project:edit') as any, async (req: AuthRequest, res) => {
  try {
    const { name, description, status, latitude, longitude } = req.body;
    
    // Validate coordinates if provided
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

#### C. App.tsx (Navigation & Routes)
File: `client/src/App.tsx`

1. **Update Lucide icons import** (around line 3):
```typescript
import { LayoutDashboard, FileText, Box, AlertTriangle, Settings, LogOut, FolderOpen, Bot, Building, FileQuestion, Map } from 'lucide-react'
```

2. **Import MapPage** (around line 15):
```typescript
import LoginPage from './pages/LoginPage'
import PortalPage from './pages/PortalPage'
import MapPage from './pages/MapPage' // <-- Add this import
```

3. **Add Map Link to Sidebar** (around line 56):
```tsx
        <div className="nav-section-label">Hệ thống</div>
        <NavLink to="/map" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <Map /> Bản đồ GIS
        </NavLink>
        <NavLink to="/projects" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <FolderOpen /> Quản lý Dự án
        </NavLink>
```

4. **Register Map Route** (around line 166):
```tsx
          <Route element={<MainLayout onLogout={handleLogout} />}>
            <Route path="/" element={<Navigate to="/portal" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/projects" element={<ProjectsPage />} />
            <Route path="/map" element={<MapPage />} /> {/* <-- Add this route */}
            <Route path="/companies" element={<CompaniesPage />} />
```

---

## 5. Verification Method

To independently verify the implementation, the following actions must be taken:

### 1. Database Schema Update
Execute database migration commands in the `server` directory:
```powershell
npm run db:migrate --name="add_project_coordinates"
# Or if working locally without migration generation:
npx prisma db push
```
Verify that the `dev.db` (SQLite) now contains the columns `latitude` and `longitude` on the `projects` table (e.g. by checking using Prisma Studio: `npm run db:studio`).

### 2. API Endpoint Testing
Using an API client (like Postman or curl), verify PATCH `/api/projects/:id` with new coordinates:
```bash
curl -X PATCH http://localhost:3001/api/projects/<project-uuid> \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <auth-token>" \
  -d '{"latitude": 21.028511, "longitude": 105.804817}'
```
Verify the API returns `200 OK` and the returned project JSON contains:
```json
{
  "id": "<project-uuid>",
  "name": "...",
  "latitude": 21.028511,
  "longitude": 105.804817
}
```
Verify invalid coordinate values return `400 Bad Request`.

### 3. Frontend Layout & Leaflet Injection
1. Start the client and server (`npm run dev` at workspace root).
2. Login and verify that "Bản đồ GIS" link appears in the sidebar under the "Hệ thống" section.
3. Click "Bản đồ GIS" to navigate to `/map`.
4. Inspect the document elements in DevTools (F12) to verify Leaflet styles (`leaflet.css`) and script (`leaflet.js`) are appended to `<head>` and `<body>` respectively.
5. If the browser is online, verify that the Leaflet map container initializes, zooms to Vietnam center, and pins existing geolocated projects.
6. Trigger network disconnection in DevTools (Offline mode) and reload `/map`. Verify that the page displays the backup S-shape SVG Map of Vietnam and projects are plotted correctly at coordinate grid projection offsets.
7. Click a project marker and verify the bottom popup shows stats (documents, issues, members). Click "Vào Dashboard" and verify that it activates the project and navigates to `/dashboard`.
