## 2026-05-28T04:31:09Z
You are Explorer 3 for Milestone 2: GIS Map Integration. Your working directory is c:\Dropbox\CDE-OpenBIM\.agents\teamwork_preview_explorer_m2_3.
Please analyze the GIS Map Integration requirements.
Examine the database schema (server/prisma/schema.prisma), backend routes (e.g., project routes), and the frontend dashboard layout/navigation.
Identify and propose:
1. How coordinates (latitude and longitude) are/should be stored on the Project model in schema.prisma.
2. The API changes needed to support setting/updating project coordinates (e.g. PATCH /api/projects/:id).
3. Where and how to add a "Bản đồ" (Map) navigation link/page in the frontend.
4. The implementation of the Map page. Since we are in CODE_ONLY network mode and cannot download external scripts or packages at runtime, check if Leaflet or similar map libraries are already installed in package.json or if we should write a custom interactive SVG/canvas/Leaflet-based map component.
5. How default coordinates should be configured when project coordinates are not set.
6. Displaying project info and links to documents/viewer when clicking a project marker.

Write your findings to a handoff report at c:\Dropbox\CDE-OpenBIM\.agents\teamwork_preview_explorer_m2_3\handoff.md. Include the list of files to modify and the proposed code modifications.
