# Analysis: Milestone 3 - 3D Viewer Markup Tools

## Executive Summary
This report analyzes the implementation design for Milestone 3 (3D Viewer Markup Tools) of the CDE-OpenBIM platform. The objective is to layer a drawing markup canvas overlay on top of the WebGL canvas, add an annotation toolbar for various shapes (Arrow, Rectangle, Circle, Text, Freehand, Cloud), support drawing controls like clearing and undo, and merge drawings with the 3D WebGL render buffer when generating screenshots or creating issues.

## Code Analysis & Integration Points

### 1. 3D Viewer Setup (`client/src/pages/ViewerPage.tsx` & `client/src/hooks/useViewer.ts`)
- **Current State**: The viewer renders the 3D model within a `div` element via `containerRef`. The 3D scene is driven by Three.js and `@thatopen/components` through the `useViewer` hook.
- **Screenshotting**: The hook exposes `actions.takeScreenshot()` which retrieves the image data from the WebGL renderer (`renderer.domElement.toDataURL('image/png')`).
- **Toolbar**: The toolbar is a vertical group of buttons on the left of the viewer, bound to `activeTool` state. By default, clicking the canvas in non-select mode does not block camera movements, whereas double-clicking triggers screenshot capture and issue creation.

### 2. Issue Integration (`client/src/components/ViewerIssueDialog.tsx`)
- **Current State**: Accepts a `screenshot` prop (Base64 PNG data URL) and displays it in a preview frame. The form collects title, description, and priority, then sends it to `issuesApi.create()`.
- **Integration Plan**: When creating an issue, we must first capture the WebGL canvas buffer and layer the 2D canvas markup buffer on top of it. This merged Base64 image is then passed into `ViewerIssueDialog` as the `screenshot` prop.

---

## Proposed Component: `client/src/components/CanvasMarkupOverlay.tsx`

We propose creating a new React component `CanvasMarkupOverlay.tsx`. This avoids bloating the viewer page and keeps the drawing logic modular and testable.

### Specifications:
- **Resizing**: Uses a `ResizeObserver` to monitor the size of its parent container. Automatically updates internal canvas buffer width/height to prevent stretching and redraws annotations.
- **Drawings interception**: When the drawing tool is active (`activeTool !== 'select'`), sets `pointer-events: auto` to prevent interactions from propagating to the WebGL canvas (blocking zoom/pan/rotate). If `activeTool === 'select'`, sets `pointer-events: none` to restore normal 3D controls.
- **Shapes supported**:
  - `freehand`: Multi-point path.
  - `rectangle`: Standard box drawing.
  - `circle`: Ellipse matching the drag boundary.
  - `arrow`: Direct line with calculated arrowhead.
  - `cloud`: Bounded rectangle with puffy circular arcs.
  - `text`: Dynamically spawns an HTML `<input>` on click, drawing text to canvas upon blur or Enter.

### Implementation Blueprint for `CanvasMarkupOverlay.tsx`:

```typescript
import React, { useState, useRef, useEffect, useImperativeHandle, forwardRef } from 'react'

interface Point {
  x: number
  y: number
}

interface MarkupShape {
  type: 'freehand' | 'rectangle' | 'circle' | 'arrow' | 'cloud' | 'text'
  points: Point[]
  text?: string
}

interface Props {
  activeTool: string
  color?: string
  lineWidth?: number
}

export interface CanvasMarkupOverlayRef {
  clear: () => void
  undo: () => void
  getCanvas: () => HTMLCanvasElement | null
}

const CanvasMarkupOverlay = forwardRef<CanvasMarkupOverlayRef, Props>(({ activeTool, color = '#ef4444', lineWidth = 3 }, ref) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [shapes, setShapes] = useState<MarkupShape[]>([])
  const [isDrawing, setIsDrawing] = useState(false)
  const [activeShape, setActiveShape] = useState<MarkupShape | null>(null)
  const [textInput, setTextInput] = useState<{ x: number; y: number } | null>(null)
  const [inputValue, setInputValue] = useState('')
  const inputRef = useRef<HTMLInputElement | null>(null)

  const isDrawingTool = ['freehand', 'arrow', 'rectangle', 'circle', 'cloud', 'text'].includes(activeTool)

  useImperativeHandle(ref, () => ({
    clear: () => {
      setShapes([])
      setActiveShape(null)
      const ctx = canvasRef.current?.getContext('2d')
      if (ctx && canvasRef.current) {
        ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height)
      }
    },
    undo: () => {
      setShapes(prev => prev.slice(0, -1))
    },
    getCanvas: () => canvasRef.current,
  }))

  // Redraw when shapes list changes
  useEffect(() => {
    drawAll()
  }, [shapes, activeShape])

  // Handle auto-resizing to container bounds
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const parent = canvas.parentElement
    if (!parent) return

    const handleResize = () => {
      const rect = parent.getBoundingClientRect()
      canvas.width = rect.width
      canvas.height = rect.height
      drawAll()
    }

    const observer = new ResizeObserver(handleResize)
    observer.observe(parent)
    handleResize()

    return () => observer.disconnect()
  }, [shapes])

  // Focus input when spawned
  useEffect(() => {
    if (textInput) {
      inputRef.current?.focus()
    }
  }, [textInput])

  const drawAll = () => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    ctx.clearRect(0, 0, canvas.width, canvas.height)

    shapes.forEach(shape => drawShape(ctx, shape))
    if (activeShape) {
      drawShape(ctx, activeShape)
    }
  }

  const drawShape = (ctx: CanvasRenderingContext2D, shape: MarkupShape) => {
    ctx.strokeStyle = color
    ctx.fillStyle = color
    ctx.lineWidth = lineWidth
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    const { type, points, text } = shape
    if (points.length === 0) return

    switch (type) {
      case 'freehand':
        ctx.beginPath()
        ctx.moveTo(points[0].x, points[0].y)
        for (let i = 1; i < points.length; i++) {
          ctx.lineTo(points[i].x, points[i].y)
        }
        ctx.stroke()
        break

      case 'rectangle':
        if (points.length < 2) return
        ctx.beginPath()
        ctx.rect(points[0].x, points[0].y, points[1].x - points[0].x, points[1].y - points[0].y)
        ctx.stroke()
        break

      case 'circle': {
        if (points.length < 2) return
        const [p1, p2] = points
        const rx = Math.abs(p2.x - p1.x) / 2
        const ry = Math.abs(p2.y - p1.y) / 2
        const cx = (p1.x + p2.x) / 2
        const cy = (p1.y + p2.y) / 2
        ctx.beginPath()
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
        ctx.stroke()
        break
      }

      case 'arrow': {
        if (points.length < 2) return
        const [p1, p2] = points
        ctx.beginPath()
        ctx.moveTo(p1.x, p1.y)
        ctx.lineTo(p2.x, p2.y)
        ctx.stroke()

        const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x)
        const headLen = 16
        ctx.beginPath()
        ctx.moveTo(p2.x, p2.y)
        ctx.lineTo(p2.x - headLen * Math.cos(angle - Math.PI / 6), p2.y - headLen * Math.sin(angle - Math.PI / 6))
        ctx.lineTo(p2.x - headLen * Math.cos(angle + Math.PI / 6), p2.y - headLen * Math.sin(angle + Math.PI / 6))
        ctx.closePath()
        ctx.fill()
        break
      }

      case 'cloud': {
        if (points.length < 2) return
        const [p1, p2] = points
        drawCloudRect(ctx, p1.x, p1.y, p2.x, p2.y)
        break
      }

      case 'text':
        if (!text) return
        const p = points[0]
        ctx.font = 'bold 16px sans-serif'
        ctx.textBaseline = 'top'
        
        // Draw backing rect
        const metrics = ctx.measureText(text)
        ctx.fillStyle = 'rgba(10, 14, 26, 0.8)'
        ctx.fillRect(p.x - 6, p.y - 6, metrics.width + 12, 28)
        
        ctx.fillStyle = color
        ctx.fillText(text, p.x, p.y)
        break
    }
  }

  const drawCloudRect = (ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) => {
    const left = Math.min(x1, x2)
    const right = Math.max(x1, x2)
    const top = Math.min(y1, y2)
    const bottom = Math.max(y1, y2)
    const arcRadius = 10

    ctx.beginPath()
    let curX = left
    while (curX < right) {
      const nextX = Math.min(curX + arcRadius * 2, right)
      ctx.arc((curX + nextX) / 2, top, (nextX - curX) / 2, Math.PI, 0, false)
      curX = nextX
    }
    let curY = top
    while (curY < bottom) {
      const nextY = Math.min(curY + arcRadius * 2, bottom)
      ctx.arc(right, (curY + nextY) / 2, (nextY - curY) / 2, -Math.PI / 2, Math.PI / 2, false)
      curY = nextY
    }
    curX = right
    while (curX > left) {
      const nextX = Math.max(curX - arcRadius * 2, left)
      ctx.arc((curX + nextX) / 2, bottom, (curX - nextX) / 2, 0, Math.PI, false)
      curX = nextX
    }
    curY = bottom
    while (curY > top) {
      const nextY = Math.max(curY - arcRadius * 2, top)
      ctx.arc(left, (curY + nextY) / 2, (curY - nextY) / 2, Math.PI / 2, -Math.PI / 2, false)
      curY = nextY
    }
    ctx.stroke()
  }

  const getCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const rect = canvasRef.current!.getBoundingClientRect()
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    }
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingTool) return
    const pt = getCanvasCoords(e)

    if (activeTool === 'text') {
      setTextInput(pt)
      setInputValue('')
      return
    }

    setIsDrawing(true)
    const newShape: MarkupShape = {
      type: activeTool as any,
      points: [pt, pt],
    }
    setActiveShape(newShape)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !activeShape) return
    const pt = getCanvasCoords(e)

    if (activeShape.type === 'freehand') {
      setActiveShape(prev => prev ? { ...prev, points: [...prev.points, pt] } : null)
    } else {
      setActiveShape(prev => prev ? { ...prev, points: [prev.points[0], pt] } : null)
    }
  }

  const handlePointerUp = () => {
    if (!isDrawing || !activeShape) return
    setIsDrawing(false)
    setShapes(prev => [...prev, activeShape])
    setActiveShape(null)
  }

  const handleTextSubmit = () => {
    if (textInput && inputValue.trim()) {
      const textShape: MarkupShape = {
        type: 'text',
        points: [textInput],
        text: inputValue.trim(),
      }
      setShapes(prev => [...prev, textShape])
    }
    setTextInput(null)
  }

  return (
    <div style={{
      position: 'absolute', inset: 0,
      pointerEvents: isDrawingTool ? 'auto' : 'none',
      zIndex: 10,
    }}>
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        style={{ display: 'block', width: '100%', height: '100%', cursor: isDrawingTool ? 'crosshair' : 'default' }}
      />
      {textInput && (
        <input
          ref={inputRef}
          type="text"
          value={inputValue}
          onChange={e => setInputValue(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') handleTextSubmit() }}
          onBlur={handleTextSubmit}
          style={{
            position: 'absolute',
            left: textInput.x,
            top: textInput.y,
            background: 'var(--bg-tertiary)',
            color: 'var(--text-primary)',
            border: '2px solid var(--color-primary)',
            borderRadius: '4px',
            padding: '4px 8px',
            fontSize: '14px',
            zIndex: 100,
            outline: 'none',
          }}
        />
      )}
    </div>
  )
})

CanvasMarkupOverlay.displayName = 'CanvasMarkupOverlay'
export default CanvasMarkupOverlay
```

---

## Modifications in `client/src/pages/ViewerPage.tsx`

We need to add UI controls for the new markup tools and capture drawing overlays when saving screenshots/issues.

### 1. Extend state & import new Lucide icons:
```typescript
import {
  // Existing imports ...
  Type, Square, Circle, Cloud, ArrowUpRight, Edit3, Trash2, Undo
} from 'lucide-react'
import CanvasMarkupOverlay, { CanvasMarkupOverlayRef } from '../components/CanvasMarkupOverlay'
```

### 2. Ref declaration and tool listing setup:
```typescript
  const markupOverlayRef = useRef<CanvasMarkupOverlayRef>(null)
```

Extend `tools` list:
```typescript
  const tools = [
    { id: 'select', icon: MousePointer, label: 'Chọn cấu kiện' },
    // New markup tools
    { id: 'freehand', icon: Edit3, label: 'Vẽ tự do' },
    { id: 'arrow', icon: ArrowUpRight, label: 'Vẽ mũi tên' },
    { id: 'rectangle', icon: Square, label: 'Vẽ hình chữ nhật' },
    { id: 'circle', icon: Circle, label: 'Vẽ hình tròn' },
    { id: 'cloud', icon: Cloud, label: 'Vẽ đám mây' },
    { id: 'text', icon: Type, label: 'Viết chữ' },
    { id: 'clear-drawings', icon: Trash2, label: 'Xóa nét vẽ' },
    // Standard tools...
    { id: 'clip-x', icon: Scissors, label: 'Cắt theo X' },
    // ...
  ]
```

### 3. Handle tool click events:
```typescript
  const handleToolClick = useCallback((toolId: string) => {
    if (toolId === 'clear-drawings') {
      markupOverlayRef.current?.clear()
      setActiveTool('select')
      return
    }
    setActiveTool(toolId)
    // Handle standard tool switch logic...
  }, [actions])
```

### 4. Merging screenshot logic:
```typescript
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
```
We then switch standard screenshotting actions (Double-click/Create Issue button/Screenshot download) to call `await getAnnotatedScreenshot()`.
