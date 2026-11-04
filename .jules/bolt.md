## 2026-11-04 - O(1) Map for Large IFC Models
**Learning:** O(N) array lookups (`Array.find`) inside rendering loops on large 3D models (IFC files) scale terribly (O(N^2) total complexity). This is a massive performance bottleneck for React components handling BIM data.
**Action:** Use `useMemo` to construct an O(1) Map lookup (`Map<string|number, T>`) for fast property retrieval by ID to eliminate the bottleneck during selection or rendering.
