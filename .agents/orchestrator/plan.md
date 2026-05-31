# CDE-OpenBIM Premium Features Plan

## Objective
Implement 3D Viewer markup tools, walk mode, ViewCube, ISO 19650 workflow tabs/actions, GIS map integration, persistent selection highlight, React hook fixes, and sidebar draggable panel fixes.

## Milestones

### Milestone 1: ISO 19650 Document Workflow
- **Scope**:
  - UI: Update Documents page with tabs/folders for WIP, Shared, Published, Archived.
  - Role-based buttons: Allow Admins/BIM Managers to transition document status (WIP -> PENDING -> APPROVED/Shared or PUBLISHED) or reject back to WIP.
  - Backend: Verify/update `/api/documents/:id/status` endpoint, ensure status updates database status field.
- **Verification**: Verify Admin/BIM Manager roles can approve/publish/reject and update the db status field; verify normal users cannot perform these actions.

### Milestone 2: GIS Map Integration
- **Scope**:
  - DB: Add latitude and longitude coordinates to Project model or handle in backend configuration/endpoints.
  - Backend: Update `/api/projects` GET/PATCH to manage latitude/longitude coordinates. Default coordinates when not defined.
  - UI: Add GIS page/dashboard tab displaying interactive geographical map with project markers. Clicking a marker shows info and links to documents/viewer.
- **Verification**: Create/update project with coordinates, verify marker shows on map, click maps to project viewer/documents page.

### Milestone 3: 3D Viewer Markup Tools
- **Scope**:
  - UI: Add annotation toolbar in 3D Viewer screen (Arrow, Rectangle, Circle, Text, Freehand, Cloud).
  - Canvas overlays: Layer drawings over the WebGL canvas, support clearing drawing.
  - Issue integration: Merge annotations with screenshot to save/export annotated view when creating issues.
- **Verification**: Draw markups, verify drawing, save issue with markup, check issue screenshot in backend/ui.

### Milestone 4: Walk Mode & ViewCube
- **Scope**:
  - Walk Mode: Implement WASD keyboard navigation + mouse look. Hook into Three.js/OBC Camera Controls.
  - ViewCube: 3D HTML/Canvas ViewCube helper. On face click, transition camera orthographically (Top, Bottom, Left, Right, Front, Back).
- **Verification**: Toggle walk mode, move around with WASD keys. Click ViewCube faces and verify camera orientations.

### Milestone 5: E2E Testing Track & Final Verification
- **Scope**:
  - Build comprehensive E2E test scenarios (Tiers 1-4).
  - Perform adversarial white-box testing.
  - Integrity auditing.
- **Verification**: 100% E2E tests pass, Forensic Audit clean.

### Milestone 6: Selection Highlight & UI/Hook Fixes
- **Scope**:
  - Selection Highlight: When an element (mesh) is clicked in the 3D viewport/canvas or selected from the sidebar, it must be highlighted in blue. This selection highlight must persist while the element is selected and restore its original material and color when deselected.
  - React hook violations: Scan the codebase (especially ViewerPage.tsx, ElementExplorer.tsx, ClashPanel.tsx, AiAssistantPanel.tsx, etc.) for Hook violations and fix them.
  - Sidebar panels overlap and drag: Ensure all sidebar panels are draggable and do not overlap.
- **Verification**:
  - Verify selection highlights selected elements in blue.
  - Verify clearing selection restores elements to their original material/color.
  - Verify no React hook violations.
  - Verify sidebar panels are draggable and do not overlap.
