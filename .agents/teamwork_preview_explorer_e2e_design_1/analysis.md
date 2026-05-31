# CDE-OpenBIM E2E Test Suite Architecture & Design

## Executive Summary
This document provides a comprehensive analysis of the existing premium features of CDE-OpenBIM (BIM markup canvas, walk-mode navigation, interactive ViewCube, ISO 19650 workflows, and Leaflet/SVG GIS map integration) and details the architecture and design of an end-to-end (E2E) test suite spanning four tiers of coverage.

The proposed suite isolates server states, prevents regression, and verifies role-based behaviors. It uses Playwright + TypeScript to handle complex WebGL, 2D canvases, and DOM-based GIS interactions.

---

## Codebase Analysis & Existing Verification Scripts

### 1. Feature Map & Integration Points
* **R1. 3D Viewer Markup Tools:** Managed in client by `CanvasMarkupOverlay.tsx` (using HTML5 2D Canvas) and integrated in `ViewerPage.tsx`. Markup tools include `freehand`, `arrow`, `rectangle`, `circle`, `cloud`, and `text`. It supports clearing, undoing, and merging screenshots.
* **R2. First-Person Walk Mode & 3D ViewCube:** Toggled in `ViewerPage.tsx`. Handled via `useViewer.ts` which binds WASD/Arrow keys, mouse look, and elevation shifts (`q`/`e`). The ViewCube (`ViewCube.tsx`) calculates CSS transforms based on the camera's inverse world matrix and aligns the camera avoiding collinear gimbal locks on Top/Bottom clicks.
* **R3. ISO 19650 Document Workflow:** Implemented via server routing (`document.routes.ts`) and database hooks. States transition through `WIP -> PENDING -> APPROVED/REJECTED -> PUBLISHED -> ARCHIVED`. Actions are role-restricted (Engineers submit to Pending, Admins/BIM Managers approve/reject/publish/archive).
* **R4. GIS Map Integration:** Implemented in `MapPage.tsx` using Leaflet CDN with an offline SVG fallback. Markers map projects based on lat/lng coordinates and open popups showing stats with redirection links.

### 2. Findings from Existing Verification Scripts
* **`server/verify_m1_tests.ts`:** Starts an Express server programmatically on port `3002`, mocks users, runs status transitions, and enforces role permission rules (e.g., Engineer cannot approve).
* **`server/verify_m2_tests.ts`:** Starts the Express server on port `3003`, creates/updates projects, and validates coordinate boundaries (Latitude in `[-90, 90]`, Longitude in `[-180, 180]`).
* **`server/verify_m3_tests.ts`:** Performs unit/integration checks on BCF coordinate round-tripping, canvas resize absolute vs normalized scaling, and high-DPR screenshot merging logic.
* **`server/verify_m4_tests.ts`:** Evaluates Walk Mode keyboard capture, text input shield behavior (ignores WASD when focused on input/textarea/contenteditable), sprint modifier (2.5x walk speed), ViewCube CSS transform orthogonal correctness, and gimbal lock offsets (adding `±0.001` to collinear axes).
* **`client/src/tests/viewer.test.ts`:** Client-side unit test verifying ViewCube CSS strings, walk-mode delta-based movements, and top/bottom camera alignment.

---

## E2E Test Suite Architecture Proposal

### 1. Technology Selection
* **Runner:** Playwright (TypeScript). Playwright offers native support for multiple browsers (Chromium, Firefox, WebKit), handles WebGL context rendering tests, allows canvas pixel comparisons, and can listen to raw console logs/network requests.

### 2. Isolated Server Startup, Lifecycle, and Teardown
To guarantee isolation and speed:
1. **Isolated DB and Port:** Each test execution uses a dedicated port (e.g., `3005`) and a clean SQLite test database file (`test_e2e.db`).
2. **Setup Hook:**
   * Copy the base database schema and run seeds/migrations.
   * Spawn the Express server using a node process (overriding environment variables):
     ```bash
     PORT=3005 DATABASE_URL="file:./test_e2e.db" NODE_ENV=test npm run start
     ```
   * Use a socket check or `wait-on` utility to wait for the port `3005` to accept connections.
3. **Dev Client Server Hook:**
   * Spawn the Vite client dev server pointing to the backend API proxy:
     ```bash
     VITE_API_URL="http://localhost:3005" PORT=3000 npm run dev
     ```
   * Wait for port `3000` to be ready.
4. **Teardown Hook:**
   * Terminate both process trees cleanly (killing Node child processes via process ID signals).
   * Delete `test_e2e.db` and any files uploaded to `uploads/documents/` during the test run.

```
       ┌────────────────────────┐
       │   Playwright Runner    │
       └───────────┬────────────┘
                   │
         ┌─────────┴─────────┐
         ▼                   ▼
┌─────────────────┐ ┌──────────────────┐
│  Client Server  │ │  Express Server  │
│  (Port 3000)    │ │   (Port 3005)    │
└────────┬────────┘ └────────┬─────────┘
         │                   │
         │   REST API Call   │
         └───────────────────┘
```

---

## E2E Test Case Design Matrix

### Tier 1: Sanity & Happy-Path Verification (20 Tests, 5 per feature)

#### Feature A: 3D Viewer Markup Tools (R1)
1. **T1.A1: Toolbar Rendering & Tool Activation**
   * *Description:* Verify that the markup toolbar is visible when the Viewer page loads, and that clicking each tool (Arrow, Rectangle, Circle, Text, Freehand, Cloud) changes the active tool state.
   * *Expected:* Toolbar DOM elements render; active tool classes switch.
2. **T1.A2: Drawing Freehand Markup**
   * *Description:* Simulate mouse down, mouse drag, and mouse up events on the `CanvasMarkupOverlay` element using the freehand tool.
   * *Expected:* Points are registered in state, and canvas draws freehand lines.
3. **T1.A3: Drawing Shapes (Rect, Circle, Arrow, Cloud)**
   * *Description:* Select drawing tools and simulate click-and-drag inputs.
   * *Expected:* Shapes are drawn on the canvas; history length increments.
4. **T1.A4: Undo Drawing Action**
   * *Description:* Draw two elements on the markup canvas and click the "Undo" toolbar button.
   * *Expected:* The last drawn item is removed, and the canvas updates.
5. **T1.A5: Clear Canvas Action**
   * *Description:* Draw multiple shapes and click the "Clear All" trash button.
   * *Expected:* The canvas history is cleared, leaving the canvas empty.

#### Feature B: First-Person Walk Mode & 3D ViewCube (R2)
6. **T1.B1: Walk Mode Toggle**
   * *Description:* Click the "Walk Mode" button in the Viewer header.
   * *Expected:* Navigation state switches from Orbit to FirstPerson; camera controls mode updates.
7. **T1.B2: ViewCube Face Rendering**
   * *Description:* Check for the existence of the ViewCube helper in the corner of the WebGL canvas, verifying that all six faces (Top, Bottom, Front, Back, Left, Right) are accessible.
   * *Expected:* ViewCube container is visible in the viewport.
8. **T1.B3: Walk Mode Mouse Look Rotation**
   * *Description:* Activate Walk Mode, drag mouse on the WebGL viewer canvas, and monitor camera rotation change.
   * *Expected:* Mouse dragging alters camera rotation yaw/pitch.
9. **T1.B4: ViewCube Top/Bottom Align**
   * *Description:* Click the "Top" face of the ViewCube.
   * *Expected:* Camera repositions above the target, looking straight down with a tiny Z-offset to prevent gimbal lock.
10. **T1.B5: ViewCube Side Align (Front/Back/Left/Right)**
    * *Description:* Click the "Front" face of the ViewCube.
    * *Expected:* Camera repositions along the Z-axis, aligning looking directly towards the model center.

#### Feature C: ISO 19650 Document Management & Approval Workflows (R3)
11. **T1.C1: Folder Tab Navigation**
    * *Description:* Navigate to the Documents page and click through the WIP, Shared, Published, and Archived tabs.
    * *Expected:* Documents are filtered correctly according to status groupings.
12. **T1.C2: Document Details Drawer**
    * *Description:* Click on a document row to open the detail drawer.
    * *Expected:* Drawer opens showing the segment-by-segment breakdown of the ISO 19650 name code and workflow timeline.
13. **T1.C3: Submit Document for Review**
    * *Description:* Upload a document as an Engineer, select the "Submit for review" icon.
    * *Expected:* Status changes from `WIP` to `PENDING` in the database; UI updates status badge.
14. **T1.C4: Approve Document**
    * *Description:* Log in as an Admin, find a `PENDING` document, click the "Approve" button.
    * *Expected:* Status transitions to `APPROVED`; document moves to the Shared tab.
15. **T1.C5: Reject Document**
    * *Description:* Log in as an Admin, find a `PENDING` document, click "Reject" and input a reason.
    * *Expected:* Status changes to `REJECTED`; document remains in the WIP folder.

#### Feature D: GIS Map Integration (R4)
16. **T1.D1: Project Marker Rendering**
    * *Description:* Navigate to the Map page and inspect the map container for markers corresponding to positioned projects.
    * *Expected:* Leaflet map (or fallback SVG) displays markers at specified coordinates.
    * *API:* `GET /api/projects`
17. **T1.D2: Marker Popup Info**
    * *Description:* Click a project marker on the map.
    * *Expected:* A popup displays showing the project name, code, company, document count, and issues count.
18. **T1.D3: Popup Navigation Redirection**
    * *Description:* Click a project marker, then click the "BIM 3D Viewer" button in the popup.
    * *Expected:* UI redirects to `/viewer`, setting the selected project as the active project.
19. **T1.D4: Unpositioned Sidebar List**
    * *Description:* Check the Map sidebar for the list of unpositioned projects.
    * *Expected:* Projects without coordinates are listed in the "Chưa định vị" section.
20. **T1.D5: Sidebar Center Map Action**
    * *Description:* Click a positioned project card in the sidebar.
    * *Expected:* Map centers and pans to that project's coordinates.

---

### Tier 2: Edge Cases, Role Restrictions, and Error Boundaries (20 Tests, 5 per feature)

#### Feature A: 3D Viewer Markup Tools (R1)
21. **T2.A1: Canvas Resize Scaling**
    * *Description:* Draw a circle in the center of the viewport, change the browser window size, and evaluate the markup circle coordinates.
    * *Expected:* The drawings maintain relative alignment because the system uses normalized coordinates (0 to 1) instead of fixed pixels.
22. **T2.A2: Screenshot DPR Merging Match**
    * *Description:* Run the screenshot merge command on a high-DPR (Retina) display.
    * *Expected:* The canvas dimensions scale dynamically with the Device Pixel Ratio, yielding a merged image without cropping or alignment shifts.
23. **T2.A3: Text Markup Commit**
    * *Description:* Select the Text tool, click on the canvas, type text, and press Enter.
    * *Expected:* Input box disappears, committing text to the canvas history.
24. **T2.A4: Text Markup Edit Cancel**
    * *Description:* Click on the canvas with the Text tool, enter text, and press Escape.
    * *Expected:* Text editor closes and no entry is added to the canvas history.
25. **T2.A5: Double-Click Issue Initiation**
    * *Description:* Double-click on the WebGL model canvas.
    * *Expected:* The system captures the current viewpoint and markup overlay, opening the "Create Issue" dialog with the screenshot preview.

#### Feature B: First-Person Walk Mode & 3D ViewCube (R2)
26. **T2.B1: Walk Mode Keyboard WASD Movement**
    * *Description:* Toggle Walk Mode and simulate pressing `w`, `a`, `s`, and `d`.
    * *Expected:* The camera's forward and strafe coordinates update in the scene.
27. **T2.B2: Walk Mode Elevation (Q/E) Shifts**
    * *Description:* Toggle Walk Mode and press `e` (raise) and `q` (lower).
    * *Expected:* Camera elevation coordinate updates.
28. **T2.B3: Walk Mode Shift Sprint Modifier**
    * *Description:* Press `w` with and without `Shift` held down.
    * *Expected:* Sprinting shifts the position 2.5 times faster per unit of delta time.
29. **T2.B4: Text Input Shielding**
    * *Description:* Open a text dialog or focus an input element, then press `w`, `a`, `s`, `d`.
    * *Expected:* Viewer keyboard listeners ignore inputs; camera does not move.
30. **T2.B5: Framerate Independence & Lag Limit**
    * *Description:* Update camera position simulating a frame lag of `0.5s`.
    * *Expected:* Camera movement limits the time delta to `0.1s` to prevent the user from passing through walls.

#### Feature C: ISO 19650 Document Management & Approval Workflows (R3)
31. **T2.C1: Engineer Role Access Constraints**
    * *Description:* Log in as an Engineer and attempt to PATCH a document status to `APPROVED`.
    * *Expected:* Server rejects request with `403 Forbidden`.
32. **T2.C2: Viewer Role Status Lock**
    * *Description:* Log in as a Viewer and attempt to transition any document.
    * *Expected:* Request rejected with `403 Forbidden`.
33. **T2.C3: State Machine Transition Rules Violation**
    * *Description:* Attempt to PATCH a document status directly from `WIP` to `APPROVED` or `PUBLISHED`.
    * *Expected:* Request rejected with `400 Bad Request` from the server's workflow service.
34. **T2.C4: Revision Incrementation & Reset**
    * *Description:* Create a new revision for an approved document.
    * *Expected:* The version increment code triggers (e.g. `P01.01` -> `P01.02`), and the status resets to `WIP`.
35. **T2.C5: Document Name Code Validation**
    * *Description:* Upload a document with an invalid naming convention (e.g., `PRJ01-STR-01` missing segments).
    * *Expected:* Server responds with `400 Bad Request` and details the naming code errors.

#### Feature D: GIS Map Integration (R4)
36. **T2.D1: Boundary Coordinate Enforcement**
    * *Description:* Send coordinates outside boundaries (e.g., Latitude `95.0`) to `PATCH /api/projects/:id`.
    * *Expected:* Server responds with `400 Bad Request`.
37. **T2.D2: Coordinate Clearing (Unpositioning)**
    * *Description:* Send null values for latitude and longitude.
    * *Expected:* The project changes state to unpositioned, removing the map marker.
38. **T2.D3: Offline SVG Fallback Activation**
    * *Description:* Simulate Leaflet script loading failure.
    * *Expected:* Page switches to rendering the SVG map fallback, displaying interactive boundary lines and SVG project dots.
39. **T2.D4: Real-time Counter Refresh**
    * *Description:* Add a document and an issue to a project, then view the map marker popup.
    * *Expected:* Document and issue counters reflect the updated database counts.
40. **T2.D5: Preset Default Coordinates**
    * *Description:* Create a new project without coordinates.
    * *Expected:* The project displays in the unpositioned list without causing coordinate errors on the map.

---

### Tier 3: Pairwise Cross-Feature Interactions (4 Tests)

1. **T3.1: Walk Mode Viewpoint Navigation & Markup Creation**
   * *Interacting Features:* Walk Mode (R2) + Markup Canvas (R1).
   * *Scenario:*
     1. Enter Walk Mode.
     2. Use WASD keys to walk inside the model to coordinates `{x: -12.5, y: 1.8, z: 5.4}`.
     3. Select the "Arrow" tool and draw an arrow pointing to a pipe.
     4. Double-click the canvas to open the "Create Issue" dialog.
   * *Expected:* The created issue contains camera coordinates matching the walk location, and the screenshot displays both the 3D pipe and the drawn markup.

2. **T3.2: Viewer Markups & ISO 19650 Lifecycle Integration**
   * *Interacting Features:* Markup Tools (R1) + Document Workflow (R3).
   * *Scenario:*
     1. Open a model document in `WIP` status.
     2. Draw markup annotations and create an issue.
     3. Transition the document status from `WIP -> PENDING -> APPROVED`.
     4. Access the issue details and verify the viewpoint redirection.
   * *Expected:* Issues and screenshots remain linked and viewpoint coordinates correctly orient the camera on the approved model.

3. **T3.3: GIS Map Redirection & 3D Viewer Autoload**
   * *Interacting Features:* GIS Map (R4) + Viewer Loading (R2/R1).
   * *Scenario:*
     1. Select a marker on the map.
     2. Click "BIM 3D Viewer" from the popup.
   * *Expected:* Browser navigates to `/viewer?doc=:id`, sets the active project context, auto-loads the associated IFC model, and displays the ViewCube and markup tools.

4. **T3.4: ISO 19650 Workflow Transitions & GIS Map Counters**
   * *Interacting Features:* Document Workflow (R3) + GIS Map (R4).
   * *Scenario:*
     1. Check document count for Project X on the GIS map.
     2. Transition a new document for Project X from `WIP -> PENDING -> APPROVED`.
     3. Re-examine the GIS Map project popup.
   * *Expected:* The document counter on the map popup updates in real-time.

---

### Tier 4: Real-World Workload Scenarios (5 Tests)

#### T4.1: BIM Design Review Cycle
* **Scenario:**
  1. An Engineer uploads a new IFC model (`PRJ01-ZN01-STR-L01-MO-S-0001.ifc`) which defaults to `WIP`.
  2. The Engineer opens the model in the viewer, enters Walk Mode, navigates inside, and spots an error.
  3. The Engineer draws a "Cloud" markup and adds text "Clash: Beam/Duct".
  4. Double-clicks to create a new Issue.
  5. Navigates to Documents and submits the file for review (`PENDING`).
  6. The BIM Manager reviews the PENDING file, views the issue, clicks the linked viewpoint to inspect, and marks the document as `APPROVED` (moving it to Shared).
* **Expected:** Complete walkthrough finishes successfully, validating the integration of all four premium features.

#### T4.2: Multi-Discipline Model Overlay & Inspections
* **Scenario:**
  1. BIM Manager clicks a project marker on the GIS Map and enters the Viewer.
  2. Manager opens the "Models" panel showing available server fragments (ARC, STR, MEP).
  3. Manager clicks "Load All" to overlay all three models.
  4. Manager uses WASD controls to walk through the overlay and ViewCube faces to align standard orthographic views.
* **Expected:** No WebGL rendering errors occur during model load, and cameras adjust smoothly across all three coordinate overlays.

#### T4.3: ISO 19650 Revision Control & Issue History
* **Scenario:**
  1. A document is marked as `REJECTED` by the BIM Manager, with issues linked to its first revision (`P01.01`).
  2. The Engineer uses the "Revise" feature to upload an updated IFC version (`P01.02`), resetting the document status to `WIP`.
  3. The Engineer opens the new version in the viewer.
* **Expected:* Historical issues are preserved and accessible, pointing to the original files, while the new version loads correctly.

#### T4.4: Construction Site Setup and VN-2000 Coordinate Calibration
* **Scenario:**
  1. Admin creates a new project representing a construction site in Da Nang, inputting coordinates `16.0544, 108.2022`.
  2. Admin verifies the marker is correctly positioned on the map.
  3. Admin uploads an IFC file with coordinate values in VN-2000 format.
  4. In the viewer, Admin clicks on a structural element.
* **Expected:** Element properties panel shows real-world VN-2000 coordinates mapping (using origin offsets) instead of local WebGL coordinates.

#### T4.5: Robustness, Security, and Concurrency Stress Test
* **Scenario:**
  1. Simulate an unauthorized user trying to bypass the client UI by sending direct status transition API requests.
  2. In Walk Mode, hold down walking keys while typing text in an input field.
  3. Rapidly trigger browser window resizing.
* **Expected:** Unauthorized API requests receive 403 errors, typing does not move the camera, and window resizing scales the markup canvas dynamically without breaking screenshot merges.
