# Analysis: First-Person Walk Mode & 3D ViewCube (Milestone 4)

This report details the architectural analysis and proposed solution design for Milestone 4 (First-Person Walk Mode & 3D ViewCube) in the CDE-OpenBIM project.

---

## 1. Camera Control Architecture & Hooking
In the existing codebase:
- `world.camera` is initialized in `client/src/hooks/useViewer.ts` using `OBC.SimpleCamera` which instantiates yomotsu's `camera-controls` under the hood.
- In order to support multiple projection modes (Perspective vs. Orthographic) and navigation modes (Orbit vs. First Person), `@thatopen/components` provides the `OrthoPerspectiveCamera` class. This class inherits from `SimpleCamera` and includes built-in projection and navigation managers.
- By replacing `OBC.SimpleCamera` with `OBC.OrthoPerspectiveCamera`, we gain access to:
  - `camera.set("FirstPerson")` and `camera.set("Orbit")` to switch navigation modes.
  - `camera.projection.set("Orthographic")` and `camera.projection.set("Perspective")` to handle view projections.
  - Keyboard listeners are **not** registered automatically by OBC's `FirstPersonMode`; we must implement the WASD keyboard event handling at the application layer.

---

## 2. Walk Mode (WASD Keyboard Navigation + Mouse Look)
To implement Walk Mode:
1. **Camera Class Migration**: Update `useViewer.ts` to instantiate `OBC.OrthoPerspectiveCamera` instead of `OBC.SimpleCamera`.
2. **Keyboard Handling**: Listen to `keydown` and `keyup` events for W, A, S, D, Shift (Sprint), and the Arrow Keys.
3. **Movement Loop**: Hook into the camera's `onBeforeUpdate` event listener (triggered every frame) to calculate movement vectors:
   - **Forward/Backward (W/S or Up/Down)**: Call `controls.forward(distance, false)`.
   - **Strafing Left/Right (A/D or Left/Right)**: Call `controls.truck(xDistance, 0, false)`.
   - **Sprint**: If the `Shift` key is held down, multiply speed by a factor of 2.5.
   - **Frame Rate Independence**: Calculate distance using delta time (`(performance.now() - lastTime) / 1000`) and clamp the delta to prevent jumps (e.g., `Math.min(delta, 0.1)`).
4. **Mouse Look**: In `FirstPersonMode`, the camera distance is locked to `1` and the target is moved to the camera center. Dragging the mouse rotates the camera look vector around the camera center, functioning as mouse look.

---

## 3. 3D ViewCube Helper Overlay
To implement the 3D ViewCube overlay:
1. **Lightweight HTML/CSS 3D Design**: A 3D ViewCube is built using pure HTML/CSS 3D transforms (`transform-style: preserve-3d`) to prevent high WebGL resource usage.
2. **Orientation Synchronization**: In the main camera's `onAfterUpdate` loop, we extract the camera rotation and apply the opposite Euler rotations to the ViewCube's style transform. This keeps the ViewCube rotated in perfect synchronization with the main viewer scene.
3. **Face Click Transitions**: When a face is clicked (Top, Bottom, Left, Right, Front, Back):
   - Switch the projection mode to `Orthographic` using `camera.projection.set("Orthographic")`.
   - Retrieve the current camera controls target coordinate `T` and current distance `D`.
   - Compute the new camera coordinate `P` along the clicked axis (e.g. for Top, `(T.x, T.y + D, T.z)`).
   - Initiate a smooth transition using `controls.setLookAt(P.x, P.y, P.z, T.x, T.y, T.z, true)`.

---

## 4. Proposed Files to Edit and Create

| File Path | Action | Description |
|---|---|---|
| `client/src/hooks/useViewer.ts` | **Modify** | Migrate to `OrthoPerspectiveCamera`, add walk mode keyboard listener, movement update frame-loop, and expose Walk Mode state & toggle action. |
| `client/src/pages/ViewerPage.tsx` | **Modify** | Add Walk Mode and Projection Mode toggle buttons to the toolbar, handle active tool states, and render the `ViewCube` component when the viewer is ready. |
| `client/src/components/ViewCube.tsx` | **Create** | Introduce the `ViewCube` React component: handles orientation synchronization with the camera, renders the HTML 3D cube, and executes camera alignment on click. |
| `client/src/index.css` | **Modify** | Append 3D CSS styles for the ViewCube wrapper, face rotations, and hover indicators. |
