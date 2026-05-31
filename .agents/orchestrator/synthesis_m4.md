# Synthesis Report: Milestone 4 (First-Person Walk Mode & 3D ViewCube)

## Consensus
All three explorers agree on the core architectural components for implementing Milestone 4:
- **Camera Class Upgrade**: Swap `OBC.SimpleCamera` with `OBC.OrthoPerspectiveCamera` in `client/src/hooks/useViewer.ts`. Since it extends `SimpleCamera`, it maintains backward compatibility with the existing viewer setup while exposing the `.set('FirstPerson' | 'Orbit')` navigation modes and `.projection` manager.
- **Walk Mode Movement Control**: Custom WASD/Arrow key listeners registered on the `window` during Walk Mode. Movement calculation must run in the camera's frame update cycle (`onBeforeUpdate`) to achieve smooth, framerate-independent translation by calling `controls.forward(distance, false)` and `controls.truck(distance, 0, false)` on the underlying `camera-controls` instance.
- **Text Input Shield**: Check `document.activeElement` during key events to prevent WASD movement when the user is typing in forms, search bars, or issue description inputs.
- **3D ViewCube Orientation**: Place an interactive 3D ViewCube in the bottom-right corner of the viewer page. Face clicks must align the main camera view to standard orthographic orientations (Top, Bottom, Front, Back, Left, Right).

## Resolved Conflicts
### ViewCube Implementation: WebGL Canvas vs. CSS 3D CSS Transforms
- **Conflict**: Explorer 1 proposed creating a secondary transparent WebGL Canvas and rendering a 3D box using standard Three.js meshes. Explorers 2 & 3 proposed a CSS 3D HTML container utilizing `transform-style: preserve-3d` and individual face `div`s.
- **Resolution**: Use the **CSS 3D Cube** approach. It is highly performant, does not consume WebGL renderer context or GPU memory resources, and allows simple styling and React event binding.
- **Synchronization**: Sync the CSS cube's rotation with the main camera. Explorer 3's method of extracting the camera's inverse world matrix (`camera.matrixWorldInverse`) and converting it into a CSS `matrix3d` transform (with Y-axis signs inverted to account for Three.js Y-up vs. CSS Y-down differences) is the most mathematically precise and performs the best without triggering React re-renders.

### Pointer Lock vs. Drag-to-Look
- **Conflict**: Explorer 1 proposed using the Pointer Lock API to capture the user's cursor for looking around. Explorers 2 & 3 recommended click-and-drag mouse-look to keep the cursor active, matching standard BIM workflows.
- **Resolution**: Use standard **drag-to-look** (FirstPerson mode in `camera-controls` natively rotates the camera on left-click drag when the focus distance is locked). This avoids breaking the user's focus on toolbar UI buttons and panels.

### Gimbal Lock on Top/Bottom Views
- **Resolution**: When clicking the "Top" or "Bottom" faces of the ViewCube, looking straight down (`0, -1, 0`) or up (`0, 1, 0`) can trigger gimbal lock or singularity crashes in `camera-controls`. We will add a small offset (`+0.001` or `-0.001` on the collinear axis) to avoid coordinate singularities.

## Gaps
- **Walk Speed Scaling**: Hardcoded default speed is set to `15 m/s` (common for infrastructure). We should ensure this feels comfortable and add support for the `Shift` key to sprint (increase speed) if users need to navigate large spaces quickly.

## Unified Implementation Plan
1. **`client/src/hooks/useViewer.ts`**:
   - Update imports and replace `OBC.SimpleCamera` with `OBC.OrthoPerspectiveCamera`.
   - Setup state for `navigationMode` and `projectionMode`.
   - Implement `setNavigationMode`, `toggleProjection`, and `alignCamera` actions.
   - Attach window event listeners for key tracking (W, A, S, D, Q, E, Arrows, Shift).
   - Hook movement frame loop into `world.camera.onBeforeUpdate`.
2. **`client/src/components/ViewCube.tsx`**:
   - Create a CSS 3D Cube component.
   - Synchronize its `matrix3d` transform using the main camera's `matrixWorldInverse` in the `onBeforeUpdate` animation loop.
   - Bind click events on the faces to trigger the `alignCamera` action.
3. **`client/src/pages/ViewerPage.tsx`**:
   - Add toggle buttons for Walk Mode and Projection Mode.
   - Mount the `<ViewCube />` overlay within the viewer page container.
4. **`client/src/index.css`**:
   - Append 3D CSS styling for `.viewcube-container`, `.viewcube`, and `.viewcube-face`.
