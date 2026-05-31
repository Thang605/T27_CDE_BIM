# Handoff Report: 3D Viewer Markup Tools (Milestone 3)

## 1. Observation

Direct observations from code exploration:
- **WebGL Canvas Container**: `client/src/pages/ViewerPage.tsx` lines 249-251:
  ```tsx
  <div className="viewer-container">
    {/* Actual 3D Canvas - double-click to create issue */}
    <div ref={containerRef} className="viewer-canvas" onDoubleClick={handleCanvasDoubleClick} />
  ```
- **Screenshot Capture**: `client/src/hooks/useViewer.ts` lines 586-590:
  ```typescript
  // Take screenshot
  const takeScreenshot = useCallback(() => {
    if (!worldRef.current) return null;
    const renderer = worldRef.current.renderer.three as THREE.WebGLRenderer;
    return renderer.domElement.toDataURL('image/png');
  }, []);
  ```
- **Database Screenshot Storage**: `server/prisma/schema.prisma` line 269:
  ```prisma
  screenshotUrl String?       @map("screenshot_url")
  ```
- **Issue Submission**: `client/src/components/ViewerIssueDialog.tsx` lines 55-67:
  ```typescript
  await issuesApi.create({
    projectId,
    title: title.trim(),
    description: description.trim() || null,
    priority,
    screenshotUrl: screenshot || null,
    cameraX: cameraPosition?.x ?? null,
    // ...
  })
  ```
- **Issue Detail View**: `client/src/pages/IssuesPage.tsx` lines 380-385 has no screenshot display code.

---

## 2. Logic Chain

1. **Overlay Strategy**: Since the 3D WebGL context is managed by Three.js inside `.viewer-canvas`, placing a standard 2D HTML5 `<canvas>` element absolute-positioned over it inside `.viewer-container` allows client-side drawing overlays.
2. **Interaction Mode Toggle**: When a drawing tool is selected, we disable Three.js camera interaction by setting `worldRef.current.camera.controls.enabled = false` and enabling pointer events on the markup canvas (`pointer-events: auto`). When drawing is inactive, we restore controls and set `pointer-events: none`.
3. **Reactive Vector Render**: Representing drawings as an array of vector shape structures in React state allows us to redraw them on resize, provide live preview during drag, and implement clear commands cleanly.
4. **Screenshot Composing**: By loading the WebGL base64 screenshot into a temporary HTML `Image` object and drawing it onto a temporary `<canvas>` before drawing the overlay drawings on top, we generate a merged screenshot data URL.
5. **Issue Integration**: Since the database schema and issue API endpoints already support saving and loading `screenshotUrl` base64 strings, no server changes are required. Simply displaying this image in the details drawer in `IssuesPage.tsx` completes the integration loop.

---

## 3. Caveats

- **Screen-Space Anchor**: Drawings are screen-space overlays. If the camera is moved, the markups do not rotate or pan with the 3D model. This matches standard review-workflow markup capture but should be noted.
- **WASM Memory Constraints**: The client relies on lossless GLB conversion in the server, so memory usage is already optimized and drawing on a 2D canvas overlay will not impact performance.
- **Asynchronous Composing**: Merging images requires asynchronous `img.onload` loading, so `handleCreateIssue` and double-clicks must await the composite result.

---

## 4. Conclusion

The designed solution successfully implements Milestone 3 with a lightweight 2D canvas overlay, reactive drawing state, client-side screenshot composition, and front-end issue detail updates. No database migrations or backend endpoint changes are necessary.

---

## 5. Verification Method

1. **Inspect Diffs**: Verify the detailed implementation patch logic and code proposals in `analysis.md` located in the agent directory.
2. **Build and Test**:
   - Run compilation check:
     ```powershell
     npm run build
     ```
   - Check if any TypeScript errors are introduced in the viewer or issue page.
3. **Functional Verification**:
   - Navigate to `/viewer` page.
   - Select Arrow, Rect, Circle, Freehand, or Cloud markup tools.
   - Confirm camera controls are disabled while drawing.
   - Draw shapes on the model, double-click or click "Tạo Issue", and verify the preview displays the annotations merged on top of the screenshot.
   - Go to `/issues` page, click on the newly created issue, and verify that the annotated screenshot is displayed in the issue drawer.
