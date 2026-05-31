# Milestone 4 Analysis: First-Person Walk Mode & 3D ViewCube

This document outlines the design analysis and technical architecture for implementing the **First-Person Walk Mode** and **3D ViewCube** in the CDE-OpenBIM viewer.

---

## 1. Problem Boundaries & Context

We need to add two advanced navigation features to the BIM 3D viewer:
1. **Walk Mode**: Allows first-person WASD controls for walking through/around models horizontally, along with mouse-look.
2. **3D ViewCube**: An overlay helper showing current 3D orientation (Top, Bottom, Front, Back, Left, Right). Clicking a face aligns the camera view.

### Existing Architecture Findings:
- **Renderer & Scene**: Managed via `@thatopen/components` (OBC).
- **Camera Controls**: Managed by `OBC.SimpleCamera` which is an abstraction over yomotsu's `camera-controls` library.
  - The controller instance is accessed via `world.camera.controls`.
  - Transforming the camera directly has no effect; all position updates must go through the controls.
  - The `camera-controls` library has built-in mechanisms for orbiting, dollying, and panning (trucking). However, it does not feature a default FPS "walk" mode with keyboard navigation.

---

## 2. Walk Mode Technical Design

To achieve walk mode inside the viewer:
1. **Disabling Default Mouse Orbiting**: When Walk Mode is active, we set `controls.enabled = false`. This disables yomotsu's standard left-drag orbiting, scroll-wheel dollying, and right-drag panning, but keeps the internal camera state updates running.
2. **Keyboard Navigation (WASD)**:
   - We track keys: `W` (Forward), `S` (Backward), `A` (Left), `D` (Right), and optionally `E` (Up), `Q` (Down).
   - In a `requestAnimationFrame` render loop, we obtain the camera's gaze direction: `camera.getWorldDirection(dir)`.
   - To align with typical walk controls, we project the movement onto the horizontal ground plane (in Three.js, Y is up, X/Z are ground):
     ```typescript
     const forward = new THREE.Vector3(dir.x, 0, dir.z).normalize();
     const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
     ```
   - We apply the translation offset to both the camera position and the target:
     ```typescript
     position.add(moveVector);
     target.add(moveVector);
     controls.setLookAt(position.x, position.y, position.z, target.x, target.y, target.z, false);
     ```
3. **Mouse Look (First-Person)**:
   - When the user drags on the canvas (or clicks to activate Pointer Lock), we capture mouse movements (`deltaX`/`deltaY` or `movementX`/`movementY`).
   - We adjust `controls.azimuthAngle` (yaw) and `controls.polarAngle` (pitch).
   - Since `camera-controls` normally rotates *around the target* (shifting the camera's position), we must keep the camera's position locked in place during rotation. We achieve this with a position restoration technique:
     1. Cache the starting camera position.
     2. Update controls rotation: `controls.azimuthAngle -= deltaX * speed`, etc.
     3. Call `controls.update(0)` to let the library compute the rotated frame.
     4. Measure the calculated position shift and apply the inverse offset to the controls target.
     5. Force the camera position back to the cached origin:
        ```typescript
        controls.setLookAt(originalPos.x, originalPos.y, originalPos.z, adjustedTarget.x, adjustedTarget.y, adjustedTarget.z, false);
        ```

---

## 3. ViewCube Technical Design

The 3D ViewCube helper is implemented as a modular React component (`ViewCube.tsx`) containing a secondary, lightweight Three.js canvas.

### Rendering:
- **Canvas Size**: Small corner overlay, e.g., `120px * 120px` in the bottom-right of the viewer container.
- **Scene Setup**: A transparent scene (`alpha: true`), an OrthographicCamera (`THREE.OrthographicCamera`), and a simple box geometry (`BoxGeometry`).
- **Face Textures**: Dynamically generated using a 2D HTML Canvas to avoid loading external image assets:
  - 0: `RIGHT` (+X)
  - 1: `LEFT` (-X)
  - 2: `TOP` (+Y)
  - 3: `BOTTOM` (-Y)
  - 4: `FRONT` (+Z)
  - 5: `BACK` (-Z)
- **Orientation Synchronization**:
  - We listen to the main camera controls `update` event.
  - On update, we fetch the look direction of the main camera `dir = mainCameraPosition - mainCameraTarget` (normalized).
  - We place the ViewCube camera at `dir * distance` (e.g., distance = 4) and set its up-vector to match `mainCamera.up`.
  - We then call `viewCubeCamera.lookAt(0, 0, 0)`. The cube remains static at the origin, but the ViewCube camera orbits it exactly as the user orbits the main model.

### Raycasting & Click Alignment:
- When a user hovers over the ViewCube, we use `THREE.Raycaster` on the cube mesh to find which face index is hovered and apply an emissive highlight.
- When clicked, we transition the main camera:
  - Find the face index and lookup its corresponding direction vector (e.g., Top = `(0, 1, 0)`, Front = `(0, 0, 1)`) and up vector.
  - Calculate `newMainCameraPosition = mainCameraTarget + faceDirection * mainCameraDistance`.
  - Set the main camera controls' up vector: `controls.camera.up.copy(faceUp)`.
  - Trigger smooth transition: `controls.setLookAt(newPos.x, newPos.y, newPos.z, target.x, target.y, target.z, true)`.

---

## 4. Proposed Files to Edit / Create

### 1. `client/src/components/ViewCube.tsx` (New Component)
Create a new self-contained React component that handles rendering, hover, click, and camera alignment.

### 2. `client/src/pages/ViewerPage.tsx` (Modification)
- Add a new "Walk Mode" toolbar button with an icon (e.g., `Footprints` or a walking figure).
- Put Walk Mode keyboard/mouse events inside a `useEffect` hooked to the `activeTool === 'walk'` state.
- Mount the `<ViewCube />` overlay inside the viewer container when the WebGL scene is ready (`state.isReady`).
