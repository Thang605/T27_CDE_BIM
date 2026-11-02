## 2024-11-02 - Optimize IFC element lookups with O(1) Maps
**Learning:** For large IFC models in the frontend, O(N) linear searches (e.g., `Array.find`) on large IFC property arrays during rendering can cause severe performance bottlenecks, leading to an O(N^2) time complexity.
**Action:** When working with large sets of IFC elements, pre-compute O(1) lookup maps keyed by `expressID` using `useMemo` to prevent UI freezing and ensure swift rendering.
