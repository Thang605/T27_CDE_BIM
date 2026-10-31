## 2024-05-24 - Pre-compute O(1) lookup map for IFC properties
**Learning:** During rendering of large IFC models, calling `Array.find` on the `ifcProps` array for each element inside a list map causes an O(N) search per element, leading to O(N^2) rendering bottlenecks which can freeze the main thread when expanding groups.
**Action:** Always pre-compute an O(1) lookup `Map` keyed by `expressID` (e.g. using `useMemo`) when you need to access element properties frequently during React renders.
