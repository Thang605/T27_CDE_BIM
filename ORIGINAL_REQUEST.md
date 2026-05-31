# Original User Request

## Initial Request — 2026-05-30T15:16:16Z

# Teamwork Project Prompt

Implement persistent selection highlight in the 3D BIM Viewer when selecting elements from the canvas or the sidebar list.

Working directory: c:\Dropbox\CDE-OpenBIM

## Requirements

### R1. Persistent Selection Highlight in 3D Canvas
When an element (mesh) is clicked in the 3D canvas or selected from the sidebar, it should be highlighted in blue. The highlight should persist while the element is selected and restore its original material when deselected.

### R2. Fix Hook Violations and Layout Bugs
Ensure that there are no React hook violations and all sidebar panels are draggable and do not overlap.

## Acceptance Criteria

### Persistent Selection Highlight
- [ ] Selecting an element via clicking the 3D viewport or clicking the "Đối tượng" list highlights it in blue.
- [ ] Clearing the selection restores the element's original color and material.
- [ ] No hook violations or page crashes when toggling views.
