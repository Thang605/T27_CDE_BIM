# Milestone 4 Analysis Report

**Milestone**: First-Person Walk Mode & 3D ViewCube
**Author**: explorer_m4_3
**Date**: 2026-05-28

---

## 1. Problem Boundary & Objectives
The goal of Milestone 4 is to design and plan two major premium viewer features:
1. **First-Person Walk Mode**: Enable WASD keyboard navigation + mouse look. The navigation speed should be responsive, and keyboard input must be ignored when typing in input fields.
2. **3D ViewCube**: An interactive helper overlay showing faces (Top, Bottom, Left, Right, Front, Back) matching the 3D model orientation. Clicking a face should smoothly align the camera to focus on the model from that direction.

---

## 2. Key Codebase Findings

### Camera Controls Setup
- The 3D scene is instantiated in `client/src/hooks/useViewer.ts` using `@thatopen/components` (OBC).
- In the existing implementation, the camera is instantiated as a standard `OBC.SimpleCamera(components)`.
- Under the hood, `SimpleCamera` wraps yomotsu's `camera-controls` library. It exposes `world.camera.controls` (instance of `CameraControls`) to handle zooming, panning, and target manipulation.
- By checking `@thatopen/components` type definitions (`dist/index.d.ts`), we discovered that the library also provides `OBC.OrthoPerspectiveCamera`, which extends `SimpleCamera`.
- `OrthoPerspectiveCamera` provides built-in navigation modes (`Orbit`, `FirstPerson`, `Plan`) and projection modes (`Perspective`, `Orthographic`), making it the ideal camera choice for our implementation.

### First-Person Walk Mode Mechanism
- The `@thatopen/components` `FirstPersonMode` sets up the camera rotation (mouse look) by adjusting camera distance limits (`minDistance = 1`, `maxDistance = 1`, `distance = 1`), causing orbiting gestures to act as looking around.
- However, `FirstPersonMode` does **not** listen to keyboard inputs for WASD movement out of the box. Keyboard movement must be implemented manually.
- We can track keypresses (`keydown`, `keyup` for `W`, `A`, `S`, `D` keys) and hook into the camera's frame loop using `world.camera.onBeforeUpdate.add(callback)`.
- Inside the frame update, we compute the step size using `THREE.Clock` delta time and call `.forward(distance, false)` for W/S and `.truck(distance, 0, false)` for A/D. Using `false` disables camera transition easing, which provides crisp and immediate FPS keyboard navigation.
- To prevent keyboard movement when typing in dialogue inputs or search bars, we must check if `document.activeElement` is a text entry field.

### 3D ViewCube helper
- `@thatopen/components` has no built-in ViewCube widget. We must build a custom overlay.
- Rather than drawing a secondary Three.js scene inside a separate canvas, we can create a lightweight CSS 3D Cube using HTML elements and CSS 3D transforms (`transform-style: preserve-3d`).
- The CSS ViewCube is positioned absolutely in the bottom-right corner of the viewer canvas (avoiding overlaps with top-right absolute-positioned panels like Models and Properties).
- Rotation synchronization is achieved by listening to the main camera's `onBeforeUpdate` event and copying the inverse rotation matrix from the camera's `matrixWorldInverse` to the CSS cube container.
- Because CSS coordinates use Y-down and Three.js uses Y-up, we negate the Y-axis components of the `matrixWorldInverse` elements before constructing the CSS `matrix3d(...)` string.
- When clicking a cube face, we call `camera.controls.setLookAt(...)` with `enableTransition = true` to smoothly transition to the clicked face's direction relative to the camera's current target. To avoid gimbal lock singularities when looking straight down or up (Top/Bottom views), we apply a small offset (`0.001`) along the collinear axis.

---

## 3. Proposed Files to Edit and Create

We propose modifications across three existing files and the creation of one new file:

1. **`client/src/hooks/useViewer.ts`**
   - Import and instantiate `OBC.OrthoPerspectiveCamera` instead of `OBC.SimpleCamera`.
   - Update `ViewerState` and `ViewerActions` interfaces to expose `navigationMode`, `projectionMode`, `setNavigationMode`, `toggleProjection`, and `alignCamera`.
   - Implement `onChanged` listener for camera projection to update projection state.
   - Implement key listeners (W, A, S, D) and event handlers for frame movement, checking if an input field is active.
   - Implement `setNavigationMode`, `toggleProjection`, and `alignCamera` callbacks.

2. **`client/src/pages/ViewerPage.tsx`**
   - Add a Walk Mode toggle button to the topbar with pulse animation when active.
   - Add a Projection toggle button to change projection modes (Perspective/Orthographic).
   - Render the `<ViewCube>` component inside the `.viewer-container`.
   - Disable canvas double-click issue creation when Walk Mode is active.

3. **`client/src/components/ViewCube.tsx`** (New File)
   - React component that displays a CSS 3D cube with labels "Trên", "Dưới", "Trước", "Sau", "Trái", "Phải".
   - Syncs its 3D rotation with the main camera's view matrix on every frame.
   - Dispatches click events on faces to call the `alignCamera` action.

4. **`client/src/index.css`**
   - Append CSS rules for `.viewcube-container`, `.viewcube`, `.viewcube-face`, face rotation transforms, and hover effects.
   - Add animations for walk mode UI pulse effect.
