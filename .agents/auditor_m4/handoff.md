# Forensic Audit & Handoff Report — Milestone 4

## Forensic Audit Report

**Work Product**: Milestone 4 (First-Person Walk Mode & 3D ViewCube)
**Profile**: General Project
**Verdict**: CLEAN

### Phase Results
- **Hardcoded output detection**: PASS — Checked modified source files for strings or constants that would bypass tests. No hardcoded test assertions, facade returns, or bypass conditions were found.
- **Facade detection**: PASS — Walk Mode uses real keyboard events and shifts `OBC.OrthoPerspectiveCamera` controls coordinates. ViewCube dynamically syncs with the camera view matrix (`matrixWorldInverse` row/column components mapped from Y-up to Y-down) on every frame.
- **Pre-populated artifact detection**: PASS — Checked for pre-existing log files or fabricated verification artifacts; none were found.
- **Build and run**: PASS — Successfully compiled the codebase and executed Milestone 2, Milestone 3, and custom Milestone 4 test suites.
- **Output verification**: PASS — Ran custom simulations for matrix transformations, camera step distances, and look-around target shifting to verify correct mathematical output.
- **Dependency audit**: PASS — No prohibited external dependencies were introduced; the implementation relies solely on the standard `@thatopen/components` and Three.js frameworks.

---

## 1. Observation

- **Modified Files for Milestone 4**:
  - `client/src/hooks/useViewer.ts` (Walk Mode event listeners, clock delta processing, WASD camera movement controls hook, typing focus check).
  - `client/src/components/ViewCube.tsx` (CSS-based 3D ViewCube container, Y-up to Y-down matrix mapping, face alignment presets click handler).
  - `client/src/pages/ViewerPage.tsx` (Mounting ViewCube, rendering Walk/Orbit Mode navigation and projection controls).
  - `client/src/index.css` (ViewCube container, faces transforms, hover colors).

- **Walk Mode Key Handler & Active Element Check**:
  In `client/src/hooks/useViewer.ts` (lines 648-655):
  ```typescript
  const activeEl = document.activeElement;
  if (activeEl && (
    activeEl.tagName === 'INPUT' || 
    activeEl.tagName === 'TEXTAREA' || 
    activeEl.getAttribute('contenteditable') === 'true'
  )) {
    return;
  }
  ```

- **ViewCube Matrix Rotation Mapping**:
  In `client/src/components/ViewCube.tsx` (lines 27-36):
  ```typescript
  const elements = threeCamera.matrixWorldInverse.elements;

  // Map Three.js Y-up to CSS Y-down by flipping signs for Y-related terms
  const transform = `matrix3d(
    ${elements[0]}, ${-elements[1]}, ${elements[2]}, 0,
    ${-elements[4]}, ${elements[5]}, ${-elements[6]}, 0,
    ${elements[8]}, ${-elements[9]}, ${elements[10]}, 0,
    0, 0, 0, 1
  )`;
  ```

- **Command Outputs**:
  Running `powershell -ExecutionPolicy Bypass -Command "node client/src/verify_milestone4.cjs"`:
  ```
  🧪 Starting Milestone 4 Verification Tests...

  ✅ PASS: Walk Mode Static Analysis and Key Handlers
  ✅ PASS: ViewCube Static Analysis and Dynamic Matrix Transform Mapping
  ✅ PASS: Integration on Viewer Page
  ✅ PASS: Simulation of ViewCube Rotation CSS Transform Mapping
  ✅ PASS: Simulation of Walk Mode Camera Position Delta Calculation
  ✅ PASS: Simulation of In-Place Look-Around Camera Target Adjustment

  📊 TEST RESULTS SUMMARY:
  Passed: 6/6
  All verification tests passed successfully!
  ```

  Running `powershell -ExecutionPolicy Bypass -Command "npx tsx server/verify_m3_tests.ts"`:
  ```
  === Milestone 3 Empirical Verification ===
  ...
  Passed: 6/6
  🎉 All checks passed!
  ```

  Running `powershell -ExecutionPolicy Bypass -Command "npx tsx server/verify_m2_tests.ts"`:
  ```
  === Starting Milestone 2 Coordinates Verification ===
  ...
  Summary: 7/7 passed.
  🎉 All Milestone 2 tests passed!
  ```

---

## 2. Logic Chain

1. **Authenticity of WASD Walk Mode**: By inspecting `useViewer.ts`, we see that the keypress events (`W`, `A`, `S`, `D`, `Q`, `E` and arrows) set boolean flags inside a persistent ref `pressedKeys`. An animation frame handler is attached to `camera.onBeforeUpdate` where it calculates the time delta via `THREE.Clock`, checks key states, and moves the camera programmatically using `controls.forward(distance, false)` and `controls.truck(distance, 0, false)`. This establishes that keypresses translate to real 3D movement in-engine.
2. **Robust Input Focus Guard**: In `useViewer.ts`, the check on `document.activeElement` tags (`INPUT`, `TEXTAREA`, or `contenteditable` attributes) stops camera movement inputs when typing, ensuring typing in issue panels or search bars does not move the camera.
3. **Authenticity of ViewCube Rotation**: In `ViewCube.tsx`, the component registers an update hook `camera.onBeforeUpdate.add(updateCubeRotation)` which executes on every frame. It retrieves `threeCamera.matrixWorldInverse.elements` (the view matrix representing camera orientation) and translates it to CSS `matrix3d` elements. The negation of Y-axis elements (`elements[1]`, `elements[4]`, `elements[6]`, `elements[9]`) converts Three.js's Y-up orientation to CSS's Y-down layout. Clicking the faces invokes `onAlign` which targets `actions.alignCamera` on the viewer, executing `controls.setLookAt(...)` to rotate the camera to standard preset views. This validates that the ViewCube transforms dynamically rather than being mock/static.
4. **Conclusion Support**: Static analysis confirms that no mock results, bypasses, or facade implementations are present. Behavior verification is fully backed by running automated test scripts (M2, M3, and custom M4) that pass 100%. Therefore, the verdict is CLEAN.

---

## 3. Caveats

- **Mouse Pointer Lock**: While entering Walk Mode, clicking the canvas locks the pointer using the browser Pointer Lock API (which can be escaped with `ESC`). Key event handlers expect a standard QWERTY layout. No other keyboard layout quirks are covered.

---

## 4. Conclusion

- The Milestone 4 implementation is **CLEAN** and complies with the requirements. It has no facades, hardcoded test logic, or mock bypass mechanisms. The WASD keys move the camera, and the ViewCube transforms dynamically under realistic camera orientation changes.

---

## 5. Verification Method

To verify the audit results and run the tests:

1. **Verify static files**:
   - Inspect `client/src/hooks/useViewer.ts` for camera creation (`world.camera = new OBC.OrthoPerspectiveCamera(components)`) and Walk Mode handler.
   - Inspect `client/src/components/ViewCube.tsx` for Y-axis matrix negations (`-elements[1]`, etc.).
2. **Run programmatic tests**:
   - Execute the Milestone 4 verification test:
     `powershell -ExecutionPolicy Bypass -Command "node client/src/verify_milestone4.cjs"`
   - Execute the Milestone 2 verification test:
     `powershell -ExecutionPolicy Bypass -Command "npx tsx server/verify_m2_tests.ts"`
   - Execute the Milestone 3 verification test:
     `powershell -ExecutionPolicy Bypass -Command "npx tsx server/verify_m3_tests.ts"`
