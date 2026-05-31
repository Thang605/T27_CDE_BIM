# Handoff Report — GIS Map Integration

## 1. Observation
We conducted a read-only investigation of the CDE-OpenBIM project repository. The following direct observations were made:

*   **Database Schema**:
    *   File path: `server/prisma/schema.prisma`
    *   Observation: The `Project` model (lines 77-97) does not currently possess fields for geographic coordinates:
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
*   **Backend Project Routes**:
    *   File path: `server/src/routes/project.routes.ts`
    *   Observation: The `PATCH /api/projects/:id` route (lines 100-116) only updates `name`, `description`, and `status`. It destructured parameters and updated Prisma directly:
        ```typescript
        const { name, description, status } = req.body;
        const project = await prisma.project.update({
          where: { id: req.params.id as string },
          data: {
            ...(name && { name }),
            ...(description !== undefined && { description }),
            ...(status && { status }),
          },
        });
        ```
    *   Observation: The `POST /api/projects` route uses a Zod schema `createProjectSchema` (lines 57-62) that validates incoming payloads:
        ```typescript
        const createProjectSchema = z.object({
          name: z.string().min(1).max(200),
          code: z.string().min(2).max(20).regex(/^[A-Z0-9]+$/, 'Code must be uppercase alphanumeric'),
          description: z.string().optional(),
          companyId: z.string().uuid(),
        });
        ```
*   **Frontend Packages**:
    *   File path: `client/package.json`
    *   Observation: No mapping libraries such as `leaflet`, `react-leaflet`, or `mapbox-gl` are listed under `"dependencies"` or `"devDependencies"`.
*   **Frontend Routing & Layout**:
    *   File path: `client/src/App.tsx`
    *   Observation: The sidebar navigation menu (lines 18-90) splits nav items by whether there is a currently selected/active project (stored as `activeProjectId` in localStorage) vs system-level actions under the "Hệ thống" label (lines 56-65).
    *   Observation: Sub-pages are registered as React Router `<Route>` elements inside `App()` (lines 140-179).

---

## 2. Logic Chain
Based on our observations, we constructed the following logic chain:

1.  **Coordinate Storage**:
    *   To integrate GIS features, we must store geographical latitude and longitude coordinates for each project.
    *   Since the database provider is SQLite (defined at line 9 of `schema.prisma`), float values can be stored using the `Float` type.
    *   Because projects may not have coordinates set upon creation, these fields must be nullable (`Float?`).
    *   *Conclusion*: Add `latitude Float?` and `longitude Float?` to the `Project` model in `schema.prisma`.
2.  **API Modification**:
    *   To update these coordinates, the backend routes must accept and validate numerical coordinate values.
    *   Updating `latitude` and `longitude` fits perfectly within `PATCH /api/projects/:id`. The destructured payload should handle coordinates, validating that they are numbers or null (if removing position).
    *   Additionally, the `POST /api/projects` validation schema `createProjectSchema` should allow coordinates during project setup.
    *   *Conclusion*: Update `project.routes.ts` Zod schema and PATCH/POST controller data structures to pass `latitude` and `longitude` fields to Prisma.
3.  **Frontend Layout Integration**:
    *   A map displaying all project locations is a system-wide overview feature, similar to "Quản lý Dự án" and "Quản lý Đơn vị".
    *   Therefore, the sidebar link should be added under the "Hệ thống" section in `client/src/App.tsx` and mapped to `/map`.
    *   Clicking a map marker should show project details (Name, Code, Status, Counts). To view documents or 3D models of that project, the user needs to select it (i.e. set `activeProjectId` and `activeProjectName` in localStorage) and navigate to `/documents` or `/viewer`.
    *   *Conclusion*: Add `<NavLink to="/map">` under the "Hệ thống" section, and map it to a new `<Route path="/map" element={<MapPage />} />` component. When a marker is clicked, render navigation buttons that set active project localStorage values and direct to `/documents` or `/viewer`.
4.  **Offline Map Library Loader**:
    *   Because the codebase runs in CODE_ONLY mode and we cannot execute `npm install leaflet` to install packages at runtime, we cannot download or add dependencies locally.
    *   We can design the `MapPage` to dynamically append the Leaflet CDN script and stylesheet to the document head when the component mounts.
    *   If the CDN load fails (e.g. in offline or air-gapped environments), we must prevent app crashes by showing an offline fallback message, and presenting an interactive table or outline of project coordinates.
    *   *Conclusion*: Implement a dynamic script loading React Hook (`useLeaflet`) that pulls Leaflet from CDN. Fallback to an elegant project coordinates table and coordinates dashboard if Leaflet fails to load or offline error is caught.
5.  **Default Coordinates Configuration**:
    *   When the map is loaded or when a project does not have coordinates, we need a default map view.
    *   The application target area is Vietnam (evident from the Vietnamese UI text).
    *   A central geographical coordinate of Vietnam (e.g., Da Nang: `16.0544` N, `108.2022` E) with a country-level zoom (zoom 6) is the ideal default map view.
    *   For projects without coordinates, we can list them under a sidebar panel "Dự án chưa định vị". Users can click a "📍 Định vị" button, turning on coordinate picking mode. Clicking anywhere on the map will extract coordinates and trigger the PATCH API.

---

## 3. Caveats
*   **Internet Access**: We assume the client browser has internet access to resolve the Leaflet CDN (`https://unpkg.com/leaflet`). If the deployment environment is strictly air-gapped, the dynamic CDN load will trigger the fallback UI. A permanent fix for air-gapped environments would involve copy-pasting the compiled `leaflet.js` and `leaflet.css` assets directly into `/client/public/`.
*   **Coordinate Precision**: Coordinates are limited to `Float` types in SQLite. Double precision is maintained by parsing float coordinates with `.toFixed(6)` precision before updating.

---

## 4. Conclusion & Proposed Changes
We propose the following plan to implement the GIS Map Integration:

### A. Database Schema (`server/prisma/schema.prisma`)
Add coordinates to the `Project` model.
```prisma
model Project {
  // ...
  latitude    Float?
  longitude   Float?
  // ...
}
```

### B. Backend Routes (`server/src/routes/project.routes.ts`)
Update POST and PATCH routes to allow and parse coordinates.
```typescript
const createProjectSchema = z.object({
  name: z.string().min(1).max(200),
  code: z.string().min(2).max(20).regex(/^[A-Z0-9]+$/, 'Code must be uppercase alphanumeric'),
  description: z.string().optional(),
  companyId: z.string().uuid(),
  latitude: z.number().optional().nullable(),
  longitude: z.number().optional().nullable(),
});

// PATCH /api/projects/:id
projectRouter.patch('/:id', requirePermission('project:edit') as any, async (req: AuthRequest, res) => {
  try {
    const { name, description, status, latitude, longitude } = req.body;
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
    // ...
```

### C. Sidebar Navigation & Routing (`client/src/App.tsx`)
Register the Map link and page route.
```typescript
// Sidebar Navigation (Under "Hệ thống")
<NavLink to="/map" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
  <Globe /> Bản đồ GIS
</NavLink>

// Routes inside App()
<Route path="/map" element={<MapPage />} />
```

### D. Proposed Map Page Component (`client/src/pages/MapPage.tsx`)
We have drafted the full React component source code at `client/src/pages/MapPage.tsx` and saved it under:
`c:\Dropbox\CDE-OpenBIM\temp_drafts\proposed_MapPage.tsx` (copied to agent working directory: `proposed_MapPage.tsx`).
Key features implemented in the draft:
1.  **Dynamic Script Loading Hook**: Automatically fetches Leaflet js/css from CDN.
2.  **OSM Dark Matter Tiles**: Beautifully integrates with the premium dark theme.
3.  **Active Sidebar Panels**: Lists unmapped vs mapped projects with searches.
4.  **Click-to-Pick Coordinate Picker**: Click "Định vị" on a project, select a point on the map, and confirm to update coordinates via `projectsApi.update`.
5.  **Interactive Popups**: Click markers to open cards displaying document count, issue count, and direct link buttons to BIM Viewer or Documents.
6.  **Offline Fallback UI**: Displays tabular lists and configurations if CDN fails.

*Draft files created in agent directory:*
*   `proposed_MapPage.tsx` — Full frontend implementation of the GIS map dashboard.
*   `gis_map_integration.patch` — Unified diff patch matching database, routes, and App routes modifications.

---

## 5. Verification Method
To verify the implementation once applied:
1.  **Database Migration**: Run `npx prisma migrate dev --name add_project_coordinates` inside the `server/` directory to generate and apply SQLite migrations.
2.  **Server Type Check**: Build the server code to ensure compiler doesn't complain:
    *   Command: `npm run build` or `tsc` in `server/`
3.  **Frontend Compilation**: Run client Vite builder to confirm the typescript compiler compiles the new page:
    *   Command: `npm run build` in `client/`
4.  **Route Verification**: Log in, access `http://localhost:3000/map`, search for a project, click "Định vị" on a project without coordinates, click Da Nang on the map, confirm, and verify that the database registers the coordinate and displays the marker.
