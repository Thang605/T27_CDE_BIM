## 2026-05-27T21:32:32Z
You are the Worker for Milestone 2: GIS Map Integration. Your task is to implement the GIS map integration features in the workspace c:\Dropbox\CDE-OpenBIM.

Please perform the following steps:
1. Mark Milestone 2 status as IN_PROGRESS in c:\Dropbox\CDE-OpenBIM\PROJECT.md.
2. Update c:\Dropbox\CDE-OpenBIM\server\prisma\schema.prisma to add `latitude` (Float?) and `longitude` (Float?) to the `Project` model.
3. Sync the database changes by running `npx prisma db push` or running migrations in the `server` directory.
4. Modify c:\Dropbox\CDE-OpenBIM\server\src\routes\project.routes.ts:
   - Update the create validation schema (`createProjectSchema`) to include optional/nullable `latitude` and `longitude` fields (validating range: lat between -90 and 90, lng between -180 and 180).
   - Update POST `/api/projects` route to save `latitude` and `longitude` fields to DB.
   - Update PATCH `/api/projects/:id` route to parse, validate (range limits), and update coordinates in DB.
5. Modify c:\Dropbox\CDE-OpenBIM\client\src\App.tsx:
   - Import `MapPin` from `lucide-react`.
   - Add a navigation link for `/map` labeled "Bản đồ Dự án" under the "Hệ thống" nav section in the sidebar.
   - Map route `/map` to `<MapPage />` within `MainLayout`.
6. Modify c:\Dropbox\CDE-OpenBIM\client\src\pages\ProjectsPage.tsx:
   - Import `Edit2` from `lucide-react`.
   - Add a project edit modal and edit button on each project card (available for admins/managers) allowing updates of the project's name, description, status, and latitude/longitude coordinates. Save updates via `projectsApi.update`.
7. Create a new file c:\Dropbox\CDE-OpenBIM\client\src\pages\MapPage.tsx:
   - Implement the MapPage component displaying a map:
     - Online mode: Load Leaflet from unpkg CDN dynamically (CSS and JS). Initialize Map (OpenStreetMap dark styled tile layer).
     - Offline mode fallback: Render a vector SVG map of Vietnam if CDN script fails to load.
     - Center the map on Da Nang ([16.0544, 108.2022]) as default, and show markers/dots for all projects with valid coordinates.
     - List unpositioned projects in a side panel with a link to ProjectsPage.
     - Clicking a marker/dot displays project stats (document/issue/member counts) and navigation links to Dashboard, DocumentsPage, and ViewerPage (which set localStorage 'activeProjectId' and 'activeProjectName' to activate the clicked project context before navigating).
8. Run builds (client and server) to ensure there are no compilation errors.
9. Mark Milestone 2 status as DONE in c:\Dropbox\CDE-OpenBIM\PROJECT.md.
10. Write your handoff report to c:\Dropbox\CDE-OpenBIM\.agents\implementer_m2\handoff.md detailing files modified, build status, and verification details.

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A Forensic Auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.
