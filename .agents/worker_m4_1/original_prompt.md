## 2026-05-28T21:54:34Z
You are a Worker agent. Your role is to implement Milestone 4: First-Person Walk Mode and 3D ViewCube.
Your working directory is `c:/Dropbox/CDE-OpenBIM/.agents/worker_m4_1`. Create your `progress.md` there and update it regularly.
You must read `c:/Dropbox/CDE-OpenBIM/.agents/orchestrator/synthesis_m4.md` for the detailed architecture and implementation plan.
Also, inspect the proposed code diffs and designs in `c:/Dropbox/CDE-OpenBIM/.agents/explorer_m4_1/handoff.md`, `c:/Dropbox/CDE-OpenBIM/.agents/explorer_m4_2/handoff.md`, and `c:/Dropbox/CDE-OpenBIM/.agents/explorer_m4_3/handoff.md`.

Your objective is to:
1. Swap `OBC.SimpleCamera` with `OBC.OrthoPerspectiveCamera` in `client/src/hooks/useViewer.ts`. Define and handle state and actions for `navigationMode`, `projectionMode`, `setNavigationMode`, `toggleProjection`, and `alignCamera`.
2. Implement key listeners (W, A, S, D, Q, E, Arrows, Shift) and update camera position in `world.camera.onBeforeUpdate` during Walk Mode. Use `controls.forward` and `controls.truck` on the underlying `camera-controls` instance. Ensure WASD is disabled when typing in inputs/textareas.
3. Create `client/src/components/ViewCube.tsx` using a CSS 3D Cube. Synchronize its rotation with the main scene camera using `camera.matrixWorldInverse` mapped to `matrix3d` transform with Y-axis signs flipped. On face clicks, transition the camera using `controls.setLookAt(...)` with a tiny offset (e.g. `0.001` on collinear axis) for Top/Bottom to avoid gimbal lock/singularities.
4. Integrate the ViewCube and Walk Mode toggle in `client/src/pages/ViewerPage.tsx`. Add toggle buttons for Walk Mode and Projection Mode. Mount the `<ViewCube />` overlay.
5. Append CSS styles for the ViewCube in `client/src/index.css`.
6. Run client builds and verification tests (e.g., `npm run build` inside `client` directory) to verify compilation and correctness. Record the commands used and build/test results in your handoff report (`handoff.md` in your working directory).

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A Forensic Auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.
