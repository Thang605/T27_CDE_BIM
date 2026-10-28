## 2025-02-28 - O(N^2) Frontend Rendering Bottleneck
**Learning:** Performing `Array.prototype.find` on a large array of IFC properties inside a React component render function and its handlers (such as `zoomToElement`) results in O(N^2) complexity, causing significant UI lag for large models.
**Action:** Convert the property array to a Map keyed by `expressID` using `useMemo` to ensure O(1) lookups during rendering and interactions.
