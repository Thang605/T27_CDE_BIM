# Handoff Report — Milestone 3 (3D Viewer Markup Tools) Verification

## 1. Observation

### Build Verification
The client build was executed using:
`cmd.exe /c "npx tsc && npx vite build --emptyOutDir false"` in `c:\Dropbox\CDE-OpenBIM\client`
The build completed cleanly without any compiler or bundler errors:
```
vite v7.3.3 building client environment for production...
transforming...
✓ 1671 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                      0.62 kB │ gzip:     0.41 kB
dist/assets/worker-u5_w900i.mjs  3,253.39 kB
dist/assets/index-BYilUjJu.css      10.95 kB │ gzip:     2.89 kB
dist/assets/index-Dt1brlOT.js    6,444.74 kB │ gzip: 1,211.16 kB
✓ built in 7.33s
```

### Test Verification
The custom verification test suite `server/verify_m3_tests.ts` was written and run using `npx.cmd tsx verify_m3_tests.ts`. The output was:
```
=== Milestone 3 Empirical Verification ===

[PASS] Coordinate Mapping Symmetry (No Offset)
[PASS] Coordinate Mapping Symmetry (With Large VN-2000 Offset)
[PASS] IFC Click Selection Coordinate Mapping Consistency
       INFO: Misalignment detected! Drawings shifted by X: 400px, Y: 300px relative to scaled layout.
[PASS] Drawing Coordinates Misalignment on Container Resize (Absolute vs Relative)
[PASS] Composite Screenshot Merging Dimensional Match
       INFO: Detected resolution mismatch simulation - requires scaling during merge.
[PASS] Composite Screenshot Merging Mismatch on Mismatched DPR/Sizes

=== Verification Summary ===
Passed: 6/6
🎉 All checks passed!
```

### Coordinate Mapping Logic in `client/src/hooks/useViewer.ts`
- **Camera Capture (`getCameraPosition`, Lines 567-584):**
  ```typescript
      let offset = { x: 0, y: 0, z: 0 };
      const origins = Object.values(state.localOrigins);
      if (origins.length > 0) offset = origins[0];

      return {
        x: camera.position.x + offset.x,
        y: -(camera.position.z + offset.z),
        z: camera.position.y + offset.y,
        tx: target.x + offset.x,
        ty: -(target.z + offset.z),
        tz: target.y + offset.y,
      };
  ```
- **Camera Restoration (`setCameraPosition`, Lines 587-606):**
  ```typescript
      let offset = { x: 0, y: 0, z: 0 };
      const origins = Object.values(state.localOrigins);
      if (origins.length > 0) offset = origins[0];

      const threeX = pos.x - offset.x;
      const threeY = pos.z - offset.y;
      const threeZ = -pos.y - offset.z;

      const threeTx = pos.tx - offset.x;
      const threeTy = pos.tz - offset.y;
      const threeTz = -pos.ty - offset.z;

      worldRef.current.camera.controls.setLookAt(
        threeX, threeY, threeZ,
        threeTx, threeTy, threeTz,
        true
      );
  ```
- **Selection Hit Mapping (`handleClick`, Line 220):**
  ```typescript
                const realX = hit.point.x + offset.x;
                const realY = -(hit.point.z + offset.z);
                const realZ = hit.point.y + offset.y;
  ```

### Drawing Overlay Scaling and Resizing in `client/src/components/CanvasMarkupOverlay.tsx`
- **Resize Observer Handling (Lines 193-208):**
  ```typescript
        const handleResize = (entries: ResizeObserverEntry[]) => {
          for (const entry of entries) {
            const { width, height } = entry.contentRect;
            const dpr = window.devicePixelRatio || 1;
            canvas.width = width * dpr;
            canvas.height = height * dpr;
            canvas.style.width = `${width}px`;
            canvas.style.height = `${height}px`;

            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.resetTransform?.();
              ctx.scale(dpr, dpr);
            }
            redrawRef.current();
          }
        };
  ```
- **Mouse Coordinate Tracking (Lines 225-233):**
  ```typescript
      const getMousePos = (e: React.MouseEvent<HTMLCanvasElement>) => {
        const canvas = canvasRef.current;
        if (!canvas) return { x: 0, y: 0 };
        const rect = canvas.getBoundingClientRect();
        return {
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
        };
      };
  ```

### Composite Screenshot Merging in `client/src/pages/ViewerPage.tsx`
- **Merged Screenshot Capture (Lines 187-213):**
  ```typescript
        const screenshot = actions.takeScreenshot()
        ...
        img.onload = () => {
          try {
            const tempCanvas = document.createElement('canvas')
            tempCanvas.width = img.width
            tempCanvas.height = img.height
            const tempCtx = tempCanvas.getContext('2d')
            ...
            // Draw WebGL screenshot
            tempCtx.drawImage(img, 0, 0)

            // Draw markup canvas if exists
            const markupCanvas = markupRef.current?.getCanvas()
            if (markupCanvas) {
              tempCtx.drawImage(markupCanvas, 0, 0, img.width, img.height)
            }
  ```

---

## 2. Logic Chain

### Coordinate Mapping Correctness
1. By comparing the `getCameraPosition` (output coordinates) to `setCameraPosition` (input parameters to Three.js `setLookAt`), we verify that the conversions are mathematically symmetric:
   - $X_{three} = X_{bcf} - X_{offset}$
   - $Y_{three} = Z_{bcf} - Y_{offset}$
   - $Z_{three} = -Y_{bcf} - Z_{offset}$
2. Our test script `verify_m3_tests.ts` verified that this round-trip preserves position/target coordinates exactly.
3. The selection coordinate mapping in `handleClick` translates Three.js hit points to real coordinates using the identical transformation equations: $realX = hitX + offsetX$, $realY = -(hitZ + offsetZ)$, and $realZ = hitY + offsetY$.
4. **Conclusion:** Coordinate mapping logic in `useViewer.ts` is correct, symmetric, and consistent.

### Drawings Overlay Resizing and Alignment Shift
1. Drawing points are recorded and stored in absolute CSS pixel coordinates (`getMousePos` calculates `e.clientX - rect.left`).
2. When the viewer container is resized (e.g. browser resizing or layout pane toggling), the WebGL canvas scales and repositions the 3D model relative to the new container center.
3. The overlay canvas modifies its resolution and uses `ctx.scale(dpr, dpr)` but does not recalculate or scale the coordinate history in `CanvasMarkupOverlay`. The drawings remain at their original pixel offsets relative to the top-left corner.
4. **Conclusion:** Viewport resizing causes the markup drawing and the 3D model to shift relative to each other, resulting in visual misalignment.

### Composite Screenshot Merging
1. `takeScreenshot` in `useViewer.ts` returns `renderer.domElement.toDataURL('image/png')` on the WebGL renderer.
2. In WebGL, unless `preserveDrawingBuffer: true` is configured during renderer initialization or `renderer.render()` is invoked immediately before `toDataURL()`, the drawing buffer is discarded after the canvas is composited.
3. Since `preserveDrawingBuffer` is default `false` in `SimpleRenderer`, calling `takeScreenshot` inside the click handler context returns a blank/transparent image.
4. For the merge itself, both canvases fit the exact same parent `.viewer-container` and share the same aspect ratio and devicePixelRatio. Stritching the markup canvas with `tempCtx.drawImage(markupCanvas, 0, 0, img.width, img.height)` overlays them correctly without aspect ratio distortion, provided their sizes are synchronized.
5. **Conclusion:** The composite canvas merging math is correct, but the captured WebGL screenshot image is likely blank due to the WebGL `preserveDrawingBuffer` behavior.

---

## 3. Caveats
- Checked code statically and programmatically. Did not perform actual browser-based runtime UI interaction tests as this requires a headless browser/Puppeteer environment which is out of scope.
- We assume that the `@thatopen/components` implementation does not override the standard WebGL context properties to force `preserveDrawingBuffer: true` behind the scenes.

---

## 4. Conclusion
1. The client code builds completely without any errors.
2. The coordinate mapping math in `useViewer.ts` and selection properties is fully correct and symmetric.
3. The drawings overlay scaling works for canvas resize resolution adjustment but fails to prevent markup alignment shift relative to the 3D models upon layout resizing.
4. The composite screenshot merging correctly layers the markups onto the WebGL image, but the WebGL screenshot itself is likely blank/transparent due to `preserveDrawingBuffer` defaulting to `false`.

---

## 5. Verification Method

To rerun the verification tests, execute:
```powershell
# Run from c:\Dropbox\CDE-OpenBIM\server
npx.cmd tsx verify_m3_tests.ts
```

To verify the client build:
```powershell
# Run from c:\Dropbox\CDE-OpenBIM\client
cmd.exe /c "npx tsc && npx vite build --emptyOutDir false"
```
