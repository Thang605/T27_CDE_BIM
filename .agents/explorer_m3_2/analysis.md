# Milestone 3 Analysis: 3D Viewer Markup Tools

## Overview

This analysis documents the design and proposed changes to implement **Milestone 3: 3D Viewer Markup Tools** in CDE-OpenBIM. The scope involves adding an annotation drawing toolbar (Arrow, Rectangle, Circle, Text, Freehand, Cloud), a drawing canvas overlay layered over the WebGL canvas, and merging annotations with the 3D screenshot to save annotated screenshots when creating issues.

---

## 1. Current State Assessment

### 3D Viewer Page (`client/src/pages/ViewerPage.tsx`)
- The page renders the 3D viewer via the custom hook `useViewer(containerRef)`.
- It renders a toolbar (`.viewer-toolbar`) absolute-positioned on the top-left containing tools for component selection, clipping planes, resetting camera views, and capturing clean screenshots.
- Screenshots are captured using `actions.takeScreenshot()`, which calls `.toDataURL('image/png')` on the WebGL canvas.
- Double-clicking the WebGL canvas or clicking the "Tạo Issue tại đây" button triggers `handleCreateIssue()`, taking a screenshot and camera position, and showing the `<ViewerIssueDialog>` modal.

### Issue Dialog & Integration (`client/src/components/ViewerIssueDialog.tsx` & `client/src/pages/IssuesPage.tsx`)
- `ViewerIssueDialog.tsx` captures the screenshot via props and submits a POST request to `/api/issues` with `screenshotUrl` containing the image Base64 data URL.
- `IssuesPage.tsx` shows the list of issues, but the issue details drawer (`selectedIssue` detail) does not currently show the issue screenshot (`screenshotUrl`), even though the column is loaded in the schema.

---

## 2. Drawing Canvas Overlay Architecture

To keep the 3D viewer fast and decoupled from drawing elements, we layer a transparent 2D HTML5 `<canvas>` directly over the WebGL canvas within `.viewer-container`.

```
+--------------------------------------------------------+
| .viewer-container (position: relative)                 |
|  +--------------------------------------------------+  |
|  | WebGL Canvas (.viewer-canvas)                    |  |
|  +--------------------------------------------------+  |
|  | Drawing Canvas (.viewer-markup-canvas)           |  |
|  | (position: absolute, z-index: 8)                 |  |
|  +--------------------------------------------------+  |
+--------------------------------------------------------+
```

### Pointer Events Management
- When drawing tools are inactive, CSS `pointer-events: none` is set on the drawing canvas, allowing all mouse clicks and drags to pass directly to the WebGL context (pan, tilt, zoom).
- When a drawing tool is active, CSS `pointer-events: auto` is set on the drawing canvas, and Three.js camera controls (`worldRef.current.camera.controls.enabled`) are set to `false`. This traps all interaction events on the drawing canvas so mouse/touch drags draw markups instead of moving the camera.

---

## 3. Vector-based Markup Shapes

Instead of drawing directly to raw pixels, we represent markup annotations as a React state array of vector objects. This ensures that resizing the screen, rendering previews during mouse drag, and clearing shapes are all fully reactive and scale-independent.

### Data Structures
```typescript
interface Point {
  x: number;
  y: number;
}

interface MarkupShape {
  type: 'markup-arrow' | 'markup-rectangle' | 'markup-circle' | 'markup-text' | 'markup-freehand' | 'markup-cloud';
  points: Point[];
  text?: string; // Only for markup-text
  color: string; // e.g., '#ef4444'
  lineWidth: number; // e.g., 3
}
```

### Shape Rendering Algorithms
- **Arrow**: Draws a line connecting $P_1$ and $P_2$, then calculates the angle $\theta = \operatorname{atan2}(dy, dx)$ and draws two arrowhead line segments rotated at $\pm 30^\circ$ ($\pi/6$) relative to $\theta$.
- **Rectangle**: Draws a standard stroke rectangle between $P_1$ and $P_2$.
- **Circle**: Draws an arc centered at $P_1$ with radius calculated as the Euclidean distance to $P_2$.
- **Text**: Prompts the user using a standard `window.prompt()` for simplicity and draws the text at the clicked coordinate.
- **Freehand**: Connects a sequence of points recorded during dragging.
- **Cloud (Revision Cloud)**: Walks the perimeter of the rectangle defined by $P_1$ and $P_2$, drawing consecutive arc segments using `ctx.quadraticCurveTo`.

---

## 4. Screenshot Merging Algorithm

To create a single composite screenshot:
1. Trigger `actions.takeScreenshot()` to get the clean WebGL base64 DataURL.
2. Load the WebGL image asynchronously into a temporary HTML `Image` object.
3. Draw the WebGL image onto a temporary canvas of matching size.
4. Draw the overlay markup canvas (scaled to fit) on top of the temporary canvas.
5. Export the composite using `.toDataURL('image/png')` and submit it with the issue payload.

---

## 5. Proposed File Modifications

### A. `client/src/pages/ViewerPage.tsx`
- Add markup shapes and interaction state handlers.
- Embed the drawing overlay `<canvas>` next to the WebGL div container.
- Update `handleToolClick`, `handleCreateIssue`, `handleCanvasDoubleClick` and screenshot functionality to compose and export merged images.

### B. `client/src/index.css`
- Add style definitions for `.viewer-markup-canvas`.

### C. `client/src/pages/IssuesPage.tsx`
- Display the issue screenshot in the details drawer if it exists.
