## 2026-05-28T04:41:34Z

You are implementer_m3. Your working directory is c:\Dropbox\CDE-OpenBIM\.agents\implementer_m3.
Your task is to implement Milestone 3 (3D Viewer Markup Tools) for CDE-OpenBIM.

Please implement the following changes:
1. Create `client/src/components/CanvasMarkupOverlay.tsx`.
   - Implement the canvas overlay with support for the drawing tools: `freehand` (custom paths), `arrow` (directional arrows), `rectangle` (outline boxes), `circle` (ellipses fitting the bounds), `cloud` (revision cloud bumps using quadratic curves), and `text` (HTML input that commits text onto canvas on Enter/blur).
   - Support high-DPI (Retina) scaling using `window.devicePixelRatio` and automatic sizing via a `ResizeObserver`.
   - Provide ref methods: `clear()`, `undo()`, and `getCanvas()`.
   - Use CSS positioning `pointer-events: auto` when a drawing tool is selected, and `pointer-events: none` when normal 3D controls are active.
2. Update `client/src/hooks/useViewer.ts`:
   - Extend `ViewerActions` with `setCameraPosition(pos: { x: number; y: number; z: number; tx: number; ty: number; tz: number }) => void`.
   - Implement `setCameraPosition` using the inverse coordinate mapping formula to transform database coordinates back to Three.js coordinates:
     - `threeX = pos.x - offset.x`
     - `threeY = pos.z - offset.y`
     - `threeZ = -pos.y - offset.z`
     - (And similarly for target coords `tx`, `ty`, `tz`).
3. Update `client/src/pages/ViewerPage.tsx`:
   - Import necessary icons: `Type`, `Square`, `Circle`, `Cloud`, `ArrowUpRight`, `Edit3`, `Trash2`, `PenTool`, `Undo` (or `RotateCcw` / custom if needed).
   - Add drawing tools to the vertical toolbar: `freehand`, `arrow`, `rectangle`, `circle`, `cloud`, `text`, and a `clear-drawings` tool.
   - Embed `CanvasMarkupOverlay` absolutely positioned over the WebGL canvas.
   - Implement `getMergedScreenshot()` which takes `actions.takeScreenshot()`, loads it to an image, draws it to a temporary canvas, overlays the drawing canvas, and outputs the combined Base64 PNG.
   - Update double-click canvas, manual issue creation button, and screenshot download actions to call `getMergedScreenshot()`.
   - Add a `useEffect` hook to read `issueId` query param and call `actions.setCameraPosition()` to restore viewpoint.
4. Update `client/src/pages/IssuesPage.tsx` to render the issue's `screenshotUrl` image inside the issue detail drawer if it is present.

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A Forensic Auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

Verification & Verification Commands:
- Verify that the client builds cleanly by running the build command in the client directory.
- Verify that drawings are successfully composited when saving issues or taking screenshots.
- Write your implementation findings, build results, and list of files modified to `handoff.md` in your working directory.
