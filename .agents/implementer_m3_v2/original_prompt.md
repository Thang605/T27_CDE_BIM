## 2026-05-27T21:47:23Z

You are implementer_m3_v2. Your working directory is c:\Dropbox\CDE-OpenBIM\.agents\implementer_m3_v2.
Your task is to implement fixes for the two issues identified during Milestone 3 verification:
1. Drawings drift/misalign on window resize:
   - Edit `client/src/components/CanvasMarkupOverlay.tsx`.
   - Normalize drawing points: When recording drawing coordinates (in mouse event handlers `handleMouseDown`, `handleMouseMove`, `handleCanvasClick` via `getMousePos`), save the points as normalized fractions of the canvas dimensions (`x / rect.width` and `y / rect.height`) so that they are stored as numbers between 0 and 1.
   - When drawing the items in the `redraw` function (for freehand, arrow, rectangle, circle, cloud, and text), multiply the stored normalized points by the current canvas layout dimensions (`rect.width` and `rect.height` computed via `canvas.getBoundingClientRect()`) to convert them back to absolute pixels.
   - For example:
     - For freehand lines, each point `p` should be plotted at `(p.x * rect.width, p.y * rect.height)`.
     - For arrow/rectangle/circle/cloud, `start` and `end` should be plotted at `(start.x * rect.width, start.y * rect.height)` and `(end.x * rect.width, end.y * rect.height)`.
     - For text, the input box display position (`inputPos` / input element positioning) and text drawing position should use absolute pixel equivalents calculated by multiplying normalized coords by the current client width/height.
     - Make sure that when the input box is displayed, it positions itself correctly relative to absolute dimensions, and its inputs commit text with normalized coordinate values.
2. WebGL screenshot is blank/transparent:
   - Edit `client/src/hooks/useViewer.ts`.
   - In `takeScreenshot` (around line 609), before calling `renderer.domElement.toDataURL('image/png')`, trigger a manual WebGL render of the scene by executing:
     `renderer.render(worldRef.current.scene.three, worldRef.current.camera.three);`
     This ensures the backbuffer contains the active viewport drawings right when the data URL is requested.

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A Forensic Auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

Verification & Verification Commands:
- Verify that the client builds cleanly by running:
  `cd client`
  `npx tsc --noEmit`
- Write your implementation findings, build results, and list of files modified to `handoff.md` in your working directory.
