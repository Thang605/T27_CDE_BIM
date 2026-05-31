# BRIEFING — 2026-05-28T05:25:00+07:00

## Mission
Analyze CDE-OpenBIM codebase to design a solution for Milestone 4 (First-Person Walk Mode & 3D ViewCube).

## 🔒 My Identity
- Archetype: explorer
- Roles: Teamwork explorer, Investigator, Synthesizer
- Working directory: c:\Dropbox\CDE-OpenBIM\.agents\explorer_m4_3
- Original parent: 96ccf2fc-06f6-4762-a7f4-e177805cd3c6
- Milestone: Milestone 4 (First-Person Walk Mode & 3D ViewCube)

## 🔒 Key Constraints
- Read-only investigation — do NOT implement source code changes.
- Focus on Walk Mode (WASD keyboard + mouse look) and camera controls hook in `@thatopen/components` or custom Three.js controls.
- Focus on ViewCube helper overlay (top, bottom, left, right, front, back alignment transitions).
- Record all results, reports, and updates back to caller via send_message.

## Current Parent
- Conversation ID: 96ccf2fc-06f6-4762-a7f4-e177805cd3c6
- Updated: 2026-05-28T05:25:00+07:00

## Investigation State
- **Explored paths**:
  - `c:\Dropbox\CDE-OpenBIM\PROJECT.md`
  - `client/src/hooks/useViewer.ts`
  - `client/src/pages/ViewerPage.tsx`
  - `client/package.json`
  - `node_modules/@thatopen/components/dist/index.d.ts` and `index.mjs`
- **Key findings**:
  - Camera controls are managed via `@thatopen/components` `SimpleCamera` class which wraps yomotsu's `camera-controls` library.
  - `@thatopen/components` contains an `OrthoPerspectiveCamera` class that extends `SimpleCamera` and supports navigation modes like `"Orbit"`, `"FirstPerson"`, and `"Plan"`, and projection modes like `"Perspective"` and `"Orthographic"`.
  - The `"FirstPerson"` mode in `@thatopen/components` does not include built-in keyboard event listeners, so WASD movement must be implemented manually by listening to keydown/keyup events and calling `.forward()` and `.truck()` on the `camera-controls` instance within the `camera.onBeforeUpdate` animation loop.
  - A 3D ViewCube can be implemented as a React component `ViewCube.tsx` using CSS 3D Transforms (`transform-style: preserve-3d`), rotated in sync with the main Three.js camera by applying the rotation part of the camera's `matrixWorldInverse` view matrix with flipped Y-axis signs.
  - Camera alignment for Top, Bottom, Left, Right, Front, Back views is achieved using `camera.controls.setLookAt`, with a minor offset on Top/Bottom views to avoid singularity gimbal lock.
- **Unexplored areas**:
  - None, design is fully mapped out.

## Key Decisions Made
- Use `OBC.OrthoPerspectiveCamera` instead of `OBC.SimpleCamera` to support both walk mode and orthographic/perspective projection toggles.
- Implement CSS 3D ViewCube component `ViewCube.tsx` to keep the code lightweight, avoid raycasting complexity on a secondary canvas, and handle click events easily.
- Position the ViewCube at the bottom-right of the viewer to avoid overlap with top-right slide-in panels (Models, Properties).
- Disable double-click issue creation when walk mode is active.

## Artifact Index
- c:\Dropbox\CDE-OpenBIM\.agents\explorer_m4_3\analysis.md — Detailed analysis and proposed edits
- c:\Dropbox\CDE-OpenBIM\.agents\explorer_m4_3\handoff.md — Observations, logic chain, conclusion, and verification method
- c:\Dropbox\CDE-OpenBIM\.agents\explorer_m4_3\progress.md — Progress tracker
