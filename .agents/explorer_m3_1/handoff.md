# Handoff Report: Milestone 3 - 3D Viewer Markup Tools

## 1. Observation

Direct observations and file inspects:
* **`client/src/pages/ViewerPage.tsx`**:
  * Line 2: Import statements for Lucide icons.
  * Lines 195-207: Exposes `tools` array containing tools (Select, Clipping, Create Issue, Search, Clash, Compare, Reset, Zoom Fit, and Screenshot).
  * Line 251: Container for canvas loading.
  * Lines 177-194: Event handlers `handleCanvasDoubleClick` and `handleCreateIssue` capture a screenshot using `actions.takeScreenshot()`, setting state `issueScreenshot` before launching `ViewerIssueDialog`.
* **`client/src/hooks/useViewer.ts`**:
  * Lines 17-28: `ViewerActions` interface.
  * Lines 566-583: `getCameraPosition()` implements coordinate mapping from Three.js coordinate system back to real-world VN-2000 coordinates based on the first model's local origin.
  * Lines 586-590: `takeScreenshot()` retrieves base64-encoded image string from the WebGL renderer's DOM element canvas.
* **`client/src/components/ViewerIssueDialog.tsx`**:
  * Lines 124-153: Preview rendering of the snapshot.
  * Lines 55-67: Calls `issuesApi.create` to create an issue, supplying `screenshotUrl: screenshot || null` and camera coordinate numbers.
* **`client/src/pages/IssuesPage.tsx`**:
  * Line 401: Teleportation button: `<button className="btn btn-primary btn-sm" onClick={() => navigate(\`/viewer?issueId=\${selectedIssue.id}\`)}>`
  * Lines 380-384: Renders only title and description, lacking display for the `screenshotUrl` of the selected issue.

---

## 2. Logic Chain

1. **Adding drawing canvas overlay**: To overlay drawings onto the WebGL viewport, we must introduce a 2D `<canvas>` overlay aligned over the container. Setting `pointer-events: auto` only when the markup tool is active prevents blocking the standard Three.js interactions (orbit/pan/zoom) when navigating.
2. **High-DPI compatibility**: Drawing directly using physical dimensions causes blurry shapes on Retina/High-DPI displays. Scaling with `window.devicePixelRatio` guarantees sharp lines and text on all client machines.
3. **Merging drawings with the WebGL snapshot**: Since the WebGL viewport and 2D canvas overlay are separate DOM elements, capturing a snapshot requires blending them. Drawing the WebGL base64 image onto a temporary in-memory canvas first, then painting the scaled 2D markup shapes on top yields a single, unified BCF-compliant image.
4. **Restoring viewpoints**: Navigating from Issues page to `viewer?issueId=...` fails to restore the viewport because the viewer does not load the query parameter. Restoring camera look-at targets requires reversing the local origin offset conversions performed during creation.

---

## 3. Caveats

* **Preserve Drawing Buffer**: Sometimes WebGL renderers clear their drawing buffers, returning blank images via `toDataURL()`. The current implementation of `useViewer.ts` appears to successfully query the canvas. If blank screenshot issues occur, the Three.js WebGLRenderer instantiation inside `@thatopen/components` must be configured with `{ preserveDrawingBuffer: true }`.
* **Database Size Limits**: SQLite is used for database persistence (`server/prisma/dev.db`). Storing screenshots as base64 strings inside the database works perfectly, but may grow the database size if many high-resolution issues are captured.

---

## 4. Conclusion

A self-contained solution for Milestone 3 requires:
1. Exposing `setCameraPosition` action in `useViewer.ts` and wiring it to a query parameter reader in `ViewerPage.tsx`.
2. Overlaying a 2D markup canvas over the WebGL container with high-DPI scaling.
3. Introducing annotation toolbar controls and drawing stroke options.
4. Implementing a raster blending method using a temporary canvas to merge both layers before saving or exporting issues.
5. rendering the issue's screenshot preview inside the issue drawer on `IssuesPage.tsx`.

---

## 5. Verification Method

### Testing the Viewport Camera Restoration
1. Open the 3D Viewer page and load a model.
2. Double-click to trigger issue creation. Verify that camera coordinates are populated and the issue is saved.
3. Go to the Issues page, select the created issue, and click **"Xem trong 3D"**.
4. Confirm the browser navigates back to `/viewer?issueId={id}` and the camera smoothly transitions to target the exact viewpoint of the issue.

### Testing the Screenshot Merging
1. Activate **Markup** mode in the 3D Viewer.
2. Draw shapes (Arrows, Cloud, and Text).
3. Click the screenshot tool or trigger Issue creation.
4. Verify the screenshot preview in the modal or the downloaded file contains BOTH the WebGL model view and the custom markup shapes.

---

## 6. Code Diff Suggestions

### D1: `client/src/hooks/useViewer.ts`
Implement camera teleportation matching coordinate offsets of loaded fragments.

```diff
diff --git a/client/src/hooks/useViewer.ts b/client/src/hooks/useViewer.ts
index e54890d..66df37f 100644
--- a/client/src/hooks/useViewer.ts
+++ b/client/src/hooks/useViewer.ts
@@ -24,6 +24,7 @@ export interface ViewerActions {
   zoomToFit: () => void;
   setBackgroundColor: (color: string) => void;
   getCameraPosition: () => { x: number; y: number; z: number; tx: number; ty: number; tz: number } | null;
+  setCameraPosition: (pos: { x: number; y: number; z: number; tx: number; ty: number; tz: number }) => void;
   takeScreenshot: () => string | null;
   dispose: () => void;
 }
@@ -588,6 +589,28 @@ export function useViewer(containerRef: React.RefObject<HTMLDivElement | null>)
     return renderer.domElement.toDataURL('image/png');
   }, []);
 
+  // Set camera position using database/BCF coordinates
+  const setCameraPosition = useCallback((pos: { x: number; y: number; z: number; tx: number; ty: number; tz: number }) => {
+    if (!worldRef.current) return;
+
+    let offset = { x: 0, y: 0, z: 0 };
+    const origins = Object.values(state.localOrigins);
+    if (origins.length > 0) offset = origins[0];
+
+    // Map back from VN-2000 coords to Three.js coords
+    const threeX = pos.x - offset.x;
+    const threeY = pos.z - offset.y;
+    const threeZ = -(pos.y) - offset.z;
+
+    const threeTx = pos.tx - offset.x;
+    const threeTy = pos.tz - offset.y;
+    const threeTz = -(pos.ty) - offset.z;
+
+    worldRef.current.camera.controls.setLookAt(
+      threeX, threeY, threeZ,
+      threeTx, threeTy, threeTz,
+      true
+    );
+  }, [state.localOrigins]);
+
   // Dispose
   const dispose = useCallback(() => {
     if (componentsRef.current) {
@@ -599,7 +622,7 @@ export function useViewer(containerRef: React.RefObject<HTMLDivElement | null>)
 
   const actions: ViewerActions = {
     loadIfc, loadIfcFile, loadFragmentFromUrl, resetView, toggleClipping,
-    zoomToFit, setBackgroundColor, getCameraPosition,
+    zoomToFit, setBackgroundColor, getCameraPosition, setCameraPosition,
     takeScreenshot, dispose,
   };
```

---

### D2: `client/src/pages/ViewerPage.tsx`
Add 2D annotation drawing canvas overlay, drawing toolbar controls, screenshot merging logic, and issue viewpoint teleportation.

```diff
diff --git a/client/src/pages/ViewerPage.tsx b/client/src/pages/ViewerPage.tsx
index d65ef4d..f594833 100644
--- a/client/src/pages/ViewerPage.tsx
+++ b/client/src/pages/ViewerPage.tsx
@@ -1,8 +1,18 @@
-import { useState, useRef, useCallback, useEffect } from 'react'
-import { Box, Scissors, MousePointer, RotateCcw, Maximize, Info, Upload, Camera, AlertTriangle, Zap, Layers, RefreshCw, Database, MapPin, FolderOpen, List, Search, GitCompare } from 'lucide-react'
+import { useState, useRef, useCallback, useEffect } from 'react'
+import {
+  Box, Scissors, MousePointer, RotateCcw, Maximize, Info, Upload, Camera,
+  AlertTriangle, Zap, Layers, RefreshCw, Database, MapPin, FolderOpen, List, Search, GitCompare,
+  // Annotations icons
+  ArrowUpRight, Square, Circle, Type, Edit3, Cloud, Trash2, PenTool
+} from 'lucide-react'
 import { useViewer } from '../hooks/useViewer'
-import { fragmentsApi } from '../services/api'
+import { fragmentsApi, issuesApi } from '../services/api'
 import { useSearchParams } from 'react-router-dom'
 import ViewerIssueDialog from '../components/ViewerIssueDialog'
 import FolderUploadDialog from '../components/FolderUploadDialog'
@@ -13,6 +23,15 @@ import SearchBar from '../components/SearchBar'
 import ModelComparePanel from '../components/ModelComparePanel'
 
+interface Shape {
+  id: string;
+  type: 'freehand' | 'arrow' | 'rectangle' | 'circle' | 'cloud' | 'text';
+  points: { x: number; y: number }[];
+  text?: string;
+  color: string;
+  lineWidth: number;
+}
+
 interface FragmentDoc {
   id: string;
   nameCode: string;
@@ -35,6 +54,16 @@ export default function ViewerPage() {
   const { state, actions, componentsRef, worldRef } = useViewer(containerRef)
   const [activeTool, setActiveTool] = useState('select')
   const [showProps, setShowProps] = useState(false)
   const [showModelPanel, setShowModelPanel] = useState(true)
   const [searchParams] = useSearchParams()
 
+  // Markup drawing states
+  const [isDrawingMode, setIsDrawingMode] = useState(false)
+  const [activeMarkupTool, setActiveMarkupTool] = useState<'freehand' | 'arrow' | 'rectangle' | 'circle' | 'cloud' | 'text'>('freehand')
+  const [shapes, setShapes] = useState<Shape[]>([])
+  const [currentShape, setCurrentShape] = useState<Shape | null>(null)
+  const [strokeColor, setStrokeColor] = useState('#ef4444')
+  const [textInput, setTextInput] = useState<{ x: number; y: number; value: string } | null>(null)
+  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null)
+  const isDrawingRef = useRef(false)
+  const startPos = useRef({ x: 0, y: 0 })
+
   // Issue creation from viewer
   const [showIssueDialog, setShowIssueDialog] = useState(false)
   const [issueScreenshot, setIssueScreenshot] = useState<string | null>(null)
@@ -113,6 +142,228 @@ export default function ViewerPage() {
     }
   }, [searchParams, state.isReady]);
 
+  // Load camera viewpoint from issueId in query params
+  useEffect(() => {
+    const issueId = searchParams.get('issueId');
+    if (!issueId || !state.isReady || state.isLoading) return;
+    
+    (async () => {
+      try {
+        const issue = await issuesApi.get(issueId);
+        if (issue && issue.cameraX != null) {
+          setTimeout(() => {
+            actions.setCameraPosition({
+              x: issue.cameraX,
+              y: issue.cameraY,
+              z: issue.cameraZ,
+              tx: issue.targetX || 0,
+              ty: issue.targetY || 0,
+              tz: issue.targetZ || 0,
+            });
+            setIssueToast(`🎥 Đã di chuyển đến vị trí Issue: "${issue.title}"`);
+            setTimeout(() => setIssueToast(null), 4000);
+          }, 800);
+        }
+      } catch (err) {
+        console.error('Failed to load issue viewpoint:', err);
+      }
+    })();
+  }, [searchParams, state.isReady, state.isLoading, actions]);
+
+  // Draw Cloud outline
+  const drawCloud = (ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) => {
+    const left = Math.min(x1, x2);
+    const right = Math.max(x1, x2);
+    const top = Math.min(y1, y2);
+    const bottom = Math.max(y1, y2);
+    const w = right - left;
+    const h = bottom - top;
+    if (w < 10 || h < 10) return;
+    ctx.beginPath();
+    const step = 15;
+    const half = step / 2;
+    let cx = left;
+    let cy = top;
+    ctx.moveTo(cx, cy);
+    while (cx < right) {
+      const nextX = Math.min(cx + step, right);
+      ctx.quadraticCurveTo((cx + nextX) / 2, cy - half, nextX, cy);
+      cx = nextX;
+    }
+    while (cy < bottom) {
+      const nextY = Math.min(cy + step, bottom);
+      ctx.quadraticCurveTo(right + half, (cy + nextY) / 2, right, nextY);
+      cy = nextY;
+    }
+    while (cx > left) {
+      const nextX = Math.max(cx - step, left);
+      ctx.quadraticCurveTo((cx + nextX) / 2, bottom + half, nextX, bottom);
+      cx = nextX;
+    }
+    while (cy > top) {
+      const nextY = Math.max(cy - step, top);
+      ctx.quadraticCurveTo(left - half, (cy + nextY) / 2, left, nextY);
+      cy = nextY;
+    }
+    ctx.stroke();
+  };
+
+  // Draw Arrow
+  const drawArrow = (ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) => {
+    ctx.beginPath();
+    ctx.moveTo(x1, y1);
+    ctx.lineTo(x2, y2);
+    ctx.stroke();
+    const angle = Math.atan2(y2 - y1, x2 - x1);
+    const len = 15;
+    ctx.beginPath();
+    ctx.moveTo(x2, y2);
+    ctx.lineTo(x2 - len * Math.cos(angle - Math.PI / 6), y2 - len * Math.sin(angle - Math.PI / 6));
+    ctx.lineTo(x2 - len * Math.cos(angle + Math.PI / 6), y2 - len * Math.sin(angle + Math.PI / 6));
+    ctx.closePath();
+    ctx.fill();
+  };
+
+  // Vector-based Redraw loop
+  const redraw = useCallback(() => {
+    const canvas = overlayCanvasRef.current;
+    if (!canvas) return;
+    const ctx = canvas.getContext('2d');
+    if (!ctx) return;
+    const rect = canvas.getBoundingClientRect();
+    const dpr = window.devicePixelRatio || 1;
+    if (canvas.width !== rect.width * dpr || canvas.height !== rect.height * dpr) {
+      canvas.width = rect.width * dpr;
+      canvas.height = rect.height * dpr;
+    }
+    ctx.resetTransform();
+    ctx.scale(dpr, dpr);
+    ctx.clearRect(0, 0, rect.width, rect.height);
+    const list = currentShape ? [...shapes, currentShape] : shapes;
+    for (const s of list) {
+      ctx.strokeStyle = s.color;
+      ctx.fillStyle = s.color;
+      ctx.lineWidth = s.lineWidth;
+      ctx.lineCap = 'round';
+      ctx.lineJoin = 'round';
+      if (s.type === 'freehand') {
+        if (s.points.length < 2) continue;
+        ctx.beginPath();
+        ctx.moveTo(s.points[0].x, s.points[0].y);
+        for (let i = 1; i < s.points.length; i++) ctx.lineTo(s.points[i].x, s.points[i].y);
+        ctx.stroke();
+      } else if (s.type === 'arrow' && s.points.length >= 2) {
+        drawArrow(ctx, s.points[0].x, s.points[0].y, s.points[1].x, s.points[1].y);
+      } else if (s.type === 'rectangle' && s.points.length >= 2) {
+        ctx.strokeRect(s.points[0].x, s.points[0].y, s.points[1].x - s.points[0].x, s.points[1].y - s.points[0].y);
+      } else if (s.type === 'circle' && s.points.length >= 2) {
+        const p1 = s.points[0], p2 = s.points[1];
+        ctx.beginPath();
+        ctx.ellipse((p1.x + p2.x) / 2, (p1.y + p2.y) / 2, Math.abs(p2.x - p1.x) / 2, Math.abs(p2.y - p1.y) / 2, 0, 0, 2 * Math.PI);
+        ctx.stroke();
+      } else if (s.type === 'cloud' && s.points.length >= 2) {
+        drawCloud(ctx, s.points[0].x, s.points[0].y, s.points[1].x, s.points[1].y);
+      } else if (s.type === 'text' && s.points.length >= 1) {
+        ctx.font = '16px Inter, Arial, sans-serif';
+        ctx.fillText(s.text || '', s.points[0].x, s.points[0].y);
       }
+    }
+  }, [shapes, currentShape]);
+
+  useEffect(() => {
+    if (isDrawingMode) redraw();
+  }, [isDrawingMode, shapes, currentShape, redraw]);
+
+  useEffect(() => {
+    const handleResize = () => { if (isDrawingMode) redraw(); };
+    window.addEventListener('resize', handleResize);
+    return () => window.removeEventListener('resize', handleResize);
+  }, [isDrawingMode, redraw]);
+
+  // Mouse Events for Annotations
+  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
+    const canvas = overlayCanvasRef.current;
+    if (!canvas || !activeMarkupTool || textInput) return;
+    const rect = canvas.getBoundingClientRect();
+    const x = e.clientX - rect.left;
+    const y = e.clientY - rect.top;
+    isDrawingRef.current = true;
+    startPos.current = { x, y };
+    if (activeMarkupTool === 'freehand') {
+      setCurrentShape({ id: Date.now().toString(), type: 'freehand', points: [{ x, y }], color: strokeColor, lineWidth: 3 });
+    } else if (activeMarkupTool !== 'text') {
+      setCurrentShape({ id: Date.now().toString(), type: activeMarkupTool, points: [{ x, y }, { x, y }], color: strokeColor, lineWidth: 3 });
+    }
+  };
+
+  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
+    if (!isDrawingRef.current || !currentShape) return;
+    const canvas = overlayCanvasRef.current;
+    if (!canvas) return;
+    const rect = canvas.getBoundingClientRect();
+    const x = e.clientX - rect.left;
+    const y = e.clientY - rect.top;
+    if (currentShape.type === 'freehand') {
+      setCurrentShape(p => p ? { ...p, points: [...p.points, { x, y }] } : null);
+    } else {
+      setCurrentShape(p => p ? { ...p, points: [p.points[0], { x, y }] } : null);
+    }
+  };
+
+  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
+    if (!isDrawingRef.current) return;
+    isDrawingRef.current = false;
+    const canvas = overlayCanvasRef.current;
+    if (!canvas) return;
+    const rect = canvas.getBoundingClientRect();
+    const x = e.clientX - rect.left;
+    const y = e.clientY - rect.top;
+    const isClick = Math.abs(startPos.current.x - x) < 3 && Math.abs(startPos.current.y - y) < 3;
+    if (activeMarkupTool === 'text') {
+      if (isClick) setTextInput({ x, y, value: '' });
+      setCurrentShape(null);
+      return;
+    }
+    if (currentShape) {
+      const finalShape = { ...currentShape, points: currentShape.type === 'freehand' ? currentShape.points : [currentShape.points[0], { x, y }] };
+      setShapes(prev => [...prev, finalShape]);
+      setCurrentShape(null);
+    }
+  };
+
+  const handleTextInputSubmit = () => {
+    if (textInput && textInput.value.trim()) {
+      setShapes(prev => [...prev, { id: Date.now().toString(), type: 'text', points: [{ x: textInput.x, y: textInput.y }], text: textInput.value, color: strokeColor, lineWidth: 3 }]);
+    }
+    setTextInput(null);
+  };
+
+  const handleUndo = () => { setShapes(p => p.slice(0, -1)); };
+  const handleClear = () => { setShapes([]); setTextInput(null); };
+
+  // Composite WebGL screenshot with 2D drawings
+  const getMergedScreenshot = useCallback(async (): Promise<string | null> => {
+    const webglScreenshot = actions.takeScreenshot();
+    if (!webglScreenshot) return null;
+    const overlayCanvas = overlayCanvasRef.current;
+    if (!overlayCanvas || shapes.length === 0) return webglScreenshot;
+    return new Promise((resolve) => {
+      const img = new Image();
+      img.onload = () => {
+        const temp = document.createElement('canvas');
+        temp.width = img.width;
+        temp.height = img.height;
+        const tempCtx = temp.getContext('2d');
+        if (tempCtx) {
+          tempCtx.drawImage(img, 0, 0);
+          tempCtx.drawImage(overlayCanvas, 0, 0, temp.width, temp.height);
+        }
+        resolve(temp.toDataURL('image/png'));
+      };
+      img.onerror = () => resolve(webglScreenshot);
+      img.src = webglScreenshot;
+    });
+  }, [actions, shapes]);
+
   const handleFileUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
     const file = e.target.files?.[0]
     if (!file) return
@@ -151,30 +402,36 @@ export default function ViewerPage() {
   const handleToolClick = useCallback((toolId: string) => {
     setActiveTool(toolId)
     switch (toolId) {
+      case 'markup':
+        setIsDrawingMode(p => !p);
+        setActiveTool(p => p === 'markup' ? 'select' : 'markup');
+        break
       case 'clip-x': actions.toggleClipping('x'); break
       case 'clip-y': actions.toggleClipping('y'); break
       case 'clip-z': actions.toggleClipping('z'); break
       case 'issue': handleCreateIssue(); break
@@ -183,16 +440,16 @@ export default function ViewerPage() {
       case 'compare': setShowCompare(s => !s); setShowSearch(false); setShowClash(false); break
       case 'reset': actions.resetView(); break
       case 'fit': actions.zoomToFit(); break
       case 'screenshot': {
-        const img = actions.takeScreenshot()
-        if (img) {
-          const a = document.createElement('a')
-          a.href = img
-          a.download = `CDE-screenshot-${Date.now()}.png`
-          a.click()
-        }
+        getMergedScreenshot().then(img => {
+          if (img) {
+            const a = document.createElement('a')
+            a.href = img
+            a.download = `CDE-screenshot-${Date.now()}.png`
+            a.click()
+          }
+        })
         break
       }
     }
-  }, [actions])
+  }, [actions, getMergedScreenshot])
 
   // Handle double-click on canvas → create issue
-  const handleCanvasDoubleClick = useCallback(() => {
+  const handleCanvasDoubleClick = useCallback(async () => {
     if (state.loadedModels.length === 0) return
-    const screenshot = actions.takeScreenshot()
+    const screenshot = await getMergedScreenshot()
     const camPos = actions.getCameraPosition()
     setIssueScreenshot(screenshot)
     setIssueCameraPos(camPos)
     setShowIssueDialog(true)
-  }, [actions, state.loadedModels])
+  }, [actions, state.loadedModels, getMergedScreenshot])
 
   // Manual issue creation button
-  const handleCreateIssue = useCallback(() => {
-    const screenshot = actions.takeScreenshot()
+  const handleCreateIssue = useCallback(async () => {
+    const screenshot = await getMergedScreenshot()
     const camPos = actions.getCameraPosition()
     setIssueScreenshot(screenshot)
     setIssueCameraPos(camPos)
     setShowIssueDialog(true)
-  }, [actions])
+  }, [actions, getMergedScreenshot])
 
   const tools = [
     { id: 'select', icon: MousePointer, label: 'Chọn cấu kiện' },
+    { id: 'markup', icon: PenTool, label: 'Vẽ nhãn (Markup)' },
     { id: 'clip-x', icon: Scissors, label: 'Cắt theo X' },
     { id: 'clip-y', icon: Scissors, label: 'Cắt theo Y' },
     { id: 'clip-z', icon: Scissors, label: 'Cắt theo Z' },
@@ -251,4 +513,54 @@ export default function ViewerPage() {
       <div className="viewer-container">
         {/* Actual 3D Canvas - double-click to create issue */}
         <div ref={containerRef} className="viewer-canvas" onDoubleClick={handleCanvasDoubleClick} />
 
+        {/* Drawing Overlay Canvas */}
+        <canvas
+          id="markup-overlay-canvas"
+          ref={overlayCanvasRef}
+          style={{
+            position: 'absolute',
+            inset: 0,
+            width: '100%',
+            height: '100%',
+            zIndex: 8,
+            pointerEvents: isDrawingMode ? 'auto' : 'none',
+            cursor: activeMarkupTool === 'text' ? 'text' : 'crosshair',
+          }}
+          onMouseDown={handleMouseDown}
+          onMouseMove={handleMouseMove}
+          onMouseUp={handleMouseUp}
+        />
+
+        {/* Text Input Editor */}
+        {textInput && (
+          <input
+            autoFocus
+            type="text"
+            value={textInput.value}
+            onChange={e => setTextInput({ ...textInput, value: e.target.value })}
+            onBlur={handleTextInputSubmit}
+            onKeyDown={e => {
+              if (e.key === 'Enter') handleTextInputSubmit();
+              if (e.key === 'Escape') setTextInput(null);
+            }}
+            style={{
+              position: 'absolute',
+              left: textInput.x,
+              top: textInput.y - 10,
+              font: '16px Inter, Arial, sans-serif',
+              color: strokeColor,
+              background: 'var(--bg-secondary)',
+              border: `1px solid ${strokeColor}`,
+              outline: 'none',
+              padding: '2px 6px',
+              borderRadius: '4px',
+              zIndex: 12,
+            }}
+          />
+        )}
+
         {/* Empty state overlay - only shown when no models loaded */}
```

---

### D3: `client/src/pages/IssuesPage.tsx`
Display the saved drawing overlay screenshot preview directly within the Issue Detail drawer.

```diff
diff --git a/client/src/pages/IssuesPage.tsx b/client/src/pages/IssuesPage.tsx
index 455e2d1..8f8702b 100644
--- a/client/src/pages/IssuesPage.tsx
+++ b/client/src/pages/IssuesPage.tsx
@@ -382,6 +382,18 @@ export default function IssuesPage() {
                 {selectedIssue.description}
               </div>
             )}
+            {selectedIssue.screenshotUrl && (
+              <div style={{ marginBottom: 20 }}>
+                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>
+                  Screenshot đính kèm
+                </div>
+                <div style={{ borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid var(--border-primary)', background: '#000' }}>
+                  <img
+                    src={selectedIssue.screenshotUrl}
+                    alt="Annotated Viewport"
+                    style={{ width: '100%', maxHeight: 220, objectFit: 'contain', display: 'block' }}
+                  />
+                </div>
+              </div>
+            )}
             <div style={{ borderTop: '1px solid var(--border-primary)', paddingTop: 16 }}>
               {[
                 { label: 'Người tạo', value: selectedIssue.creator?.name || '—' },
```
