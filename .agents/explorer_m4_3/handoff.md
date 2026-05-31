# Handoff Report — Milestone 4 (First-Person Walk Mode & 3D ViewCube)

**Role**: explorer_m4_3 (Investigation & Design)
**Status**: Read-only Investigation Complete
**Working Directory**: `c:\Dropbox\CDE-OpenBIM\.agents\explorer_m4_3`

---

## 1. Observations

### 1.1 Camera Setup in `client/src/hooks/useViewer.ts`
At line 77, `SimpleCamera` is instantiated:
```typescript
77:         world.camera = new OBC.SimpleCamera(components);
```
At line 69, `worlds.create` is typed with `OBC.SimpleCamera`:
```typescript
69:         const world = worlds.create<
70:           OBC.SimpleScene,
71:           OBC.SimpleCamera,
72:           OBC.SimpleRenderer
73:         >();
```

### 1.2 Library Camera Types in `node_modules\@thatopen\components\dist\index.d.ts`
Line 4650 declares:
```typescript
export declare class OrthoPerspectiveCamera extends SimpleCamera {
```
Line 4683 declares:
```typescript
    /**
     * Sets a new {@link NavigationMode} and disables the previous one.
     *
     * @param mode - The {@link NavigationMode} to set.
     */
    set(mode: string): void;
```
Line 4744 declares:
```typescript
export declare class ProjectionManager {
    readonly onChanged: Event_2<THREE.PerspectiveCamera | THREE.OrthographicCamera>;
    current: CameraProjection;
    camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
    set(projection: CameraProjection): Promise<void>;
    toggle(): Promise<void>;
}
```

### 1.3 Action Mapping in `node_modules\camera-controls\dist\index.d.ts`
Line 699 declares:
```typescript
    truck(x: number, y: number, enableTransition?: boolean): Promise<void>;
```
Line 706 declares:
```typescript
    forward(distance: number, enableTransition?: boolean): Promise<void>;
```

### 1.4 Double Click Handler in `client/src/pages/ViewerPage.tsx`
Line 341 declares canvas ref:
```typescript
341:         <div ref={containerRef} className="viewer-canvas" onDoubleClick={handleCanvasDoubleClick} />
```
Line 238 defines the handler:
```typescript
238:   const handleCanvasDoubleClick = useCallback(async () => {
239:     if (state.loadedModels.length === 0) return
240:     const screenshot = await getMergedScreenshot()
241:     const camPos = actions.getCameraPosition()
...
```

---

## 2. Logic Chain

1. **Camera Class Hook**: Since `OBC.OrthoPerspectiveCamera` extends `OBC.SimpleCamera`, replacing it in `useViewer.ts` provides complete compatibility with existing scene/rendering methods. It unlocks the `.set("FirstPerson")` and `.set("Orbit")` methods, along with the projection controls (`projection.toggle()` / `projection.set("Orthographic" | "Perspective")`).
2. **First Person Navigation**: Because yomotsu's `camera-controls` maps FPS look-around to orbital rotation when distance is locked to `1` (which OBC's `FirstPersonMode` configures automatically), mouse look is fully supported via click-and-drag.
3. **WASD Walk Movement**: Since the library does not configure keyboard event listeners, we must register key listeners (W, A, S, D) on `window` and use the camera's `onBeforeUpdate` event to call `.forward(distance, false)` and `.truck(distance, 0, false)` on every animation frame. To avoid moving while typing in text inputs (e.g., search, issue description), we filter inputs by inspecting `document.activeElement`.
4. **CSS 3D ViewCube**: Rather than maintaining a heavy secondary canvas, rendering a CSS 3D Cube using standard HTML faces with `transform-style: preserve-3d` is efficient, simple to click, and easily styled. Synchronizing rotation with the main scene camera involves extracting the upper 3x3 rotation portion of `camera.matrixWorldInverse` and mapping it to a CSS `matrix3d` transform. Since CSS uses a Y-down and Three.js uses a Y-up system, we flip the signs of elements containing the Y axis (`elements[1]`, `elements[4]`, `elements[6]`, `elements[9]`).
5. **Face Alignment Transitions**: Clicking a ViewCube face executes a transition toward the face vector relative to the camera's current target using `camera.controls.setLookAt(...)`. Specifying a tiny offset (e.g. `0.001` on the collinear axis) when looking straight down/up (Top/Bottom) prevents camera gimbal lock or singularity exceptions.

---

## 3. Caveats

- **Walk Speed Scaling**: Walk speed is currently hardcoded to a default of `15 m/s` (appropriate for large infrastructure models). If the model loaded is small, walking speed may feel fast. A potential extension is adjusting the speed dynamically or checking if the `Shift` key is held down to sprint.
- **Pointer Lock**: To ensure the user can still use the pointer to interact with UI buttons (Properties, Models, Search panels) without double-unlocking the screen, walk mode uses drag-to-look rather than Pointer Lock.

---

## 4. Conclusion & Proposed Implementation Strategy

The design is fully prepared for coding. Below is the proposed changes that the implementer agent should carry out:

### 4.1 Changes to `client/src/hooks/useViewer.ts`

```typescript
// Replace imports or types as needed
import { useEffect, useRef, useState, useCallback } from 'react';
import * as OBC from '@thatopen/components';
import * as THREE from 'three';

export interface ViewerState {
  isReady: boolean;
  isLoading: boolean;
  loadedModels: string[];
  selectedElement: any | null;
  error: string | null;
  loadProgress: string;
  localOrigins: Record<string, {x: number, y: number, z: number}>;
  navigationMode: 'Orbit' | 'FirstPerson'; // New state
  projectionMode: 'Perspective' | 'Orthographic'; // New state
}

export interface ViewerActions {
  loadIfc: (url: string, name: string) => Promise<void>;
  loadIfcFile: (file: File) => Promise<void>;
  loadFragmentFromUrl: (url: string, name: string) => Promise<void>;
  resetView: () => void;
  toggleClipping: (axis: 'x' | 'y' | 'z') => void;
  zoomToFit: () => void;
  setBackgroundColor: (color: string) => void;
  getCameraPosition: () => { x: number; y: number; z: number; tx: number; ty: number; tz: number } | null;
  setCameraPosition: (pos: { x: number; y: number; z: number; tx: number; ty: number; tz: number }) => void;
  takeScreenshot: () => string | null;
  dispose: () => void;
  setNavigationMode: (mode: 'Orbit' | 'FirstPerson') => void; // New action
  toggleProjection: () => Promise<void>; // New action
  alignCamera: (face: 'top' | 'bottom' | 'left' | 'right' | 'front' | 'back') => void; // New action
}
```

Implement the hook updates:
```typescript
// In useViewer hook:
  const [state, setState] = useState<ViewerState>({
    isReady: false,
    isLoading: false,
    loadedModels: [],
    selectedElement: null,
    error: null,
    loadProgress: '',
    localOrigins: {},
    navigationMode: 'Orbit',
    projectionMode: 'Perspective',
  });

  // Setup refs for WASD movement
  const pressedKeys = useRef<Record<string, boolean>>({ w: false, a: false, s: false, d: false });
  const clockRef = useRef(new THREE.Clock());

  // In init() useEffect, replace OBC.SimpleCamera with OBC.OrthoPerspectiveCamera:
  const init = async () => {
    ...
    const worlds = components.get(OBC.Worlds);
    const world = worlds.create<
      OBC.SimpleScene,
      OBC.OrthoPerspectiveCamera, // Change camera generic type
      OBC.SimpleRenderer
    >();

    world.scene = new OBC.SimpleScene(components);
    world.renderer = new OBC.SimpleRenderer(components, containerRef.current!);
    world.camera = new OBC.OrthoPerspectiveCamera(components); // Instantiate OrthoPerspectiveCamera
    
    // Subscribe to projection changes
    world.camera.projection.onChanged.add((activeCamera) => {
      const type = activeCamera instanceof THREE.OrthographicCamera ? 'Orthographic' : 'Perspective';
      setState(prev => ({ ...prev, projectionMode: type }));
    });
    ...
  }

  // Keyboard Event Handlers for WASD Walk Mode
  useEffect(() => {
    if (!state.isReady || !worldRef.current) return;
    const camera = worldRef.current.camera;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (camera.mode.id !== 'FirstPerson') return;
      // Skip movement if focused on input/textarea/contenteditable
      const activeEl = document.activeElement;
      if (activeEl && (
        activeEl.tagName === 'INPUT' || 
        activeEl.tagName === 'TEXTAREA' || 
        activeEl.getAttribute('contenteditable') === 'true'
      )) {
        return;
      }
      const key = e.key.toLowerCase();
      if (['w', 'a', 's', 'd'].includes(key)) {
        pressedKeys.current[key] = true;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (camera.mode.id !== 'FirstPerson') return;
      const key = e.key.toLowerCase();
      if (['w', 'a', 's', 'd'].includes(key)) {
        pressedKeys.current[key] = false;
      }
    };

    const handleBlur = () => {
      pressedKeys.current = { w: false, a: false, s: false, d: false };
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);

    const onBeforeUpdateHandler = () => {
      if (camera.mode.id !== 'FirstPerson') return;

      const delta = clockRef.current.getDelta();
      const speed = 15; // 15 meters per second
      const distance = speed * delta;
      
      const controls = camera.controls;
      if (pressedKeys.current.w) controls.forward(distance, false);
      if (pressedKeys.current.s) controls.forward(-distance, false);
      if (pressedKeys.current.a) controls.truck(-distance, 0, false);
      if (pressedKeys.current.d) controls.truck(distance, 0, false);
    };

    camera.onBeforeUpdate.add(onBeforeUpdateHandler);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      if (camera && camera.onBeforeUpdate) {
        camera.onBeforeUpdate.remove(onBeforeUpdateHandler);
      }
    };
  }, [state.isReady]);

  // Implement actions:
  const setNavigationMode = useCallback((mode: 'Orbit' | 'FirstPerson') => {
    if (!worldRef.current) return;
    worldRef.current.camera.set(mode);
    setState(prev => ({ ...prev, navigationMode: mode }));
    if (mode === 'FirstPerson') {
      clockRef.current.getDelta(); // Reset clock delta
    }
  }, []);

  const toggleProjection = useCallback(async () => {
    if (!worldRef.current) return;
    await worldRef.current.camera.projection.toggle();
  }, []);

  const alignCamera = useCallback(async (face: 'top' | 'bottom' | 'left' | 'right' | 'front' | 'back') => {
    if (!worldRef.current) return;
    const camera = worldRef.current.camera;
    const controls = camera.controls;

    // Exit FirstPerson walk mode when aligning views
    if (camera.mode.id === 'FirstPerson') {
      camera.set('Orbit');
      setState(prev => ({ ...prev, navigationMode: 'Orbit' }));
    }

    const target = controls.getTarget(new THREE.Vector3());
    const distance = controls.distance;

    switch (face) {
      case 'top':
        await controls.setLookAt(target.x, target.y + distance, target.z + 0.001, target.x, target.y, target.z, true);
        break;
      case 'bottom':
        await controls.setLookAt(target.x, target.y - distance, target.z - 0.001, target.x, target.y, target.z, true);
        break;
      case 'front':
        await controls.setLookAt(target.x, target.y, target.z + distance, target.x, target.y, target.z, true);
        break;
      case 'back':
        await controls.setLookAt(target.x, target.y, target.z - distance, target.x, target.y, target.z, true);
        break;
      case 'left':
        await controls.setLookAt(target.x - distance, target.y, target.z, target.x, target.y, target.z, true);
        break;
      case 'right':
        await controls.setLookAt(target.x + distance, target.y, target.z, target.x, target.y, target.z, true);
        break;
    }
  }, []);
```

### 4.2 New Component: `client/src/components/ViewCube.tsx`

```typescript
import { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface ViewCubeProps {
  world: any;
  onAlign: (face: 'top' | 'bottom' | 'left' | 'right' | 'front' | 'back') => void;
}

export default function ViewCube({ world, onAlign }: ViewCubeProps) {
  const cubeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!world || !world.camera) return;

    const camera = world.camera;
    const cube = cubeRef.current;
    if (!cube) return;

    const updateCubeRotation = () => {
      const threeCamera = camera.three;
      if (!threeCamera) return;

      // Extract rotation part of the inverse camera view matrix
      threeCamera.updateMatrixWorld();
      threeCamera.matrixWorldInverse.copy(threeCamera.matrixWorld).invert();

      const elements = threeCamera.matrixWorldInverse.elements;

      // Map Three.js Y-up to CSS Y-down by flipping signs for Y-related terms
      const transform = `matrix3d(
        ${elements[0]}, ${-elements[1]}, ${elements[2]}, 0,
        ${-elements[4]}, ${elements[5]}, ${-elements[6]}, 0,
        ${elements[8]}, ${-elements[9]}, ${elements[10]}, 0,
        0, 0, 0, 1
      )`;
      cube.style.transform = transform;
    };

    camera.onBeforeUpdate.add(updateCubeRotation);
    updateCubeRotation(); // Initial sync

    return () => {
      if (camera && camera.onBeforeUpdate) {
        camera.onBeforeUpdate.remove(updateCubeRotation);
      }
    };
  }, [world]);

  const faces = [
    { id: 'front', label: 'Trước', className: 'face-front' },
    { id: 'back', label: 'Sau', className: 'face-back' },
    { id: 'left', label: 'Trái', className: 'face-left' },
    { id: 'right', label: 'Phải', className: 'face-right' },
    { id: 'top', label: 'Trên', className: 'face-top' },
    { id: 'bottom', label: 'Dưới', className: 'face-bottom' },
  ] as const;

  return (
    <div className="viewcube-container">
      <div ref={cubeRef} className="viewcube">
        {faces.map(f => (
          <div
            key={f.id}
            className={`viewcube-face ${f.className}`}
            onClick={(e) => {
              e.stopPropagation();
              onAlign(f.id);
            }}
          >
            {f.label}
          </div>
        ))}
      </div>
    </div>
  );
}
```

### 4.3 Changes to `client/src/pages/ViewerPage.tsx`

```typescript
// Import Compass and ViewCube
import { Compass, ... } from 'lucide-react';
import ViewCube from '../components/ViewCube';

// In ViewerPage component body:
  const handleCanvasDoubleClick = useCallback(async () => {
    if (state.loadedModels.length === 0) return;
    if (state.navigationMode === 'FirstPerson') return; // Skip double-click issue dialog in walk mode
    const screenshot = await getMergedScreenshot();
    const camPos = actions.getCameraPosition();
    setIssueScreenshot(screenshot);
    setIssueCameraPos(camPos);
    setShowIssueDialog(true);
  }, [actions, state.loadedModels, state.navigationMode, getMergedScreenshot]);

// Topbar actions markup additions:
        <div className="topbar-actions">
          {/* Navigation Mode Button */}
          <button 
            className={`btn btn-sm ${state.navigationMode === 'FirstPerson' ? 'btn-primary animate-pulse' : 'btn-secondary'}`}
            onClick={() => {
              const nextMode = state.navigationMode === 'FirstPerson' ? 'Orbit' : 'FirstPerson';
              actions.setNavigationMode(nextMode);
            }}
            title="Chế độ đi bộ (First-Person Walk Mode)"
          >
            <Compass size={14} /> {state.navigationMode === 'FirstPerson' ? 'Walk Mode' : 'Orbit Mode'}
          </button>

          {/* Projection Toggle Button */}
          <button 
            className="btn btn-secondary btn-sm"
            onClick={actions.toggleProjection}
            title="Đổi phép chiếu Perspective/Orthographic"
          >
            {state.projectionMode === 'Orthographic' ? '2D (Ortho)' : '3D (Persp)'}
          </button>
          
          {/* Keep existing buttons... */}
        </div>

// Render ViewCube inside .viewer-container:
      <div className="viewer-container">
        {/* Actual 3D Canvas */}
        <div ref={containerRef} className="viewer-canvas" onDoubleClick={handleCanvasDoubleClick} />

        <CanvasMarkupOverlay
          ref={markupRef}
          tool={activeTool}
        />

        {/* 3D ViewCube Overlay */}
        {state.isReady && state.loadedModels.length > 0 && (
          <ViewCube world={worldRef.current} onAlign={actions.alignCamera} />
        )}
        ...
```

### 4.4 Changes to `client/src/index.css`

Append to the end of `client/src/index.css`:
```css
/* ==========================================
   Milestone 4: Walk Mode & ViewCube Style
   ========================================== */

.viewcube-container {
  position: absolute;
  bottom: 20px;
  right: 20px;
  width: 100px;
  height: 100px;
  perspective: 400px;
  z-index: 10;
  pointer-events: none;
}

.viewcube {
  position: relative;
  width: 60px;
  height: 60px;
  margin: 20px;
  transform-style: preserve-3d;
  pointer-events: auto;
  cursor: pointer;
  transition: transform 0.1s ease-out;
}

.viewcube-face {
  position: absolute;
  width: 60px;
  height: 60px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  color: var(--text-secondary);
  background: var(--bg-card);
  border: 1px solid var(--border-primary);
  user-select: none;
  box-sizing: border-box;
  box-shadow: inset 0 0 4px rgba(0, 0, 0, 0.2);
  transition: background 0.2s, color 0.2s, border-color 0.2s;
}

.viewcube-face:hover {
  background: var(--color-primary);
  color: white;
  border-color: var(--color-primary);
}

.face-front  { transform: translateZ(30px); }
.face-back   { transform: rotateY(180deg) translateZ(30px); }
.face-left   { transform: rotateY(-90deg) translateZ(30px); }
.face-right  { transform: rotateY(90deg) translateZ(30px); }
.face-top    { transform: rotateX(90deg) translateZ(30px); }
.face-bottom { transform: rotateX(-90deg) translateZ(30px); }

@keyframes pulse-slow {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.6; }
}

.animate-pulse {
  animation: pulse-slow 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
}
```

---

## 5. Verification Method

To verify the implementation once applied:

1. **Compilation**: Run the client build task:
   ```bash
   cd client
   npm run build
   ```
   Ensure no TypeScript compilation or bundle compilation errors occur.
2. **First-Person Walk Mode check**:
   - Open the viewer and load a model (e.g. "Load mẫu").
   - Click "Orbit Mode" to switch it to "Walk Mode". Verify the button turns blue and pulses.
   - Press WASD. Confirm the camera slides smoothly in the correct direction.
   - Hold left-click and drag the mouse. Confirm that you look around from a fixed camera point (simulating first person mouse look).
   - Click in a dialogue box (like "Tìm cấu kiện" search bar or "Tạo Issue" title input) and type. Confirm the camera does not move.
3. **ViewCube check**:
   - Orbit the scene. Confirm the 3D ViewCube in the bottom-right rotates in perfect synchronization with the model.
   - Click the "Trên" (Top) face. Confirm the camera smoothly transitions to a top-down view looking at the model target.
   - Click "Trước" (Front). Confirm the camera transitions to look at the front of the model.
   - Click "Trái" (Left). Confirm the camera transitions to look at the left side of the model.
   - Confirm that the camera transitions correctly without gimbal lock or singularity crash.
   - Verify projection toggles (Persp to Ortho) work.
