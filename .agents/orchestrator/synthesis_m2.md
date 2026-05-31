# Synthesis Report: GIS Map Integration (Milestone 2)

## Consensus
All three Explorer subagents agree on the required changes:
1. **Prisma Schema**: Add `latitude` and `longitude` fields to the `Project` model in `server/prisma/schema.prisma` as optional Float fields. Run migration or push schema.
2. **Backend API Validation & Handler**:
   - Update `createProjectSchema` in `server/src/routes/project.routes.ts` to validate coordinates (latitude between -90 and 90, longitude between -180 and 180).
   - In `PATCH /api/projects/:id` in `server/src/routes/project.routes.ts`, check that `latitude` and `longitude` are within valid ranges if provided, parse to Number, and update.
3. **Frontend Sidebar & Routing (`client/src/App.tsx`)**:
   - Import `MapPin` from `lucide-react`.
   - Add a NavLink for `/map` named "Bản đồ Dự án" under the "Hệ thống" nav section.
   - Configure a Route mapping `/map` to `<MapPage />` within `MainLayout`.
4. **Project Edit in Frontend (`client/src/pages/ProjectsPage.tsx`)**:
   - Add edit modal state and edit button to project cards so admins/managers can update projects (including setting latitude and longitude coords).
5. **New Map Page (`client/src/pages/MapPage.tsx`)**:
   - Create `client/src/pages/MapPage.tsx` displaying an interactive Leaflet map (using OpenStreetMap dark tiles via dynamic CDN load).
   - Fall back gracefully to a self-contained SVG map of Vietnam if Leaflet cannot be loaded from the CDN (offline mode / CODE_ONLY environment).
   - Display a list of unmapped projects in a panel allowing users to go map them.
   - Support clicking markers/nodes to display a detailed popup panel showing project stats (documents, issues, members counts) and links to navigate directly to `/dashboard`, `/documents`, or `/viewer` with the selected project activated.

## Implementation Steps
We will spawn a worker (`teamwork_preview_worker`) to:
1. Mark Milestone 2 as `IN_PROGRESS` in `PROJECT.md`.
2. Apply changes to `server/prisma/schema.prisma` and run `npx prisma db push` or migrations.
3. Update `server/src/routes/project.routes.ts`.
4. Update `client/src/App.tsx`.
5. Update `client/src/pages/ProjectsPage.tsx`.
6. Create `client/src/pages/MapPage.tsx`.
7. Verify compilation and run Vite/client build.
8. Mark Milestone 2 as `DONE` in `PROJECT.md`.
