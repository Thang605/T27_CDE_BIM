## 2026-10-29 - O(1) Lookups for Large IFC Collections
**Learning:** In the frontend viewer, doing O(N) array searches (e.g., `Array.find`) on `ifcProps` inside render loops (like `.map()` for hundreds of elements) causes massive re-render bottlenecks and freezes UI interaction, especially when handling thousands of elements in an IFC model.
**Action:** Always pre-compute an O(1) lookup map (using `Map` or a dictionary object) keyed by `expressID` and wrapped in `useMemo` for large data sets, so lookups within renders are instant.
