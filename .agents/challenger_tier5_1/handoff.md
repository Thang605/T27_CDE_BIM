# Handoff Report - Challenger 1 (3D Viewer & GIS)

## 1. Observation

- **Backend Validation Paths**: `server/src/routes/project.routes.ts` uses schema validation for `latitude` and `longitude` range of [-90, 90] and [-180, 180], but lacks geographical project bounds checking.
- **Frontend Map Rendering Path**: `client/src/pages/MapPage.tsx` projects coordinates onto the Vietnam Map coordinate window using the following linear transformation logic:
  ```typescript
  const minLat = 8.0, maxLat = 24.0, minLng = 102.0, maxLng = 110.0;
  const width = 500, height = 800;
  const x = ((lng - minLng) / (maxLng - minLng)) * width;
  const y = height - ((lat - minLat) / (maxLat - minLat)) * height;
  ```
- **Keyboard Event Shielding in useViewer.ts**:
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
- **Backend Issue Route POST /issues**: Does not perform project membership verification checks, allowing any user with the correct role (e.g. `ENGINEER`) to post issues on any project.
- **Backend RFI Route POST /projects/:projectId/rfis**: Does not perform project membership verification checks.
- **Dynamic E2E Execution**: Run `npx tsx e2e/runner.ts` successfully executed 54 E2E tests including the 5 newly added adversarial test cases verifying these gaps.

---

## 2. Logic Chain

- **GIS Projection Overflow**: If a project's coordinates are set to `latitude = 85.0` and `longitude = 175.0` (which is valid according to the backend Zod validation), the frontend linear projection in `MapPage.tsx` yields `x = 4562.5` (outside SVG width 500) and `y = -3050.0` (outside SVG height 800). This causes rendering elements to spill off-screen without bounds clamping.
- **Camera Gimbal Lock Collinearity**: If look vector equals the camera's up vector (e.g. looking straight down/up), the cross product drops to zero length, causing numerical degeneracies in standard coordinate conversion matrix transforms. Standard view cube overrides this with `0.001` offset.
- **Keyboard Event Shielding Gap**: In walk mode, movement commands (`WASD` or arrows) are shielded only if `activeElement` matches `INPUT`, `TEXTAREA` or `contenteditable="true"`. Interactive `div` elements, custom filters/controls, or custom text entry containers are not shielded, causing concurrent camera movement while typing.
- **Cross-Tenant Access Leak**: Because backend `POST` routes on `/issues` and `/projects/:projectId/rfis` fail to cross-reference the user's project membership against the target `projectId` in `ProjectMember`, User B (Company B) can write directly into Project A (Company A).

---

## 3. Caveats

- We did not investigate browser-level behavior of Three.js coordinate limits (e.g., rendering limitations under extreme coordinates).
- We assumed that SQLite database constraints mimic production database architectures.

---

## 4. Conclusion

The application successfully manages baseline 3D viewing, coordinate mapping, and document status synchronization. However, several critical vulnerabilities are present:
1. **Security**: Absence of cross-tenant project membership checks on RFI and Issue endpoints.
2. **Robustness**: Lack of client-side bounds check for GIS SVG coordinates and general event shielding boundary limits for non-form elements.

These have been empirically verified and catalogued via E2E adversarial tests.

---

## 5. Verification Method

To verify these adversarial scenarios independently:
1. Run the test command:
   ```bash
   npx tsx e2e/runner.ts
   ```
2. Review test cases 50 to 54 in `e2e/specs.ts` to inspect the assertions proving the coordinate overflow, camera gimbal lock, shielding limits, and cross-tenant insertion vulnerabilities.
