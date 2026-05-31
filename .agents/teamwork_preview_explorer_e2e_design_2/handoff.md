# Handoff Report: E2E Test Suite Design

## 1. Observation
- **Existing Verification Files**:
  - `server/verify_m1_tests.ts`: Tests `PATCH /api/documents/:id/status` endpoint transitions for roles `ADMIN`, `BIM_MANAGER`, `ENGINEER`, and `VIEWER`. Includes login authentication checks.
  - `server/verify_m2_tests.ts`: Tests coordinate limits of projects at `PATCH /api/projects/:id` and `POST /api/projects` endpoints, verifying that coordinates outside latitude $[-90, 90]$ and longitude $[-180, 180]$ return `400 Bad Request`.
  - `server/verify_m3_tests.ts`: Mocks coordinate symmetry (BCF to Three.js mapping), layout resizing (absolute vs. relative coordinate shifting), and composite screenshot DPR (device pixel ratio) scaling mismatches.
  - `server/verify_m4_tests.ts`: Mocks Walk Mode keyboard walk updates, input focus text shields, lag frame movement delta capping, ViewCube CSS transforms, and top/bottom view singularity avoidance.
  - `client/src/tests/viewer.test.ts`: Client unit tests asserting ViewCube matrix3d calculations, walk mode WASD/Shift movements, and top/bottom view Z-offsets.
- **Client Application Pages and Components**:
  - `client/src/pages/MapPage.tsx` (lines 104-128): Leaflet library loads dynamically from `https://unpkg.com/leaflet@1.9.4/...` CDN with a linear projection fallback mapping for SVG rendering in offline states.
  - `client/src/pages/DocumentsPage.tsx` (lines 121-136): Filters document views dynamically based on tabs (`WIP`, `Shared`, `Published`, `Archived`).
  - `client/src/components/CanvasMarkupOverlay.tsx` (lines 228-239): Captures mouse events, normalizes drawn points coordinates to canvas width/height ratio, and renders markup types (Arrow, Freehand, Text, etc.).
  - `client/src/components/ViewCube.tsx` (lines 29-37): Maps 3D camera inverse matrices to CSS `matrix3d` transforms.

---

## 2. Logic Chain
1. **Challenge 1: WebGL/Canvas Interaction simulation**: Since pure server-based E2E fetch test suites lack an active browser window, mouse look, markup drawings, and 3D navigation cannot be tested natively.
   *Reasoning*: Normalizing coordinates in history array (as observed in `CanvasMarkupOverlay.tsx`) allows developers to programmatically dispatch synthetic mouse coordinates without worrying about the raw layout size.
2. **Challenge 2: CDN-dependent Map APIs**: GIS mapping scripts (`MapPage.tsx`) pull Leaflet dynamically from CDNs, which fails in isolated/offline test servers.
   *Reasoning*: Mocking `window.L` Leaflet APIs or forcing scripts to trigger the `onerror` event allows verification of the Vietnam outline fallback SVG linear projection calculations.
3. **Challenge 3: Walk mode conflicts with typing**: In Walk Mode, keyboard keypresses (W, A, S, D) shift the camera. If a user is typing a comment, the camera will fly away.
   *Reasoning*: The "text-shield" logic (observed in `verify_m4_tests.ts` and `useViewer.ts`) checks `document.activeElement` for input tags. Mocking focused inputs in E2E tests validates keyboard event isolation.
4. **Challenge 4: High-DPI DPR Screenshot Alignment**: Screenshots on high-DPI screens double canvas pixel coordinates, which shifts annotations during merge.
   *Reasoning*: The screenshot merging code calculates the ratio of canvas width to clientWidth and scales overlays on the merge context (observed in `verify_m3_tests.ts`).

---

## 3. Caveats
- This investigation is strictly read-only. No live application source code files have been modified.
- Assumes the existence of test seed users (`admin@abc-design.vn`, `bim@abc-design.vn`, `arc@abc-design.vn`, `viewer.test@cde-openbim.vn`) inside the SQLite test database for executing status transition requests.

---

## 4. Conclusion
A robust 4-tier E2E testing architecture has been designed that addresses interactive premium feature challenges (gimbal locks, coordinates boundary checks, dynamic library fail fallbacks, and text shields) using headless environment mocks and normalized coordinate testing strategies.

---

## 5. Verification Method
- Review the generated reports:
  - `c:\Dropbox\CDE-OpenBIM\.agents\teamwork_preview_explorer_e2e_design_2\analysis.md`
  - `c:\Dropbox\CDE-OpenBIM\.agents\teamwork_preview_explorer_e2e_design_2\handoff.md`
- Run existing unit and server verification suites to check base constraints:
  - Client tests: `npm run test` or `npx vitest client/src/tests/viewer.test.ts` (if configured).
  - Server validation script execution commands:
    ```powershell
    ts-node server/verify_m1_tests.ts
    ts-node server/verify_m2_tests.ts
    ts-node server/verify_m3_tests.ts
    ts-node server/verify_m4_tests.ts
    ```
