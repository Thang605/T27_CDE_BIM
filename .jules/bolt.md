## 2024-11-11 - [Optimize IFC Properties Lookup]
**Learning:** O(N) Array.find calls inside render loops for large IFC property arrays can cause severe rendering bottlenecks (N^2 time complexity) in React components like ElementExplorer.
**Action:** Always pre-compute O(1) Map lookups using `useMemo` for large property sets when rendering multiple UI elements, ensuring to add the Map to hook dependency arrays to prevent stale closures.
