## 2026-11-10 - Optimize IFC Property Lookups
**Learning:** Large arrays of IFC properties can cause O(N^2) render loop bottlenecks when searched linearly (e.g., using `Array.find`) inside components like `ElementExplorer`, leading to significant UI lag for large models.
**Action:** Always pre-compute O(1) lookup maps keyed by `expressID` using `useMemo` and replace linear array searches within render cycles or selection handlers.
