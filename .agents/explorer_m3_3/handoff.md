# Handoff Report: Milestone 3 - 3D Viewer Markup Tools

This report outlines the proposed implementation plan for the 3D Viewer Markup Tools (Milestone 3).

---

## 1. Observation
- **File Paths and Lines Observed**:
  - `client/src/pages/ViewerPage.tsx`:
    - Handles tool switching with state (line 35: `const [activeTool, setActiveTool] = useState('select')`).
    - Tool items are defined on line 195-207, which does not contain annotation/markup tools.
    - Double-clicking the canvas (line 251) or clicking the manual issue button (line 187) captures the current view:
      ```typescript
      const screenshot = actions.takeScreenshot()
      const camPos = actions.getCameraPosition()
      ```
    - The screenshot is passed to `<ViewerIssueDialog screenshot={issueScreenshot} ... />` (lines 552-561).
  - `client/src/hooks/useViewer.ts`:
    - Exposes `takeScreenshot` (line 586-590):
      ```typescript
      const takeScreenshot = useCallback(() => {
        if (!worldRef.current) return null;
        const renderer = worldRef.current.renderer.three as THREE.WebGLRenderer;
        return renderer.domElement.toDataURL('image/png');
      }, []);
      ```
  - `client/src/components/ViewerIssueDialog.tsx`:
    - Renders the screenshot preview (line 137):
      ```typescript
      <img
        src={screenshot}
        alt="3D Viewer Screenshot"
        style={{ width: '100%', height: 180, objectFit: 'cover', display: 'block' }}
      />
      ```
    - Submits the base64 URL directly in the payload under `screenshotUrl` (line 60).

---

## 2. Logic Chain
- **Overlay Concept**: To support annotation overlay, we should position a 2D transparent HTML5 canvas directly on top of the WebGL canvas.
- **Interception of Pointer Events**: When drawing tools (Arrow, Rectangle, Circle, Text, Freehand, Cloud) are active, `pointer-events: auto` must be set on the 2D canvas, blocking clicks/drags from propagating to the WebGL canvas below (which would cause the 3D camera to rotate/pan while drawing). When `select` or other viewer tools are active, setting `pointer-events: none` restores normal camera manipulation.
- **Screenshot Merging**: When taking a screenshot or double-clicking to create an issue:
  1. Capture WebGL canvas using the existing `actions.takeScreenshot()`.
  2. Draw the captured Base64 image onto a temporary canvas.
  3. Draw the markup overlay canvas on top.
  4. Generate a merged Base64 data URL and pass it to `ViewerIssueDialog`.
- **Text Insertion**: Spawning a temporary overlay HTML `<input>` on top of the drawing canvas when clicking in `text` mode provides a highly responsive typing experience before rendering text onto the 2D canvas context.
- **Auto-Resizing**: Integrating a `ResizeObserver` on the parent container ensures the canvas dimensions are in sync with the viewport size even when side panels toggle, avoiding aspect-ratio stretching.

---

## 3. Caveats
- **preserveDrawingBuffer**: It is assumed that the WebGL renderer was created in a way that allows reading the image buffer at arbitrary times (or that `@thatopen/components` manages this). If `actions.takeScreenshot()` yields a blank image, the renderer initialization in `useViewer.ts` must be adjusted to pass `preserveDrawingBuffer: true` when instantiating `THREE.WebGLRenderer`.
- **Device Scaling (DPI)**: If the screenshot is captured on high-DPI screens, the WebGL canvas dimensions may scale up. Canvas drawing coordinates must map relatively to ensure drawing aligns correctly. Resizing to client dimensions is standard and works perfectly.

---

## 4. Conclusion
The implementation requires:
1. Creating a new React component `client/src/components/CanvasMarkupOverlay.tsx` to handle 2D drawings and mouse-drag events.
2. Modifying `client/src/pages/ViewerPage.tsx` to:
   - Include drawing tools in the toolbar.
   - Embed the overlay.
   - Re-route the screenshot action through an async merge function before opening the issue dialog or exporting screenshots.

---

## 5. Verification Method

### 1. Build Verification
Ensure the additions/modifications do not cause syntax or type errors:
```powershell
npm run build --workspace=client
```

### 2. Manual Visual Tests
- Select a drawing tool (e.g. Rectangle). Attempt to draw on the canvas. The model should NOT rotate, and a red rectangle preview should follow the cursor.
- Click 'Xóa nét vẽ' (Trash icon). All annotations on the screen should clear.
- Draw a shape on the screen, then double-click the model. The issue creation dialog should open, and its preview image must contain both the 3D model view and your drawn annotations.

---

## 6. Proposed Code Diffs

### New Component: `client/src/components/CanvasMarkupOverlay.tsx`
Refer to `analysis.md` for the complete content of this file. It manages shape drawing state (freehand paths, bounding box math for circle, rectangle, arrow, cloud, and dynamic HTML `<input>` text inputs) and exposes clear/undo/canvas references to the parent.

### Proposed Changes for `client/src/pages/ViewerPage.tsx`

```markdown
<<<< BEFORE (Line 1-6)
import { useState, useRef, useCallback, useEffect } from 'react'
import { Box, Scissors, MousePointer, RotateCcw, Maximize, Info, Upload, Camera, AlertTriangle, Zap, Layers, RefreshCw, Database, MapPin, FolderOpen, List, Search, GitCompare } from 'lucide-react'
import { useViewer } from '../hooks/useViewer'
import { fragmentsApi } from '../services/api'
import { useSearchParams } from 'react-router-dom'
import ViewerIssueDialog from '../components/ViewerIssueDialog'
==== AFTER
import { useState, useRef, useCallback, useEffect } from 'react'
import { Box, Scissors, MousePointer, RotateCcw, Maximize, Info, Upload, Camera, AlertTriangle, Zap, Layers, RefreshCw, Database, MapPin, FolderOpen, List, Search, GitCompare, Edit3, ArrowUpRight, Square, Circle, Cloud, Type, Trash2, Undo } from 'lucide-react'
import { useViewer } from '../hooks/useViewer'
import { fragmentsApi } from '../services/api'
import { useSearchParams } from 'react-router-dom'
import ViewerIssueDialog from '../components/ViewerIssueDialog'
import CanvasMarkupOverlay, { CanvasMarkupOverlayRef } from '../components/CanvasMarkupOverlay'
>>>>
```

```markdown
<<<< BEFORE (Line 32-45)
export default function ViewerPage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const { state, actions, componentsRef, worldRef } = useViewer(containerRef)
  const [activeTool, setActiveTool] = useState('select')
  const [showProps, setShowProps] = useState(false)
  const [showModelPanel, setShowModelPanel] = useState(true)
  const [searchParams] = useSearchParams()

  // Issue creation from viewer
  const [showIssueDialog, setShowIssueDialog] = useState(false)
  const [issueScreenshot, setIssueScreenshot] = useState<string | null>(null)
  const [issueCameraPos, setIssueCameraPos] = useState<any>(null)
  const [issueToast, setIssueToast] = useState<string | null>(null)
==== AFTER
export default function ViewerPage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const markupOverlayRef = useRef<CanvasMarkupOverlayRef>(null)
  const { state, actions, componentsRef, worldRef } = useViewer(containerRef)
  const [activeTool, setActiveTool] = useState('select')
  const [showProps, setShowProps] = useState(false)
  const [showModelPanel, setShowModelPanel] = useState(true)
  const [searchParams] = useSearchParams()

  // Issue creation from viewer
  const [showIssueDialog, setShowIssueDialog] = useState(false)
  const [issueScreenshot, setIssueScreenshot] = useState<string | null>(null)
  const [issueCameraPos, setIssueCameraPos] = useState<any>(null)
  const [issueToast, setIssueToast] = useState<string | null>(null)
>>>>
```

```markdown
<<<< BEFORE (Line 151-174)
  const handleToolClick = useCallback((toolId: string) => {
    setActiveTool(toolId)
    switch (toolId) {
      case 'clip-x': actions.toggleClipping('x'); break
      case 'clip-y': actions.toggleClipping('y'); break
      case 'clip-z': actions.toggleClipping('z'); break
      case 'issue': handleCreateIssue(); break
      case 'search': setShowSearch(s => !s); setShowClash(false); setShowCompare(false); break
      case 'clash': setShowClash(s => !s); setShowSearch(false); setShowCompare(false); break
      case 'compare': setShowCompare(s => !s); setShowSearch(false); setShowClash(false); break
      case 'reset': actions.resetView(); break
      case 'fit': actions.zoomToFit(); break
      case 'screenshot': {
        const img = actions.takeScreenshot()
        if (img) {
          const a = document.createElement('a')
          a.href = img
          a.download = `CDE-screenshot-${Date.now()}.png`
          a.click()
        }
        break
      }
    }
  }, [actions])
==== AFTER
  // Merge WebGL canvas and 2D markup canvas overlays into a single screenshot
  const getAnnotatedScreenshot = useCallback(async () => {
    const baseImg = actions.takeScreenshot()
    if (!baseImg) return null

    const overlayCanvas = markupOverlayRef.current?.getCanvas()
    if (!overlayCanvas) return baseImg

    return new Promise<string>((resolve) => {
      const img = new Image()
      img.src = baseImg
      img.onload = () => {
        const canvas = document.createElement('canvas')
        canvas.width = img.width
        canvas.height = img.height
        const ctx = canvas.getContext('2d')
        if (ctx) {
          ctx.drawImage(img, 0, 0)
          ctx.drawImage(overlayCanvas, 0, 0, img.width, img.height)
        }
        resolve(canvas.toDataURL('image/png'))
      }
      img.onerror = () => resolve(baseImg)
    })
  }, [actions])

  const handleToolClick = useCallback((toolId: string) => {
    if (toolId === 'clear-drawings') {
      markupOverlayRef.current?.clear()
      setActiveTool('select')
      return
    }
    if (toolId === 'undo-drawings') {
      markupOverlayRef.current?.undo()
      setActiveTool('select')
      return
    }
    setActiveTool(toolId)
    switch (toolId) {
      case 'clip-x': actions.toggleClipping('x'); break
      case 'clip-y': actions.toggleClipping('y'); break
      case 'clip-z': actions.toggleClipping('z'); break
      case 'issue': handleCreateIssue(); break
      case 'search': setShowSearch(s => !s); setShowClash(false); setShowCompare(false); break
      case 'clash': setShowClash(s => !s); setShowSearch(false); setShowCompare(false); break
      case 'compare': setShowCompare(s => !s); setShowSearch(false); setShowClash(false); break
      case 'reset': actions.resetView(); break
      case 'fit': actions.zoomToFit(); break
      case 'screenshot': {
        getAnnotatedScreenshot().then(img => {
          if (img) {
            const a = document.createElement('a')
            a.href = img
            a.download = `CDE-screenshot-${Date.now()}.png`
            a.click()
          }
        })
        break
      }
    }
  }, [actions, getAnnotatedScreenshot])
>>>>
```

```markdown
<<<< BEFORE (Line 175-194)
  // Handle double-click on canvas → create issue
  const handleCanvasDoubleClick = useCallback(() => {
    if (state.loadedModels.length === 0) return
    const screenshot = actions.takeScreenshot()
    const camPos = actions.getCameraPosition()
    setIssueScreenshot(screenshot)
    setIssueCameraPos(camPos)
    setShowIssueDialog(true)
  }, [actions, state.loadedModels])

  // Manual issue creation button
  const handleCreateIssue = useCallback(() => {
    const screenshot = actions.takeScreenshot()
    const camPos = actions.getCameraPosition()
    setIssueScreenshot(screenshot)
    setIssueCameraPos(camPos)
    setShowIssueDialog(true)
  }, [actions])
==== AFTER
  // Handle double-click on canvas → create issue
  const handleCanvasDoubleClick = useCallback(async () => {
    if (state.loadedModels.length === 0) return
    const screenshot = await getAnnotatedScreenshot()
    const camPos = actions.getCameraPosition()
    setIssueScreenshot(screenshot)
    setIssueCameraPos(camPos)
    setShowIssueDialog(true)
  }, [actions, state.loadedModels, getAnnotatedScreenshot])

  // Manual issue creation button
  const handleCreateIssue = useCallback(async () => {
    const screenshot = await getAnnotatedScreenshot()
    const camPos = actions.getCameraPosition()
    setIssueScreenshot(screenshot)
    setIssueCameraPos(camPos)
    setShowIssueDialog(true)
  }, [actions, getAnnotatedScreenshot])
>>>>
```

```markdown
<<<< BEFORE (Line 195-207)
  const tools = [
    { id: 'select', icon: MousePointer, label: 'Chọn cấu kiện' },
    { id: 'clip-x', icon: Scissors, label: 'Cắt theo X' },
    { id: 'clip-y', icon: Scissors, label: 'Cắt theo Y' },
    { id: 'clip-z', icon: Scissors, label: 'Cắt theo Z' },
    { id: 'issue', icon: MapPin, label: 'Tạo Issue tại đây' },
    { id: 'search', icon: Search, label: 'Tìm cấu kiện' },
    { id: 'clash', icon: Zap, label: 'Clash Detection' },
    { id: 'compare', icon: GitCompare, label: 'So sánh Model' },
    { id: 'reset', icon: RotateCcw, label: 'Reset view' },
    { id: 'fit', icon: Maximize, label: 'Zoom vừa khung' },
    { id: 'screenshot', icon: Camera, label: 'Chụp màn hình' },
  ]
==== AFTER
  const tools = [
    { id: 'select', icon: MousePointer, label: 'Chọn cấu kiện' },
    // Annotations group
    { id: 'freehand', icon: Edit3, label: 'Vẽ tự do (Freehand)' },
    { id: 'arrow', icon: ArrowUpRight, label: 'Vẽ mũi tên' },
    { id: 'rectangle', icon: Square, label: 'Vẽ hình chữ nhật' },
    { id: 'circle', icon: Circle, label: 'Vẽ hình tròn' },
    { id: 'cloud', icon: Cloud, label: 'Vẽ đám mây' },
    { id: 'text', icon: Type, label: 'Viết chữ' },
    { id: 'clear-drawings', icon: Trash2, label: 'Xóa nét vẽ' },
    { id: 'undo-drawings', icon: Undo, label: 'Hoàn tác nét vẽ' },
    // Standard actions
    { id: 'clip-x', icon: Scissors, label: 'Cắt theo X' },
    { id: 'clip-y', icon: Scissors, label: 'Cắt theo Y' },
    { id: 'clip-z', icon: Scissors, label: 'Cắt theo Z' },
    { id: 'issue', icon: MapPin, label: 'Tạo Issue tại đây' },
    { id: 'search', icon: Search, label: 'Tìm cấu kiện' },
    { id: 'clash', icon: Zap, label: 'Clash Detection' },
    { id: 'compare', icon: GitCompare, label: 'So sánh Model' },
    { id: 'reset', icon: RotateCcw, label: 'Reset view' },
    { id: 'fit', icon: Maximize, label: 'Zoom vừa khung' },
    { id: 'screenshot', icon: Camera, label: 'Chụp màn hình' },
  ]
>>>>
```

```markdown
<<<< BEFORE (Line 249-251)
      <div className="viewer-container">
        {/* Actual 3D Canvas - double-click to create issue */}
        <div ref={containerRef} className="viewer-canvas" onDoubleClick={handleCanvasDoubleClick} />
==== AFTER
      <div className="viewer-container">
        {/* Actual 3D Canvas - double-click to create issue */}
        <div ref={containerRef} className="viewer-canvas" onDoubleClick={handleCanvasDoubleClick} />

        {/* 2D Canvas Drawing Markup Overlay */}
        <CanvasMarkupOverlay
          ref={markupOverlayRef}
          activeTool={activeTool}
          color="#ef4444"
          lineWidth={3}
        />
>>>>
```
