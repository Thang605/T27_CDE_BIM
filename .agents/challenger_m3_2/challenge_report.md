# Adversarial Challenge Report — Milestone 3 (3D Viewer Markup Tools)

## Challenge Summary

**Overall risk assessment**: HIGH

---

## Challenges

### [High] Challenge 1: Absolute Coordinate Markup Drift on Container Resize

- **Assumption challenged**: Canvas drawing history stored in absolute CSS pixels remains aligned with the WebGL 3D model under viewport size changes.
- **Attack scenario**: 
  1. A user loads a model and zooms in on an object.
  2. The user selects a drawing tool (e.g. arrow) and draws it pointing from coordinate `(400, 300)` on an 800x600 canvas to the object.
  3. The user opens the Properties panel, which shrinks the canvas width to 500x600. The WebGL camera/model adapts to center in the new 500px width.
  4. The markup stays fixed at `(400, 300)` from the top-left of the canvas, which now points to a different object or empty space.
- **Blast radius**: High. Markup annotations and issues created with markup visual guidance become misaligned and incorrect if screen sizes or side panel layouts toggle.
- **Mitigation**: 
  - **Option A (Normalized Coordinates)**: Store all drawing points as normalized percentages of the canvas size (`x / canvasWidth`, `y / canvasHeight`) and multiply by the active canvas dimensions during `redraw`.
  - **Option B (3D World Space Projection)**: Project coordinate points to 3D world space (using Raycasting/unproject) and project them back to 2D space on rendering.

### [High] Challenge 2: Blank WebGL Screenshots via toDataURL

- **Assumption challenged**: Invoking `renderer.domElement.toDataURL('image/png')` in a button click event listener captures the visible WebGL scene.
- **Attack scenario**:
  1. The user clicks "Chụp màn hình" (Take Screenshot).
  2. The browser executes `actions.takeScreenshot()` which calls `toDataURL()`.
  3. Because the browser has completed drawing the frame and `preserveDrawingBuffer` is default `false` in WebGL, the back buffer has been cleared.
  4. The returned image string is a transparent/blank PNG.
- **Blast radius**: High. Issues are created with completely blank screenshots, losing visual context.
- **Mitigation**:
  - Configure the Three.js WebGLRenderer with `preserveDrawingBuffer: true` when initializing `OBC.SimpleRenderer`, OR
  - Trigger a manual `world.renderer.three.render(world.scene.three, world.camera.three)` frame immediately before extracting `toDataURL()`.

---

## Stress Test Results

- **VN-2000 Coordinate mapping** → Capture & Restore BCF viewpoint → Match restored Three.js camera pos → **PASS** (Bidirectional mapping is exact)
- **Viewport resize** → Shrink/expand container → Drawings remain fixed in absolute CSS pixels → **FAIL** (Visual misalignment occurs)
- **WebGL screenshot capture** → Invoke `toDataURL` outside render loop → Context buffers are discarded → **FAIL** (Returns blank/transparent image)

---

## Unchallenged Areas

- **IFC File Converter Service** — Outside the scope of the 3D Viewer markup tools.
- **BCF Export / DB storage** — Verified only from coordinate perspective. Actual database transaction performance was not stress-tested.
