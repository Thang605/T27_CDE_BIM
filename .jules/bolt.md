
## 2024-02-12 - Optimize IFC element lookup with O(1) Map
**Learning:** For large IFC models in the frontend, using O(N) linear searches (e.g., `Array.find`) on large IFC property arrays during rendering can cause significant O(N^2) bottlenecks.
**Action:** Pre-compute O(1) lookup maps keyed by `expressID` using `useMemo` to prevent these rendering bottlenecks.
