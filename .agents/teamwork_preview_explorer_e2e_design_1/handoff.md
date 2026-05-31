# E2E Test Suite Design - Handoff Report

## 1. Observation
I have performed a thorough read-only analysis of the CDE-OpenBIM codebase and identified the architectural patterns and implementations:

* **Markup Canvas Tools:** In `client/src/components/CanvasMarkupOverlay.tsx`:
  ```typescript
  type DrawingItem =
    | { type: 'freehand'; points: Point[] }
    | { type: 'arrow'; start: Point; end: Point }
    | { type: 'rectangle'; start: Point; end: Point }
    | { type: 'circle'; start: Point; end: Point }
    | { type: 'cloud'; start: Point; end: Point }
    | { type: 'text'; x: number; y: number; text: string };
  ```
  It utilizes a Canvas resized dynamically via `ResizeObserver` (lines 197-221) and scales drawn points using coordinates normalized between 0 and 1.
* **Walk Mode Navigation & Input Shielding:** In `client/src/hooks/useViewer.ts` (lines 646-655):
  ```typescript
  const handleKeyDown = (e: KeyboardEvent) => {
    if (camera.mode.id !== 'FirstPerson') return;
    const activeEl = document.activeElement;
    if (activeEl && (
      activeEl.tagName === 'INPUT' || 
      activeEl.tagName === 'TEXTAREA' || 
      activeEl.getAttribute('contenteditable') === 'true'
    )) {
      return;
    }
  ```
  This logic intercepts WASD and Arrow key events, shielding inputs from camera movements when form elements are focused.
* **ViewCube Singularity Mitigation:** In `client/src/hooks/useViewer.ts` (lines 754-763), camera alignment for top and bottom faces adds/subtracts a minor offset (`0.001` or `-0.001` to `z` axis) to prevent division-by-zero gimbal locks:
  ```typescript
  case 'top':
    await controls.setLookAt(target.x, target.y + distance, target.z + 0.001, target.x, target.y, target.z, true);
    break;
  case 'bottom':
    await controls.setLookAt(target.x, target.y - distance, target.z - 0.001, target.x, target.y, target.z, true);
    break;
  ```
* **ISO 19650 Status and Roles:** In `server/src/routes/document.routes.ts` (lines 295-304):
  ```typescript
  const userRole = req.user!.role;
  if (userRole === 'ENGINEER' && status !== 'PENDING') {
    res.status(403).json({ error: 'Engineers can only submit documents for review (status: PENDING)' });
    return;
  }
  if (userRole === 'VIEWER') {
    res.status(403).json({ error: 'Viewers are not allowed to update status' });
    return;
  }
  ```
  Status transitions are strictly validated. Under `client/src/pages/DocumentsPage.tsx` (lines 121-131), the tabs group status folders: WIP (WIP, PENDING, REJECTED), Shared (APPROVED), Published (PUBLISHED), and Archived (ARCHIVED).
* **GIS Map Coordinates:** In `client/src/pages/MapPage.tsx` (line 138), centers default map to Da Nang coordinate `[16.0544, 108.2022]` and includes an offline fallback rendering project dots on a custom Vietnam boundaries outline (lines 7-53).
* **Existing Verification Runners:** `server/verify_m1_tests.ts` starts Express on port `3002` dynamically by calling `await import('./src/index.js')` (lines 45-48) and waiting 3 seconds before querying endpoints.

---

## 2. Logic Chain
1. **Isolated Backend/Frontend Dev Setup:** Because the server starts by loading `./src/index.js` and requires a configured database, the E2E runner can execute migrations and start the Express server on an isolated port (e.g. `PORT=3005`), pointing to a clean SQLite test file (`test_e2e.db`).
2. **Playwright Selection:** Playwright is chosen as the test runner because the codebase features complex 3D WebGL scenes (Three.js/thatopen), 2D HTML5 canvas overlays, Leaflet maps, and raw keystroke handlers. Playwright is capable of simulating these browser-level GPU integrations.
3. **Four-Tiered Coverage Strategy:**
   * **Tier 1 (Happy Paths):** Tests fundamental workflows of each of the 4 features under ordinary states to establish baseline correctness (e.g., drawing shapes, walk toggles, tab filtering, coordinate markups).
   * **Tier 2 (Edge cases & Boundaries):** Enforces bounds on numeric coordinates, roles validations, event shielding, framerate speed limits, and window scaling drift.
   * **Tier 3 (Pairwise):** Validates combinations of components, such as Walk Mode camera coordinates saving with custom canvas markups or GIS redirection leading to automatic IFC/Fragment rendering.
   * **Tier 4 (Real-world Workload):** Replicates end-to-end user behaviors (e.g. Engineer upload -> Walk mode clash detection -> Issue creation -> Document review request -> Admin approval).

---

## 3. Caveats
* **WebGL Headless Limitations:** Running Three.js tests in virtual pipelines (CI/CD) occasionally fails to initialize WebGL context without specific flags (e.g. `--use-gl=swiftshader` or `--headless`). The Playwright config must include browser launch options supporting software rendering.
* **Leaflet CDN Availability:** Because the GIS Map page loads Leaflet dynamically from UNPKG CDN, tests may fall back to SVG offline rendering mode if internet connection is disabled. Both online Leaflet and offline SVG fallback must be supported by tests.
* **Prisma Seed and Migration Execution:** The runner assumes Prisma CLI commands are globally executable to clear/re-create the SQLite test db before running test tasks.

---

## 4. Conclusion
We have completed a comprehensive read-only review and designed an E2E test plan targeting all premium integrations. The detailed test configurations, architecture specs, and 49 specific test cases have been fully written to `analysis.md` in our workspace directory. No application source code has been changed.

---

## 5. Verification Method
To verify this investigation design:
1. Inspect the written plan files:
   * **Plan file:** `c:\Dropbox\CDE-OpenBIM\.agents\teamwork_preview_explorer_e2e_design_1\analysis.md`
   * **Handoff file:** `c:\Dropbox\CDE-OpenBIM\.agents\teamwork_preview_explorer_e2e_design_1\handoff.md`
2. Validate that each E2E test case maps directly to user-required features (R1: Markups, R2: Walk Mode & ViewCube, R3: ISO 19650, R4: GIS Map).
3. Confirm that the isolated port Express startup strategy conforms to the patterns modeled in existing verification scripts (`verify_m1_tests.ts`, `verify_m2_tests.ts`).
