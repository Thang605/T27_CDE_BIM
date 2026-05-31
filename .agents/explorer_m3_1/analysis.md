# Analysis: Milestone 3 - 3D Viewer Markup Tools

This analysis provides a comprehensive design and implementation plan for implementing Milestone 3 (3D Viewer Markup Tools) in the CDE-OpenBIM application.

---

## 1. Current Codebase State

The relevant components of the 3D Viewer and Issue system are:
1. **`client/src/pages/ViewerPage.tsx`**: Main page rendering the 3D Viewer. It contains the container for the WebGL canvas, the sidebar panels (Models, Properties, Clash, Search, Compare), and a vertical toolbar on the left.
2. **`client/src/hooks/useViewer.ts`**: React hook encapsulating the `@thatopen/components` and `Three.js` setup. It initializes the renderer, camera, scene, grids, and loader. Crucially, it exposes the actions `takeScreenshot()` (capturing the WebGL `toDataURL`) and `getCameraPosition()`.
3. **`client/src/components/ViewerIssueDialog.tsx`**: Modal for creating an issue. It takes `screenshot` (base64 image) and `cameraPosition` as props and submits them to `POST /api/issues`.
4. **`client/src/pages/IssuesPage.tsx`**: Pages listing issues and displaying details in a drawer. It has a "Xem trong 3D" button that navigates to `/viewer?issueId={id}`, but this parameter is currently ignored by the viewer page.

### Current Screenshotting Flow
When a screenshot or issue is created:
1. `takeScreenshot()` is called on the Three.js WebGL renderer's `<canvas>`.
2. This captures only the WebGL viewport and misses any overlays.
3. The base64 screenshot is passed to `ViewerIssueDialog.tsx` to preview and upload to the database.

---

## 2. Proposed Design & Architecture

### A. Drawing Overlay Canvas
A transparent 2D `<canvas>` element (`#markup-overlay-canvas`) will be positioned absolutely on top of the WebGL canvas within `.viewer-container`.
* **Drawing Mode Active**: `pointer-events: auto` (intercepts mouse movements to draw shapes, disabling 3D camera rotation).
* **Drawing Mode Inactive**: `pointer-events: none` (transparent to mouse events, permitting normal 3D navigation while still displaying the drawings).

To support high-DPI (Retina) screens, the canvas dimensions are adjusted using `window.devicePixelRatio` and the context is scaled accordingly:
```typescript
const dpr = window.devicePixelRatio || 1;
canvas.width = rect.width * dpr;
canvas.height = rect.height * dpr;
ctx.scale(dpr, dpr);
```

### B. Vector-Based Drawing Model
Rather than drawing destructively onto a raster canvas, drawings will be managed as a React state array of `Shape` objects. This allows:
1. Crisp redrawing on resize/retina screens.
2. Support for **Undo** (removing the last item from the array).
3. Live previewing during mouse drags.
4. Clean text rendering and input positioning.

```typescript
interface Shape {
  id: string;
  type: 'freehand' | 'arrow' | 'rectangle' | 'circle' | 'cloud' | 'text';
  points: { x: number; y: number }[]; // points[0] is start, points[1] is end
  text?: string;
  color: string;
  lineWidth: number;
}
```

### C. Annotation Rendering Algorithms
* **Freehand**: Connects a series of points using `ctx.lineTo`.
* **Rectangle**: Standard `ctx.strokeRect`.
* **Circle**: Renders an ellipse inside the bounding box using `ctx.ellipse`.
* **Arrow**: Computes the direction angle between start and end point, draws the main shaft line, and appends a filled triangular arrowhead at the end point.
* **Revision Cloud**: Draws a bounding box where each border is composed of a series of quadratic curve arcs ("bumps") with a configurable radius.
* **Text**: Displays an in-place HTML input editor at the click coordinate. Once submitted, the text is drawn using `ctx.fillText`.

### D. Screenshot and Annotation Merging
To merge drawings with the WebGL view:
1. Retrieve the base64 screenshot from the WebGL canvas via `actions.takeScreenshot()`.
2. Load it into a temporary `Image` object.
3. Instantiate a hidden, temporary canvas of the same dimensions as the image.
4. Draw the WebGL image, and then overlay the drawing canvas stretched/fit to match.
5. Retrieve the combined image via `canvas.toDataURL()`.

### E. Issue View Teleportation
1. Expose `setCameraPosition` in `useViewer.ts` that maps database/BCF coordinates back into Three.js space by reversing the local origin offsets.
2. Read the `issueId` query param in `ViewerPage.tsx` and fetch the camera viewpoint.
3. Call `setCameraPosition` to fly the camera to the issue location.

---

## 3. Proposed Files to Edit

### 1. `client/src/hooks/useViewer.ts`
* Add `setCameraPosition` action to `ViewerActions` interface.
* Implement `setCameraPosition` mapping the database/BCF coordinates (`x`, `y`, `z`, `tx`, `ty`, `tz`) back to Three.js space by applying the inverse of `localOrigins` offsets.
* Return `setCameraPosition` from the `useViewer` hook.

### 2. `client/src/pages/ViewerPage.tsx`
* Import annotation icons from `lucide-react` (`ArrowUpRight`, `Square`, `Circle`, `Type`, `Edit3`, `Cloud`, `Trash2`, `PenTool`).
* Add the main `markup` (Vẽ nhãn) tool to the vertical toolbar.
* Render a secondary horizontal toolbar (`Markup Sub-toolbar`) when markup mode is active, containing selectors for the 6 shape tools, 5 color presets, Undo, and Clear buttons.
* Implement canvas mouse event handlers (`onMouseDown`, `onMouseMove`, `onMouseUp`) to manage the current shape drawing and input positioning.
* Implement the high-DPI scaling and vector rendering loop.
* Implement `getMergedScreenshot()` to combine the WebGL screenshot with the overlay drawings.
* Intercept `handleCanvasDoubleClick`, `handleCreateIssue`, and `screenshot` tool to call `getMergedScreenshot()`.
* Add a `useEffect` hook to read `issueId` from query params, fetch details, and teleport the camera.

### 3. `client/src/pages/IssuesPage.tsx`
* Edit the issue detail drawer to display the issue's `screenshotUrl` as an image if it is present, allowing users to view the annotated snapshot directly from the issue tracker.
