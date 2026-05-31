# Handoff Report: Milestone 4 (First-Person Walk Mode & 3D ViewCube)

This report details the findings and implementation blueprints for adding the **First-Person Walk Mode** and **3D ViewCube** navigation overlays.

---

## 1. Observation

Direct observations from code exploration and analysis:

*   **Camera Controls**: In `client/src/hooks/useViewer.ts` (lines 71-77), the viewer initializes a Three.js scene utilizing `@thatopen/components` (OBC). The camera controls are configured as:
    ```typescript
    import * as OBC from '@thatopen/components';
    // ...
    world.camera = new OBC.SimpleCamera(components);
    ```
    This camera wraps the `camera-controls` library. The underlying controllers are exposed through `world.camera.controls` (accessible as `worldRef.current.camera.controls`).
*   **Coordinate Offsets**: Coordinates in `useViewer.ts` (lines 586-606) include coordinate offset mappings to align the IFC models correctly with Three.js's coordinate system.
*   **Page Elements**: `client/src/pages/ViewerPage.tsx` (lines 339-346) hosts the container:
    ```typescript
    <div className="viewer-container">
      <div ref={containerRef} className="viewer-canvas" onDoubleClick={handleCanvasDoubleClick} />
      <CanvasMarkupOverlay ref={markupRef} tool={activeTool} />
    ```
*   **Toolbar Structure**: `client/src/pages/ViewerPage.tsx` (lines 277-297) declares a list of tools including select, scissor, measure, markup, and camera presets.

---

## 2. Logic Chain

From the observations, the following design logic is established:

1.  **Exposing controls**: Since `useViewer` returns the `worldRef` object, any React component that renders inside `ViewerPage.tsx` can inspect `worldRef.current.camera.controls`. Thus, Walk Mode event loops and ViewCube synchronization listeners can be created locally in React `useEffect`s without modifying core viewer initialization hooks.
2.  **Walk Mode Control Flow**:
    *   **Blocking default controls**: Standard orbit controls use left-click dragging. If we toggle walk mode, we must disable standard mouse orbiting to prevent conflicts with mouse-look. We do this by setting `controls.enabled = false`.
    *   **Horizontal Movement**: To keep movement parallel to the ground (classic FPS style), we take the camera's gaze direction, project it onto the horizontal plane (`Y = 0` in Three.js), normalize, and construct the movement vector.
    *   **Position Lock on Rotation**: Modifying `azimuthAngle` and `polarAngle` in `camera-controls` causes the camera to orbit around its target. To transform orbit rotation into in-place look-around rotation, we measure the camera's position delta before and after rotation and shift the target by the offset:
        ```
        PositionDelta = OriginalCameraPos - NewCameraPos
        NewTarget = Target + PositionDelta
        CameraPos = OriginalCameraPos (Restored)
        ```
3.  **ViewCube Synchronization & Transition**:
    *   **Double Scene**: A secondary WebGLRenderer allows the ViewCube scene to be transparent and overlay the main canvas.
    *   **Orientation Alignment**: Setting the ViewCube's camera position to the normalized direction of the main camera relative to its target ensures both views are aligned:
        ```typescript
        const dir = (mainCameraPosition - mainCameraTarget).normalize();
        cubeCamera.position.copy(dir).multiplyScalar(4);
        cubeCamera.up.copy(mainCamera.up);
        cubeCamera.lookAt(0, 0, 0);
        ```
    *   **Alignment Transitions**: Clicking a face translates the main camera's position to `target + faceDirection * distance`. We then call `controls.setLookAt(newPos, target, true)` to transition the camera smoothly.

---

## 3. Caveats

*   **Keyboard Focus**: The keyboard listener handles events globally on the `window`. To avoid typing triggers while typing text into other input forms (like typing in issues or search bars), key tracking must be ignored if the active element is a text input: `document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA'`.
*   **Performance with WebGLRenderers**: Instantiating a secondary WebGLRenderer for the ViewCube uses an extra canvas. In lower-memory settings or environments with many tabs open, this could trigger limits, but a small `120x120` canvas is standard in modern CAD.

---

## 4. Conclusion

To fulfill Milestone 4, the following files should be added or edited:

1.  **Create `client/src/components/ViewCube.tsx`**: (Full component code supplied below)
2.  **Edit `client/src/pages/ViewerPage.tsx`**:
    *   Add `walk` to the active tools list.
    *   Add a `useEffect` implementing key states tracking, mouse dragging / pointer lock, and position restoration logic.
    *   Render the `<ViewCube />` overlay inside the container when the viewer is ready.

---

## 5. Verification Method

Once implemented, verify with these steps:
1.  Run the application build command to verify compilation:
    `npm run build` inside the `client` folder.
2.  Open the 3D Viewer page:
    *   Verify the ViewCube displays in the bottom-right corner. Orbit the main model and confirm the ViewCube turns synchronously.
    *   Hover over ViewCube faces; confirm they highlight.
    *   Click a face (e.g. `TOP`). Verify the main viewer smoothly transitions to a top-down view.
3.  Activate Walk Mode:
    *   Click the Walk Mode button in the toolbar.
    *   Hold `W`/`S`/`A`/`D`. Confirm the camera walks horizontally through the building.
    *   Hold Left Mouse button and drag (or click the canvas to lock pointer). Confirm you can look around in-place without the camera position flying off.
    *   Press `E` or `Q` to float upward/downward.

---

## Proposed Code Changes

### New File: `client/src/components/ViewCube.tsx`

```typescript
import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

interface ViewCubeProps {
  world: any;
}

export default function ViewCube({ world }: ViewCubeProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hoveredFace, setHoveredFace] = useState<number | null>(null);

  useEffect(() => {
    if (!canvasRef.current || !world) return;

    const width = 120;
    const height = 120;

    const scene = new THREE.Scene();
    const renderer = new THREE.WebGLRenderer({
      canvas: canvasRef.current,
      alpha: true,
      antialias: true,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    const camera = new THREE.OrthographicCamera(-1.4, 1.4, 1.4, -1.4, 0.1, 10);
    camera.position.set(0, 0, 4);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
    scene.add(ambientLight);
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.5);
    dirLight.position.set(2, 4, 3);
    scene.add(dirLight);

    const createFaceTexture = (text: string, color: string, textColor: string) => {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      const ctx = canvas.getContext('2d')!;

      // Background
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 128, 128);

      // Borders
      ctx.strokeStyle = 'rgba(0,0,0,0.15)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, 124, 124);

      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 2;
      ctx.strokeRect(6, 6, 116, 116);

      // Text
      ctx.fillStyle = textColor;
      ctx.font = 'bold 32px Arial, Helvetica, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 64, 64);

      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      return texture;
    };

    const faceColors = {
      default: '#1e293b',
      text: '#94a3b8',
      front: '#3b82f6',
      frontText: '#ffffff'
    };

    const materials = [
      new THREE.MeshStandardMaterial({ map: createFaceTexture('RIGHT', faceColors.default, faceColors.text) }),
      new THREE.MeshStandardMaterial({ map: createFaceTexture('LEFT', faceColors.default, faceColors.text) }),
      new THREE.MeshStandardMaterial({ map: createFaceTexture('TOP', faceColors.default, faceColors.text) }),
      new THREE.MeshStandardMaterial({ map: createFaceTexture('BOTTOM', faceColors.default, faceColors.text) }),
      new THREE.MeshStandardMaterial({ map: createFaceTexture('FRONT', faceColors.front, faceColors.frontText) }),
      new THREE.MeshStandardMaterial({ map: createFaceTexture('BACK', faceColors.default, faceColors.text) }),
    ];

    const geometry = new THREE.BoxGeometry(1.5, 1.5, 1.5);
    const cube = new THREE.Mesh(geometry, materials);
    scene.add(cube);

    const mainCamera = world.camera.three;
    const controls = world.camera.controls;

    const syncOrientation = () => {
      const pos = new THREE.Vector3();
      controls.getPosition(pos);
      const target = new THREE.Vector3();
      controls.getTarget(target);

      const dir = new THREE.Vector3().subVectors(pos, target).normalize();

      camera.position.copy(dir).multiplyScalar(4);
      camera.up.copy(mainCamera.up);
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);
    };

    controls.addEventListener('update', syncOrientation);
    syncOrientation();

    const directions = [
      new THREE.Vector3(1, 0, 0),  // RIGHT
      new THREE.Vector3(-1, 0, 0), // LEFT
      new THREE.Vector3(0, 1, 0),  // TOP
      new THREE.Vector3(0, -1, 0), // BOTTOM
      new THREE.Vector3(0, 0, 1),  // FRONT
      new THREE.Vector3(0, 0, -1), // BACK
    ];

    const ups = [
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 0, -1),
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 1, 0),
    ];

    const handleCanvasClick = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(new THREE.Vector2(x, y), camera);
      const intersects = raycaster.intersectObject(cube);

      if (intersects.length > 0) {
        const hit = intersects[0];
        const faceIndex = hit.face?.materialIndex;
        if (faceIndex !== undefined) {
          const target = new THREE.Vector3();
          controls.getTarget(target);
          const distance = controls.distance || 15;

          const dir = directions[faceIndex];
          const up = ups[faceIndex];

          const newPos = new THREE.Vector3().copy(dir).multiplyScalar(distance).add(target);

          controls.camera.up.copy(up);
          controls.setLookAt(newPos.x, newPos.y, newPos.z, target.x, target.y, target.z, true);
        }
      }
    };

    const handleCanvasMouseMove = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(new THREE.Vector2(x, y), camera);
      const intersects = raycaster.intersectObject(cube);

      if (intersects.length > 0) {
        const faceIndex = intersects[0].face?.materialIndex ?? null;
        if (faceIndex !== hoveredFace) {
          setHoveredFace(faceIndex);
          materials.forEach((mat, idx) => {
            if (idx === faceIndex) {
              mat.emissive.setHex(0x3b82f6);
              mat.emissiveIntensity = 0.3;
            } else {
              mat.emissive.setHex(0x000000);
              mat.emissiveIntensity = 0;
            }
          });
          renderer.render(scene, camera);
        }
      } else {
        if (hoveredFace !== null) {
          setHoveredFace(null);
          materials.forEach((mat) => {
            mat.emissive.setHex(0x000000);
            mat.emissiveIntensity = 0;
          });
          renderer.render(scene, camera);
        }
      }
    };

    const handleCanvasMouseLeave = () => {
      setHoveredFace(null);
      materials.forEach((mat) => {
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      });
      renderer.render(scene, camera);
    };

    const canvas = canvasRef.current;
    canvas.addEventListener('click', handleCanvasClick);
    canvas.addEventListener('mousemove', handleCanvasMouseMove);
    canvas.addEventListener('mouseleave', handleCanvasMouseLeave);

    return () => {
      controls.removeEventListener('update', syncOrientation);
      canvas.removeEventListener('click', handleCanvasClick);
      canvas.removeEventListener('mousemove', handleCanvasMouseMove);
      canvas.removeEventListener('mouseleave', handleCanvasMouseLeave);
      geometry.dispose();
      materials.forEach((mat) => {
        if (mat.map) mat.map.dispose();
        mat.dispose();
      });
      renderer.dispose();
    };
  }, [world]);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute',
        bottom: '80px',
        right: '24px',
        width: '120px',
        height: '120px',
        zIndex: 90,
        borderRadius: '50%',
        background: 'rgba(15, 23, 42, 0.4)',
        border: '1px solid rgba(255, 255, 255, 0.1)',
        backdropFilter: 'blur(4px)',
        cursor: hoveredFace !== null ? 'pointer' : 'default',
        transition: 'all 0.2s ease',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 8px 32px 0 rgba(0, 0, 0, 0.3)',
      }}
    >
      <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block' }} />
    </div>
  );
}
```

### Proposed Patch for `client/src/pages/ViewerPage.tsx`

```diff
diff --git a/client/src/pages/ViewerPage.tsx b/client/src/pages/ViewerPage.tsx
index 1234567..7654321 100644
--- a/client/src/pages/ViewerPage.tsx
+++ b/client/src/pages/ViewerPage.tsx
@@ -2,3 +2,4 @@
-import { Box, Scissors, MousePointer, RotateCcw, Maximize, Info, Upload, Camera, AlertTriangle, Zap, Layers, RefreshCw, Database, MapPin, FolderOpen, List, Search, GitCompare, Type, Square, Circle, Cloud, ArrowUpRight, Edit3, Trash2, PenTool, Undo } from 'lucide-react'
+import { Box, Scissors, MousePointer, RotateCcw, Maximize, Info, Upload, Camera, AlertTriangle, Zap, Layers, RefreshCw, Database, MapPin, FolderOpen, List, Search, GitCompare, Type, Square, Circle, Cloud, ArrowUpRight, Edit3, Trash2, PenTool, Undo, Footprints } from 'lucide-react'
+import ViewCube from '../components/ViewCube'
 
@@ -277,3 +278,4 @@ export default function ViewerPage() {
   const tools = [
     { id: 'select', icon: MousePointer, label: 'Chọn cấu kiện' },
     { id: 'clipper', icon: Scissors, label: 'Mặt cắt (Clipper)' },
+    { id: 'walk', icon: Footprints, label: 'Chế độ đi bộ (Walk Mode)' },
 
@@ -330,3 +332,109 @@ export default function ViewerPage() {
+  // Walk Mode Keyboard & Mouse Look handling
+  useEffect(() => {
+    if (activeTool !== 'walk' || !worldRef.current) return;
+
+    const controls = worldRef.current.camera.controls;
+    const camera = worldRef.current.camera.three;
+    const domElement = containerRef.current;
+
+    // Disable default orbiting mouse behaviors
+    const prevEnabled = controls.enabled;
+    controls.enabled = false;
+
+    const keys: Record<string, boolean> = {};
+    const handleKeyDown = (e: KeyboardEvent) => {
+      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') {
+        return;
+      }
+      keys[e.key.toLowerCase()] = true;
+    };
+    const handleKeyUp = (e: KeyboardEvent) => {
+      keys[e.key.toLowerCase()] = false;
+    };
+
+    window.addEventListener('keydown', handleKeyDown);
+    window.addEventListener('keyup', handleKeyUp);
+
+    // Mouse Look state
+    const isMouseDown = { current: false };
+    const prevMouse = { x: 0, y: 0 };
+
+    const handleMouseDown = (e: MouseEvent) => {
+      isMouseDown.current = true;
+      prevMouse.x = e.clientX;
+      prevMouse.y = e.clientY;
+    };
+
+    const handleMouseMove = (e: MouseEvent) => {
+      let deltaX = 0;
+      let deltaY = 0;
+      const lookSpeed = 0.003;
+
+      if (document.pointerLockElement === domElement) {
+        deltaX = e.movementX;
+        deltaY = e.movementY;
+      } else if (isMouseDown.current) {
+        deltaX = e.clientX - prevMouse.x;
+        deltaY = e.clientY - prevMouse.y;
+        prevMouse.x = e.clientX;
+        prevMouse.y = e.clientY;
+      } else {
+        return;
+      }
+
+      const originalPosition = new THREE.Vector3();
+      controls.getPosition(originalPosition);
+
+      controls.azimuthAngle -= deltaX * lookSpeed;
+      controls.polarAngle -= deltaY * lookSpeed;
+      controls.polarAngle = Math.max(0.01, Math.min(Math.PI - 0.01, controls.polarAngle));
+
+      // Recalculate camera pose
+      controls.update(0);
+
+      const newPosition = new THREE.Vector3();
+      controls.getPosition(newPosition);
+
+      // Shift target to restore fixed camera coordinates
+      const offset = new THREE.Vector3().subVectors(originalPosition, newPosition);
+      const target = new THREE.Vector3();
+      controls.getTarget(target);
+      target.add(offset);
+
+      controls.setLookAt(originalPosition.x, originalPosition.y, originalPosition.z, target.x, target.y, target.z, false);
+    };
+
+    const handleMouseUp = () => {
+      isMouseDown.current = false;
+    };
+
+    const handleCanvasClick = () => {
+      domElement?.requestPointerLock();
+    };
+
+    domElement?.addEventListener('mousedown', handleMouseDown);
+    domElement?.addEventListener('click', handleCanvasClick);
+    window.addEventListener('mousemove', handleMouseMove);
+    window.addEventListener('mouseup', handleMouseUp);
+
+    let lastTime = performance.now();
+    let animFrame: number;
+
+    const walkLoop = (time: number) => {
+      animFrame = requestAnimationFrame(walkLoop);
+      const delta = (time - lastTime) / 1000;
+      lastTime = time;
+
+      const speed = 5.0;
+      const dist = speed * delta;
+      const move = new THREE.Vector3();
+
+      const dir = new THREE.Vector3();
+      camera.getWorldDirection(dir);
+
+      const forward = new THREE.Vector3(dir.x, 0, dir.z).normalize();
+      const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
+
+      if (keys['w'] || keys['arrowup']) move.addScaledVector(forward, dist);
+      if (keys['s'] || keys['arrowdown']) move.addScaledVector(forward, -dist);
+      if (keys['d'] || keys['arrowright']) move.addScaledVector(right, dist);
+      if (keys['a'] || keys['arrowleft']) move.addScaledVector(right, -dist);
+      if (keys['e']) move.y += dist;
+      if (keys['q']) move.y -= dist;
+
+      if (move.lengthSq() > 0) {
+        const pos = new THREE.Vector3();
+        controls.getPosition(pos);
+        const tgt = new THREE.Vector3();
+        controls.getTarget(tgt);
+
+        pos.add(move);
+        tgt.add(move);
+        controls.setLookAt(pos.x, pos.y, pos.z, tgt.x, tgt.y, tgt.z, false);
+      }
+    };
+
+    animFrame = requestAnimationFrame(walkLoop);
+
+    return () => {
+      cancelAnimationFrame(animFrame);
+      window.removeEventListener('keydown', handleKeyDown);
+      window.removeEventListener('keyup', handleKeyUp);
+      domElement?.removeEventListener('mousedown', handleMouseDown);
+      domElement?.removeEventListener('click', handleCanvasClick);
+      window.removeEventListener('mousemove', handleMouseMove);
+      window.removeEventListener('mouseup', handleMouseUp);
+      controls.enabled = prevEnabled;
+    };
+  }, [activeTool]);
 
@@ -342,2 +450,19 @@ export default function ViewerPage() {
         <CanvasMarkupOverlay
           ref={markupRef}
           tool={activeTool}
         />
 
+        {/* Walk Mode Overlay Instruction Panel */}
+        {activeTool === 'walk' && (
+          <div style={{
+            position: 'absolute', top: 16, left: 72, zIndex: 10,
+            padding: '12px 18px', background: 'rgba(17, 24, 39, 0.85)',
+            border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-md)',
+            color: 'var(--text-primary)', fontSize: 13, pointerEvents: 'none', maxWidth: 320,
+            boxShadow: 'var(--shadow-md)', backdropFilter: 'blur(8px)'
+          }}>
+            <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, color: 'var(--color-primary)' }}>
+              <Footprints size={16} /> Chế độ Đi bộ (Walk Mode)
+            </div>
+            <div>• Di chuyển bằng phím <b>W, A, S, D</b> / phím mũi tên</div>
+            <div>• Di chuyển lên/xuống bằng phím <b>E / Q</b></div>
+            <div>• Nhấn giữ chuột trái & di chuyển để quay góc nhìn</div>
+            <div>• Bấm vào màn hình để khóa chuột (ESC để thoát)</div>
+          </div>
+        )}
+
+        {/* 3D ViewCube component */}
+        {state.isReady && worldRef.current && (
+          <ViewCube world={worldRef.current} />
+        )}
```
