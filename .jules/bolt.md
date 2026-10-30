## 2024-10-30 - O(N^2) rendering bottleneck with large IFC arrays
**Learning:** For large IFC models in the frontend, using O(N) linear searches (e.g., `Array.find`) on large IFC property arrays during rendering can cause severe performance bottlenecks, effectively creating an O(N^2) operation when rendering many elements.
**Action:** Pre-compute O(1) lookup maps keyed by `expressID` using `useMemo` to prevent O(N^2) rendering bottlenecks when accessing IFC properties by their ID during list rendering or frequent callbacks.
