# E2E Test Suite Design Analysis

## Executive Summary
This document provides a comprehensive design for the End-to-End (E2E) test suite of CDE-OpenBIM. The analysis focuses on evaluating the existing verification scripts and designing E2E tests for the premium features: ISO 19650 document workflows, GIS maps, 3D markup drawing, and walk mode navigation. The proposed suite is structured across 4 Tiers, detailing a total of 49 discrete test cases.

---

## 1. Analysis of Existing Verification Scripts
The CDE-OpenBIM codebase contains several verification scripts that validate individual milestones and client-side logic. The key findings from analyzing these files are:

### A. `server/verify_m1_tests.ts` (Document Workflows)
- **Scope**: Programmatically boots an Express server on port `3002` and makes HTTP requests to test database-level document status transitions.
- **Verification Details**:
  - Tests user logins using credentials for `ADMIN`, `BIM_MANAGER`, `ENGINEER`, and `VIEWER`.
  - Verifies that status transitions follow the ISO 19650 state machine (WIP/REJECTED $\rightarrow$ PENDING, PENDING $\rightarrow$ APPROVED/REJECTED, APPROVED $\rightarrow$ PUBLISHED/ARCHIVED, PUBLISHED $\rightarrow$ ARCHIVED).
  - Asserts that state machine violations (e.g. WIP $\rightarrow$ APPROVED directly) return a `400 Bad Request`.
  - Asserts role-based access control (RBAC), verifying that VIEWER and ENGINEER cannot perform forbidden transitions, returning `403 Forbidden`.

### B. `server/verify_m2_tests.ts` (GIS Map Database & Endpoints)
- **Scope**: Boots Express on port `3003` to test coordinates creation and updates on the project endpoints.
- **Verification Details**:
  - Validates `POST /api/projects` and `PATCH /api/projects/:id` payloads.
  - Verifies that valid latitude/longitude coordinates are stored correctly.
  - Validates boundaries: coordinates must fall within standard geographical ranges (latitude $[-90, 90]$ and longitude $[-180, 180]$); out-of-bounds inputs return `400 Bad Request`.
  - Verifies that coordinates can be set to `null` to unposition a project on the map.

### C. `server/verify_m3_tests.ts` (Coordinate Mapping & Screenshot Merging Mocking)
- **Scope**: Programmatic unit tests validating coordinate transformation mathematics and canvas rendering behaviors.
- **Verification Details**:
  - **Coordinate Mapping Symmetry**: Verifies that mapping camera/target coordinates between the 3D model and the BCF (Building Collaboration Format) standard is symmetric (round-trip lossless) even when a large local origin offset is applied (e.g. VN-2000 coordinates).
  - **Drawing Overlay Scaling**: Tests how resizing the canvas container impacts coordinates. Demonstrates that absolute coordinates drift during container resize, leading to visual misalignment, while relative/normalized coordinates prevent this.
  - **Screenshot Merging**: Simulates merging a WebGL screenshot with a 2D markup canvas. Shows that different Device Pixel Ratios (DPR) cause dimension mismatches (e.g. standard resolution WebGL vs. Retina 2x markup canvas), which must be normalized during image compositing.

### D. `server/verify_m4_tests.ts` (Walk Mode & ViewCube Mocking)
- **Scope**: Mocks Three.js and keyboard interaction handling.
- **Verification Details**:
  - **Keyboard Walk Controls**: Simulates walk mode movement updates. Verifies that keys are only captured when walk mode is active.
  - **Text Input Shield**: Verifies that when standard HTML input elements (e.g. `INPUT`, `TEXTAREA`, or elements with `contenteditable="true"`) are focused, WASD walking controls are disabled.
  - **Framerate Independence**: Simulates delta time calculations, verifying that walking distance is proportional to time delta, and caps lag frames at `0.1s` to prevent "teleportation" glitches.
  - **ViewCube matrix3d Transform**: Verifies the translation of a Three.js camera rotation matrix to CSS `matrix3d` elements. Confirms that Y-up coordinates in Three.js map to Y-down coordinates in CSS by flipping specific matrix signs.
  - **Gimbal Lock Singularity Avoidance**: Confirms that top and bottom camera view alignments apply a `0.001` offset to the Z axis to prevent collinear singularity crashes.

### E. `client/src/tests/viewer.test.ts` (Client-Side Viewer Unit Tests)
- **Scope**: Runs in Node/TypeScript environment using manual mocks for browser globals (`window`, `document`).
- **Verification Details**:
  - Tests the identity rotation computation for the CSS `matrix3d` transform.
  - Verifies that walking movement distances at base speed ($15\text{ m/s}$) and sprint speed ($37.5\text{ m/s}$) map correctly over time.
  - Verifies that top and bottom orthographic camera views avoid gimbal lock collinearities by checking that the cross product of the view direction and up vectors remains non-zero.

---

## 2. E2E Testing Challenges & Solutions in a Fetch-Based/Pure Server Suite
Testing interactive 3D, canvas drawings, GIS maps, and event loops in a pure server/fetch-based environment without a real browser poses significant challenges. Below are proposed solutions to simulate these operations.

### A. Simulating Mouse look and Drag Events
- **Challenge**: 3D rotation and drawing markups rely on drag-and-drop mouse movements (`mousedown`, `mousemove`, `mouseup`). Without a mouse, these actions cannot be executed directly.
- **Solution**:
  - Expose a synthetic event dispatcher in a mock browser environment (e.g. JSDOM or Playwright headless browser).
  - Programmatically trigger sequences of custom mouse events with populated `clientX`, `clientY`, `button`, and delta coordinate values:
    ```javascript
    const canvas = document.querySelector('canvas');
    canvas.dispatchEvent(new MouseEvent('mousedown', { clientX: 100, clientY: 100, button: 0 }));
    canvas.dispatchEvent(new MouseEvent('mousemove', { clientX: 200, clientY: 150 }));
    canvas.dispatchEvent(new MouseEvent('mouseup'));
    ```
  - For tests checking canvas drawing state, verify that coordinate records in `history` match the normalized client coordinates:
    $$\left(x = \frac{\text{clientX} - \text{rect.left}}{\text{rect.width}},\; y = \frac{\text{clientY} - \text{rect.top}}{\text{rect.height}}\right)$$

### B. Simulating Frame Updates (Three.js Loop)
- **Challenge**: The rendering loop relies on browser-driven `requestAnimationFrame` which does not execute in headless server scripts, halting camera transitions.
- **Solution**:
  - Mock `requestAnimationFrame` to run synchronously or mock the `THREE.Clock` instance.
  - Trigger camera updates manually by calling the rendering controller update function with a mock clock delta (e.g. `clock.getDelta()` returned as a constant `0.016` seconds for a $60\text{ fps}$ simulation):
    ```typescript
    // In test harness
    const fakeDelta = 0.016; 
    onBeforeUpdateHandler(fakeDelta);
    ```
  - Check that the camera matrix has updated its translation coordinates by the distance formula:
    $$\text{distance} = \text{speed} \times \text{delta}$$

### C. Text-Shield Focus Simulation
- **Challenge**: Walking keys (W, A, S, D) can conflict with typing text (e.g. comments, typing issue details) inside the viewer.
- **Solution**:
  - Programmatically set `document.activeElement` to an element matching the blocking criteria (`INPUT`, `TEXTAREA`, or an element where `getAttribute('contenteditable') === 'true'`).
  - Dispatch a KeyboardEvent ('keydown', `{ key: 'w' }`) on `window` and assert that the viewer camera's position remains unchanged.

### D. Device Pixel Ratio (DPR) Scaling and Canvas Merging
- **Challenge**: High-density screens (DPR > 1) scale the WebGL canvas, creating a resolution mismatch with the 2D canvas overlay. When merging screenshots, this mismatch results in misaligned markups or crop errors.
- **Solution**:
  - In the E2E test runner, define a mock `window.devicePixelRatio = 2.0`.
  - Simulate canvas resize triggers to scale the markup canvas dimensions:
    $$\text{canvas.width} = \text{clientWidth} \times \text{DPR}$$
  - Verify that the merging code initializes a temporary canvas matching the physical dimensions of the WebGL capture and scales the markup overlay via `drawImage(markupCanvas, 0, 0, physicalWidth, physicalHeight)` to perform pixel-perfect alignment.

### E. Offline GIS Map Integration (Leaflet Fallback)
- **Challenge**: Headless servers or offline networks cannot load Leaflet scripts/CSS from external CDNs, leading to library failures.
- **Solution**:
  - Simulate script load failures by dispatching an `error` event on the script tag.
  - Verify that the React page renders the offline SVG fallback with the Vietnam polygon outline.
  - Assert coordinate linear translation accuracy via the SVG projection formula:
    $$x = \frac{\text{lng} - 102.0}{110.0 - 102.0} \times 500,\quad y = 800 - \left(\frac{\text{lat} - 8.0}{24.0 - 8.0} \times 800\right)$$
  - Confirm project coordinates translate to the correct SVG `<circle>` `cx` and `cy` attributes.

---

## 3. E2E Test Suite Case Design (4 Tiers)

### Tier 1: Core Feature Verification (20 Tests, 5 per feature)
*Focuses on happy path validation for each isolated module.*

| Test ID | Feature | Test Name | Input / Precondition | Process | Output / Expected Result |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **T1-ISO-1** | ISO 19650 | Initial WIP Upload | New IFC file, ENGINEER token. | Upload document via `POST /api/documents`. | Document status is `WIP`. Visible on WIP tab in Documents Page. |
| **T1-ISO-2** | ISO 19650 | Submit for Review | Document in `WIP` status, ENGINEER token. | Send review request `PATCH /api/documents/:id/status` with `status: 'PENDING'`. | Document transitions to `PENDING`. |
| **T1-ISO-3** | ISO 19650 | Approve Document | Document in `PENDING` status, BIM_MANAGER token. | Approve document `PATCH /api/documents/:id/status` with `status: 'APPROVED'`. | Document transitions to `APPROVED` (Shared folder). |
| **T1-ISO-4** | ISO 19650 | Reject Document | Document in `PENDING` status, BIM_MANAGER token. | Reject document `PATCH` with `status: 'REJECTED'` and reason string. | Document transitions to `REJECTED` (returned to WIP list). Reason stored in DB. |
| **T1-ISO-5** | ISO 19650 | Publish Document | Document in `APPROVED` status, BIM_MANAGER token. | Publish document `PATCH` with `status: 'PUBLISHED'`. | Document transitions to `PUBLISHED` folder. |
| **T1-GIS-1** | GIS Map | Create Project Coordinates | ADMIN token, Da Nang coords: `[16.0544, 108.2022]`. | Send `POST /api/projects` with coordinate payload. | Project created with 201. Coordinates recorded in database. |
| **T1-GIS-2** | GIS Map | Update Coordinates | Existing project, Hanoi coords: `[21.0285, 105.8542]`. | Send `PATCH /api/projects/:id` with new coordinates. | Coordinates updated to Hanoi. Database matches payload. |
| **T1-GIS-3** | GIS Map | Clear Coordinates | Existing positioned project. | Send `PATCH /api/projects/:id` with `latitude: null, longitude: null`. | Coordinates set to null. Project removed from map markers. |
| **T1-GIS-4** | GIS Map | Boundary Validation | Coords `[95.0, 108.2022]` (Lat out of bounds). | Send `POST /api/projects` with out-of-range coordinates. | API returns `400 Bad Request`. Database entry rejected. |
| **T1-GIS-5** | GIS Map | Default Coords Sidebar | Unpositioned project. | Load GIS Page sidebar list. | Project appears in "Unpositioned" list with link to project settings. |
| **T1-MUP-1** | 3D Markup | Annotation Canvas Toggle | Viewer loaded with IFC model. | Select "Freehand" tool from annotation toolbar. | CanvasMarkupOverlay changes pointer events to auto. Active drawing layer overlays 3D scene. |
| **T1-MUP-2** | 3D Markup | Draw Arrow Markup | "Arrow" tool selected. | Trigger synthetic mouse events: down at `(0.1, 0.1)`, move to `(0.5, 0.5)`, up. | An Arrow element is drawn. History array contains Arrow item with normalized points. |
| **T1-MUP-3** | 3D Markup | Draw Rectangle / Circle | "Circle" tool selected. | Trigger synthetic drag events: down at `(0.2, 0.2)` to `(0.4, 0.4)`. | Circle is rendered. History registers a Circle item. |
| **T1-MUP-4** | 3D Markup | Add Text Annotations | "Text" tool selected. | Click at `(0.5, 0.5)`. Type text "Clash Here" and press Enter. | Input field spawns, then commits text. Text item added to history. |
| **T1-MUP-5** | 3D Markup | Clear and Undo Actions | Active history containing 3 markups. | Click "Undo" button, then "Clear" button on toolbar. | First click removes last item (size: 2). Second click empties history. |
| **T1-WLK-1** | Walk Mode | Toggle Control Modes | Viewer loaded with IFC model. | Click "Walk Mode" button to toggle mode. | Navigation mode changes to `FirstPerson`. Controls pointer-lock / key binding. |
| **T1-WLK-2** | Walk Mode | Keyboard Walk Movement | Walk mode active. | Press key 'w' for 1 second (delta = 1.0). | Camera updates position forward by $15\text{ units}$ along look vector. |
| **T1-WLK-3** | Walk Mode | Sprint Acceleration | Walk mode active, shift key pressed. | Press key 'w' and 'Shift' for 1 second. | Camera updates position forward by $37.5\text{ units}$ (2.5x walk speed). |
| **T1-WLK-4** | Walk Mode | ViewCube Rotation Sync | Walk mode active. | Perform mouse drag look-around to rotate camera. | Three.js camera rotation updates. ViewCube element calculates matching `matrix3d` transform. |
| **T1-WLK-5** | Walk Mode | ViewCube Orthographic Align | Orbit mode active. | Click "Top" face of ViewCube. | Camera eye aligns to orthographic view offset `(tx, ty + dist, tz + 0.001)`. |

---

### Tier 2: Edge Cases, Boundaries, & Security (20 Tests, 5 per feature)
*Verifies system robustness, access controls, and validation boundary limits.*

| Test ID | Feature | Test Name | Input / Precondition | Process | Output / Expected Result |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **T2-ISO-6** | ISO 19650 | RBAC VIEWER Transition | Document in `WIP`, VIEWER token. | Send review request `PATCH /api/documents/:id/status` as VIEWER. | API returns `403 Forbidden`. Status remains unchanged in DB. |
| **T2-ISO-7** | ISO 19650 | RBAC ENGINEER Approval | Document in `PENDING`, ENGINEER token. | Send approval `PATCH` as ENGINEER. | API returns `403 Forbidden`. |
| **T2-ISO-8** | ISO 19650 | State Machine Skip Violation | Document in `WIP`, BIM_MANAGER token. | Attempt direct transition to `APPROVED` or `PUBLISHED`. | API returns `400 Bad Request` due to state machine path violation. |
| **T2-ISO-9** | ISO 19650 | Document Archiving | Document in `PUBLISHED`, BIM_MANAGER token. | Send transition to `ARCHIVED` status. | Document transitions to `ARCHIVED`. View hidden from active tabs. |
| **T2-ISO-10**| ISO 19650 | Naming Scheme Validation | Document with name `my_file.pdf` (non-standard). | Attempt to upload document via API. | Upload rejected or flags naming convention error. |
| **T2-GIS-6** | GIS Map | CDN Fail SVG Fallback | Map Page loaded. Leaflet CDN blocked. | Simulate script load error on the DOM head element. | Map falls back to Vietnam SVG projection. Title tag shows "OFFLINE (SVG)". |
| **T2-GIS-7** | GIS Map | SVG Linear Projection | Positioned projects database. | Render Vietnam SVG fallback with coords `[16.0544, 108.2022]`. | SVG `<circle>` rendered at linear calculated `(cx: 388, cy: 397)`. |
| **T2-GIS-8** | GIS Map | Marker Click Navigation | GIS Map active, mock leaflet loaded. | Click project marker popup "BIM 3D Viewer" button. | Active project saved in localStorage. Router redirects to `/viewer`. |
| **T2-GIS-9** | GIS Map | Position Grouping | Coordinated & coordinate-less projects. | Load projects list in GIS Sidebar. | Sidebar filters list: Coordinates-present in "Positioned", others in "Unpositioned". |
| **T2-GIS-10**| GIS Map | Project Sidebar Filter | Multiple projects in DB. | Type query in sidebar search input. | Project list filters to matching project names. |
| **T2-MUP-6** | 3D Markup | Resize Coordinate Scaling | Canvas drawn items present. | Resize canvas container width from $800\text{px}$ to $1600\text{px}$ (ResizeObserver). | Normalized coordinate calculations scale to match new resolution, keeping markups aligned. |
| **T2-MUP-7** | 3D Markup | High-DPI DPR Scaling | DPR set to 2.0 (Retina). | Draw markups. | Canvas buffer dimensions double standard size. Render context scaled by 2x. |
| **T2-MUP-8** | 3D Markup | Crop-free Merge Scaling | High-DPI screen, markup active. | Capture WebGL view and merge markup layer. | Screenshot scaled to match markup dimensions, preventing cropping. |
| **T2-MUP-9** | 3D Markup | Draw Cloud Curves | "Cloud" tool active. | Drag mouse from `(0.1, 0.1)` to `(0.3, 0.3)`. | Cloud markup side calculations draw quadratic curves along bounding box. |
| **T2-MUP-10**| 3D Markup | Export Screenshot base64 | Active markup drawing history. | Call screenshot merge utility function. | Returns base64 string matching `data:image/png;base64...` headers. |
| **T2-WLK-6** | Walk Mode | Keyboard input shield | Walk mode active. Focus on text input. | Press key 'w'. | Key capture blocked by input shield. Camera position remains static. |
| **T2-WLK-7** | Walk Mode | ViewCube Singular Offset | Walk mode active. | Click ViewCube "Bottom" face. | Camera aligns to Y-down. Offset value $0.001$ prevents collinear gimbal lock. |
| **T2-WLK-8** | Walk Mode | Lag Frame Teleport Shield | Walk mode active. | Trigger movement frame with simulated lag delta = `0.5s`. | Delta capped to `0.1s`. Camera travels $1.5\text{ units}$ (preventing clipping bugs). |
| **T2-WLK-9** | Walk Mode | Mouse Look Pitch Limits | Walk mode active. | Drag mouse vertically to rotate camera pitch up past 90 degrees. | Pitch restricted between $-90^\circ$ and $90^\circ$, avoiding screen inversion. |
| **T2-WLK-10**| Walk Mode | Vertical Elevation Keys | Walk mode active. | Press key 'e' (upward) and 'q' (downward) sequentially. | Camera position increments along vertical axis (elevation) correctly. |

---

### Tier 3: Pairwise Cross-Feature Integration (4 Tests)
*Validates the interaction boundary interfaces between premium modules.*

#### T3-X-1: Walk Mode + Issue Creation with 3D Markup Export
- **Feature Interaction**: Walk Mode (WLK) $\leftrightarrow$ 3D Markup (MUP) $\leftrightarrow$ Issues Page.
- **Description**: Verifies that a user can walk through the model, identify a clash, highlight it, and create an issue.
- **Precondition**: Model loaded, walk mode active.
- **Process**:
  1. Walk to a specific camera location `(x, y, z)` inside the building using W/A/S/D keys.
  2. Toggle to "Circle" markup tool and draw a circle highlighting a pipe.
  3. Double-click to trigger "Create Issue" dialog.
  4. Write issue description and save.
- **Expected Result**: Issue created in DB containing the correct camera location coordinates and a merged base64 screenshot displaying the red circle annotation.

#### T3-X-2: ISO 19650 Selection from GIS Map Navigation
- **Feature Interaction**: GIS Map (GIS) $\leftrightarrow$ ISO 19650 Workflows (ISO).
- **Description**: Verifies that navigating from a specific GIS project marker filters documents correctly.
- **Precondition**: Multiple projects in DB with different ISO 19650 document files.
- **Process**:
  1. Load GIS Map page.
  2. Click a project marker (e.g. "Da Nang Bridge").
  3. Click "Tài liệu" button inside the popup.
  4. Documents page loads.
- **Expected Result**: Active project in localStorage updates. Documents page only filters and lists document files corresponding to "Da Nang Bridge", organized under WIP, Shared, Published, and Archived tabs.

#### T3-X-3: ViewCube Camera Alignment Reset during Walk Mode
- **Feature Interaction**: Walk Mode (WLK) $\leftrightarrow$ ViewCube Helper (WLK).
- **Description**: Verifies that aligning camera via ViewCube resets walk mode navigation.
- **Precondition**: Walk mode active (`navigationMode: 'FirstPerson'`).
- **Process**:
  1. Click "Front" face of the ViewCube helper.
- **Expected Result**: Camera navigation mode reverts to `Orbit`, camera shifts to Front orthographic view, and walk key handlers are unbound.

#### T3-X-4: Coordinate Mapping with Large VN-2000 GIS Offsets
- **Feature Interaction**: GIS Map (GIS) $\leftrightarrow$ 3D Viewer Element Selection (MUP).
- **Description**: Verifies that coordinate mapping functions translate between local model space and global VN-2000 coordinates accurately.
- **Precondition**: Model loaded with VN-2000 origin offset defined in database.
- **Process**:
  1. Click on a column element in the 3D model.
  2. Read coordinates from properties panel.
- **Expected Result**: Selection coordinate properties in the viewer panel display matching global coordinates (e.g. $X + \text{offset.x}$) rather than local zeroed space.

---

### Tier 4: Real-World Workload Scenarios (5 Tests)
*Tests complete end-to-end user journeys simulating production workloads.*

#### T4-S-1: Multi-role ISO 19650 Review and Clash Issue Assignment
- **Description**: Simulates the full cycle of uploading a model, finding a clash, drawing markups, generating an issue, rejecting the model, and updating history.
- **Journey Steps**:
  1. **Upload**: User with role `ENGINEER` uploads structural model revision `P01.01` (`POST /api/documents`). Status defaults to `WIP`.
  2. **Submit**: ENGINEER requests review (`PATCH /api/documents/:id/status` to `PENDING`).
  3. **Review & Markup**: User with role `BIM_MANAGER` loads model in 3D Viewer, detects clash between Structural column and MEP pipe, draws a markup highlighting the collision, adds text "Re-route duct", and triggers issue creation.
  4. **Reject**: BIM_MANAGER rejects the document back to `WIP` with reason "Clash found in ductwork".
  5. **Verification**: Verify that the document status returned to `REJECTED`/`WIP`, and the assigned issue contains the merged screenshot showing the markup annotations.

#### T4-S-2: GIS Map Project Coordination and Walk Mode Walkthrough
- **Description**: Simulates project coordination: positioning a project on the GIS map, navigating from the map marker, loading its model, and walking inside.
- **Journey Steps**:
  1. **Position**: ADMIN logs in and creates a project in Da Nang with coordinates `[16.0544, 108.2022]`.
  2. **Locate**: BIM_MANAGER opens Map Page, clicks Da Nang marker, and clicks "BIM 3D Viewer".
  3. **Load**: Viewer page fetches and renders the associated model.
  4. **Walk**: BIM_MANAGER toggles Walk Mode, navigates inside the building using W/S/A/D keys, and uses mouse look to examine structural components.
  5. **Verification**: Verify the model loaded correctly, walk controls updated camera coordinates, and no boundary clipping issues occurred.

#### T4-S-3: Lossless GLB Conversion and 3D ViewCube Face-to-Face Check
- **Description**: Simulates upload of a raw IFC file, its backend GLB conversion, loading, and viewpoint inspections.
- **Journey Steps**:
  1. **Upload**: ENGINEER uploads an IFC model to the CDE system.
  2. **Convert**: Server triggers lossless GLB conversion to reduce client memory pressure.
  3. **Load**: Tester loads the converted GLB in the 3D Viewer.
  4. **Inspect**: Tester sequentially clicks "Top", "Bottom", "Left", "Right", "Front", "Back" faces of the ViewCube.
  5. **Verification**: Verify that the GLB loaded successfully, and the camera moved to the correct orthographic views with the gimbal lock offset.

#### T4-S-4: Collaborative Markup Review and Archival Lifecycle
- **Description**: Simulates version control, approval, publishing, and archival of historical models.
- **Journey Steps**:
  1. **Version 1**: ENGINEER uploads revision `P01.01`, submits it, BIM_MANAGER approves, and publishes it. Status becomes `PUBLISHED`.
  2. **Version 2**: ENGINEER uploads a revised model version `P01.02` to WIP.
  3. **Archive**: Once `P01.02` is approved and published, BIM_MANAGER transitions the older `P01.01` model status to `ARCHIVED`.
  4. **Verification**: Verify that `P01.01` is moved to the Archived folder and cannot be modified or re-submitted, while remaining accessible as read-only.

#### T4-S-5: Adversarial Boundary Attacks and Error Recovery
- **Description**: Validates security constraints, payload sanitation, and UI error tolerance.
- **Journey Steps**:
  1. **Status Bypass Attack**: Attacker attempts to bypass the workflow review steps by sending a `PATCH` request directly from `WIP` to `PUBLISHED` or `ARCHIVED`. Verify that the server returns `400 Bad Request`.
  2. **Coordinate Overflow Attack**: Attacker attempts to set coordinates to invalid ranges (`latitude = 100`, `longitude = -250`). Verify that the server responds with `400 Bad Request`.
  3. **Corrupted File Recovery**: Tester uploads a corrupted or empty IFC file. Verify that the 3D Viewer parser handles the error gracefully, displays the error alert banner, and does not crash the React app.
