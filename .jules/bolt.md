## 2024-05-24 - O(1) Map lookup for IFC properties
**Learning:** In frontend performance, doing O(N) linear searches (e.g. `Array.find`) inside render loops for large IFC property arrays can result in an O(N^2) bottleneck, severely lagging the UI.
**Action:** Use `useMemo` to pre-compute an O(1) lookup map (keyed by `expressID`) when iterating over IFC properties to improve the render speed for complex models.
