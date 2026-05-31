# Handoff Report - Milestone 4 Design (First-Person Walk Mode & 3D ViewCube)

This report outline observations, logic chain, caveats, conclusion, and verification method to implement First-Person Walk Mode & 3D ViewCube in the CDE-OpenBIM application.

---

## 1. Observation
1. **Camera Controls Setup**:
   In `client/src/hooks/useViewer.ts` (lines 68-78), the simple camera is initialized as:
   ```typescript
   const world = worlds.create<
     OBC.SimpleScene,
     OBC.SimpleCamera,
     OBC.SimpleRenderer
   >();
   ...
   world.camera = new OBC.SimpleCamera(components);
   ```
2. **FirstPerson & Projection Modes**:
   In `node_modules/@thatopen/components/dist/index.d.ts` (lines 4650-4687), the `OrthoPerspectiveCamera` extends `SimpleCamera` and manages projections and navigation modes:
   ```typescript
   export declare class OrthoPerspectiveCamera extends SimpleCamera {
       readonly projection: ProjectionManager;
       readonly threeOrtho: THREE.OrthographicCamera;
       readonly threePersp: THREE.PerspectiveCamera;
       set(mode: string): void;
       ...
   }
   ```
   `ProjectionManager` is declared with (line 4770):
   ```typescript
   set(projection: CameraProjection): Promise<void>;
   toggle(): Promise<void>;
   ```
   `FirstPersonMode` is declared with navigation mode ID `"FirstPerson"` (lines 3321-3331) and configures the camera constraints (`controls.minDistance = controls.maxDistance = controls.distance = 1`) to enable rotating around the camera center (mouse look).
3. **Camera Controls library**:
   In `node_modules/camera-controls/dist/index.d.ts` (lines 699-706), the `CameraControls` class supports horizontal panning (trucking) and axial translation (forward movement):
   ```typescript
   truck(x: number, y: number, enableTransition?: boolean): Promise<void>;
   forward(distance: number, enableTransition?: boolean): Promise<void>;
   ```
4. **Current UI & Toolbar**:
   In `client/src/pages/ViewerPage.tsx` (lines 277-297), the tools list is hardcoded in a local `tools` array. The application page uses `useViewer` hook to fetch `state`, `actions`, `componentsRef`, and `worldRef` (line 35). The custom canvas double-click creates BCF issues using the active camera position.

---

## 2. Logic Chain
- **Walk Mode Hooking**:
  - Replacing `OBC.SimpleCamera` with `OBC.OrthoPerspectiveCamera` will allow transitioning navigation modes between `"Orbit"` and `"FirstPerson"`, and projection modes between `"Perspective"` and `"Orthographic"`.
  - Since `@thatopen/components`'s `FirstPersonMode` only sets up mouse look constraints on `camera-controls` and does not handle keyboard events, the client application must register custom keydown/keyup events.
  - Subscribing to the camera's `onBeforeUpdate` event (which fires every frame inside the three.js animation loop) provides a reliable, frame-rate independent update cycle to move the camera based on active keys.
  - In `onBeforeUpdate`, calling `controls.forward(dist)` for W/S (or Up/Down arrows) and `controls.truck(dist, 0)` for A/D (or Left/Right arrows) translates the camera exactly along its current view direction. Holding `Shift` increases speed (Sprint mode) for easier navigation.
  - Clamping the frame delta time (e.g., `Math.min(delta, 0.1)`) prevents camera teleportation bugs when transitioning tabs or initial loading.
- **ViewCube Synchronization & Behavior**:
  - Direct manipulation of a CSS 3D Cube's style transforms (`rotateX`, `rotateY`, `rotateZ`) in the camera's `onAfterUpdate` listener achieves highly performant synchronization without triggering React re-renders or consuming WebGL canvas contexts.
  - Applying inverse camera Euler rotations rotates the ViewCube face to face the user identically to the main scene's orientation.
  - Face click handlers can transition the camera projection to `"Orthographic"` via `camera.projection.set("Orthographic")`, fetch current look-at targets and distances, and call `controls.setLookAt(P.x, P.y, P.z, T.x, T.y, T.z, true)` to animate the transition smoothly.

---

## 3. Caveats
- **Pointer Lock**: This design relies on standard click-and-drag rotation for mouse-look, which matches existing BIM orbit behavior. Pointer Lock (capturing cursor) was avoided to prevent UX friction with UI buttons/panels.
- **First Person Orthographic**: Switching projection to orthographic during Walk Mode is blocked by OBC's `FirstPersonMode` (which resets navigation to `"Orbit"` if projection is not `"Perspective"`). Walk mode is designed only for perspective view.

---

## 4. Conclusion
Milestone 4 is fully viable using built-in `@thatopen/components` capabilities (`OrthoPerspectiveCamera`, `FirstPersonMode`, `ProjectionManager`) coupled with a custom keyboard listener and a CSS-based 3D ViewCube HUD. No external libraries are needed.

---

## 5. Proposed Code Diffs & Strategies

### File 1: `client/src/hooks/useViewer.ts`
Apply the following edits to swap the camera class, manage key listeners, and define walk mode state actions.

```typescript
// Proposed edit in useViewer.ts imports:
// Replace SimpleCamera with OrthoPerspectiveCamera where necessary

// In state type definition (ViewerState):
export interface ViewerState {
  ...
  localOrigins: Record<string, {x: number, y: number, z: number}>;
  isWalkMode: boolean; // Add this
}

// In actions definition (ViewerActions):
export interface ViewerActions {
  ...
  takeScreenshot: () => string | null;
  setWalkMode: (active: boolean) => void; // Add this
  dispose: () => void;
}

// In useViewer hook implementation:
// 1. Change world creation:
const world = worlds.create<
  OBC.SimpleScene,
  OBC.OrthoPerspectiveCamera,
  OBC.SimpleRenderer
>();

// 2. Change camera instantiation:
world.camera = new OBC.OrthoPerspectiveCamera(components);

// 3. Configure both perspective and orthographic camera near/far properties:
world.camera.threePersp.near = 0.5;
world.camera.threePersp.far = 200000;
world.camera.threePersp.updateProjectionMatrix();

world.camera.threeOrtho.near = 0.5;
world.camera.threeOrtho.far = 200000;
world.camera.threeOrtho.updateProjectionMatrix();

// 4. Keyboard walk state and listeners:
const isWalkModeRef = useRef(false);
const keysPressed = useRef<Set<string>>(new Set());

// 5. Register keys in window listeners inside the init effect:
const handleKeyDown = (e: KeyboardEvent) => {
  if (!isWalkModeRef.current) return;
  keysPressed.current.add(e.code);
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
};
const handleKeyUp = (e: KeyboardEvent) => {
  keysPressed.current.delete(e.code);
};

window.addEventListener('keydown', handleKeyDown);
window.addEventListener('keyup', handleKeyUp);

// 6. Hook movement frame updates in onBeforeUpdate inside init:
let lastTime = performance.now();
const walkSpeed = 15; // 15 meters per second default

const beforeUpdateListener = () => {
  const now = performance.now();
  let delta = (now - lastTime) / 1000;
  lastTime = now;
  if (delta > 0.1) delta = 0.1; // clamp delta

  if (!isWalkModeRef.current) return;
  const controls = world.camera.controls;
  if (!controls) return;

  const sprint = keysPressed.current.has('ShiftLeft') || keysPressed.current.has('ShiftRight') || keysPressed.current.has('Shift');
  const speed = sprint ? walkSpeed * 2.5 : walkSpeed;
  const distance = speed * delta;

  if (keysPressed.current.has('KeyW') || keysPressed.current.has('ArrowUp')) {
    controls.forward(distance, false);
  }
  if (keysPressed.current.has('KeyS') || keysPressed.current.has('ArrowDown')) {
    controls.forward(-distance, false);
  }
  if (keysPressed.current.has('KeyA') || keysPressed.current.has('ArrowLeft')) {
    controls.truck(-distance, 0, false);
  }
  if (keysPressed.current.has('KeyD') || keysPressed.current.has('ArrowRight')) {
    controls.truck(distance, 0, false);
  }
};

world.camera.onBeforeUpdate.add(beforeUpdateListener);

// Clean up key listeners and event callbacks on unmount:
return () => {
  window.removeEventListener('keydown', handleKeyDown);
  window.removeEventListener('keyup', handleKeyUp);
  if (worldRef.current?.camera && beforeUpdateListener) {
    worldRef.current.camera.onBeforeUpdate.remove(beforeUpdateListener);
  }
  if (componentsRef.current) {
    componentsRef.current.dispose();
    componentsRef.current = null;
  }
};

// 7. Define walk mode action:
const setWalkMode = useCallback((active: boolean) => {
  if (!worldRef.current) return;
  isWalkModeRef.current = active;
  setState(prev => ({ ...prev, isWalkMode: active }));
  keysPressed.current.clear();
  
  if (active) {
    worldRef.current.camera.set('FirstPerson');
  } else {
    worldRef.current.camera.set('Orbit');
  }
}, []);
```

### File 2: `client/src/pages/ViewerPage.tsx`
Add Walk Mode and Projection toggle tools, and mount the `ViewCube` component.

```typescript
// Proposed edits:
// 1. Imports:
import { ..., Compass, Gamepad2 } from 'lucide-react'
import ViewCube from '../components/ViewCube'

// 2. Add tools:
const tools = [
  { id: 'select', icon: MousePointer, label: 'Chọn cấu kiện' },
  { id: 'walk', icon: Gamepad2, label: 'Chế độ đi bộ (Walk Mode)' },
  { id: 'projection', icon: Compass, label: 'Đổi góc nhìn (Perspective/Ortho)' },
  ...
]

// 3. Update handleToolClick:
const handleToolClick = useCallback((toolId: string) => {
  if (toolId === 'walk') {
    actions.setWalkMode(true);
    setActiveTool('walk');
    return;
  } else if (activeTool === 'walk') {
    actions.setWalkMode(false);
  }

  if (!['clear-drawings', 'undo-drawing', 'reset', 'fit', 'screenshot', 'projection'].includes(toolId)) {
    setActiveTool(toolId)
  }
  
  switch (toolId) {
    ...
    case 'projection': {
      if (worldRef.current) {
        worldRef.current.camera.projection.toggle();
      }
      break;
    }
    ...
  }
}, [actions, activeTool, handleCreateIssue, getMergedScreenshot, worldRef])

// 4. Render ViewCube:
<div className="viewer-container">
  <div ref={containerRef} className="viewer-canvas" onDoubleClick={handleCanvasDoubleClick} />
  ...
  {state.isReady && worldRef.current && (
    <ViewCube camera={worldRef.current.camera} />
  )}
</div>
```

### File 3: `client/src/components/ViewCube.tsx`
Create this new component to render the 3D ViewCube and synchronize rotation.

```typescript
import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface ViewCubeProps {
  camera: any;
}

export default function ViewCube({ camera }: ViewCubeProps) {
  const cubeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!camera) return;

    const onUpdate = () => {
      if (!cubeRef.current) return;
      const threeCamera = camera.three;
      if (!threeCamera) return;

      const euler = new THREE.Euler().setFromQuaternion(threeCamera.quaternion, 'YXZ');
      const x = (euler.x * 180) / Math.PI;
      const y = (euler.y * 180) / Math.PI;
      const z = (euler.z * 180) / Math.PI;

      cubeRef.current.style.transform = `rotateX(${x}deg) rotateY(${-y}deg) rotateZ(${-z}deg)`;
    };

    camera.onAfterUpdate.add(onUpdate);
    onUpdate();

    return () => {
      if (camera && camera.onAfterUpdate) {
        camera.onAfterUpdate.remove(onUpdate);
      }
    };
  }, [camera]);

  const handleFaceClick = async (face: 'top' | 'bottom' | 'front' | 'back' | 'left' | 'right') => {
    if (!camera || !camera.controls) return;
    const controls = camera.controls;

    if (camera.projection) {
      await camera.projection.set('Orthographic');
    }

    const target = new THREE.Vector3();
    controls.getTarget(target);

    let dist = controls.distance;
    if (dist < 5) dist = 50;

    const pos = new THREE.Vector3();
    switch (face) {
      case 'top': pos.set(target.x, target.y + dist, target.z); break;
      case 'bottom': pos.set(target.x, target.y - dist, target.z); break;
      case 'front': pos.set(target.x, target.y, target.z + dist); break;
      case 'back': pos.set(target.x, target.y, target.z - dist); break;
      case 'left': pos.set(target.x - dist, target.y, target.z); break;
      case 'right': pos.set(target.x + dist, target.y, target.z); break;
    }

    controls.setLookAt(pos.x, pos.y, pos.z, target.x, target.y, target.z, true);
  };

  return (
    <div className="viewcube-wrapper">
      <div className="viewcube-container">
        <div ref={cubeRef} className="viewcube">
          <div className="cube-face top" onClick={() => handleFaceClick('top')}>TOP</div>
          <div className="cube-face bottom" onClick={() => handleFaceClick('bottom')}>BOTTOM</div>
          <div className="cube-face front" onClick={() => handleFaceClick('front')}>FRONT</div>
          <div className="cube-face back" onClick={() => handleFaceClick('back')}>BACK</div>
          <div className="cube-face left" onClick={() => handleFaceClick('left')}>LEFT</div>
          <div className="cube-face right" onClick={() => handleFaceClick('right')}>RIGHT</div>
        </div>
      </div>
    </div>
  );
}
```

### File 4: `client/src/index.css`
Append these styles to style the ViewCube.

```css
/* === 3D ViewCube === */
.viewcube-wrapper {
  position: absolute;
  bottom: 40px;
  right: 16px;
  width: 100px;
  height: 100px;
  z-index: 10;
  pointer-events: none;
}

.viewcube-container {
  width: 100px;
  height: 100px;
  perspective: 400px;
  pointer-events: auto;
}

.viewcube {
  position: relative;
  width: 60px;
  height: 60px;
  top: 20px;
  left: 20px;
  transform-style: preserve-3d;
  transition: transform 0.1s ease-out;
  cursor: grab;
}

.viewcube:active {
  cursor: grabbing;
}

.cube-face {
  position: absolute;
  width: 60px;
  height: 60px;
  background: rgba(17, 24, 39, 0.85);
  border: 1px solid var(--border-hover);
  color: var(--text-secondary);
  font-size: 10px;
  font-weight: bold;
  text-align: center;
  line-height: 58px;
  user-select: none;
  cursor: pointer;
  backface-visibility: visible;
  transition: background 0.15s ease, color 0.15s ease;
}

.cube-face:hover {
  background: var(--color-primary);
  color: white;
  border-color: var(--color-primary-hover);
  box-shadow: var(--shadow-glow);
}

.cube-face.front  { transform: rotateY(0deg) translateZ(30px); }
.cube-face.back   { transform: rotateY(180deg) translateZ(30px); }
.cube-face.right  { transform: rotateY(90deg) translateZ(30px); }
.cube-face.left   { transform: rotateY(-90deg) translateZ(30px); }
.cube-face.top    { transform: rotateX(90deg) translateZ(30px); }
.cube-face.bottom { transform: rotateX(-90deg) translateZ(30px); }
```

---

## 6. Verification Method
1. **Compilation**:
   Run `npm run build` inside `client` directory to verify that the replacement of `SimpleCamera` with `OrthoPerspectiveCamera`, the new imports, and the new components pass TypeScript checks and build without errors.
2. **Walk Mode Check**:
   - Select the Walk Mode tool from the toolbar (Gamepad icon). Verify that dragging the mouse acts as a look-around rotation.
   - Hold W/A/S/D to move forward/backward/left/right relative to the camera direction. Hold `Shift` to move faster.
   - De-select the Walk Mode tool or select another tool (e.g. Select pointer). Verify that mouse navigation returns to normal orbit behavior.
3. **ViewCube Alignment Check**:
   - Open the 3D Viewer. Verify the ViewCube HUD is displayed at the bottom right.
   - Orbit the scene and check that the ViewCube rotates synchronously with the main scene.
   - Click the "TOP" face. Verify that camera changes to `"Orthographic"` projection and smoothly transitions to view the model straight down.
   - Orbit the scene and verify that the projection is functional. Toggle projection via the Compass button to return to `"Perspective"`.
