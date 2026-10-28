## 2024-10-28 - React rendering performance
**Learning:** `useMemo` should only wrap computations that derive state. For instance, wrapping a simple reference to an array inside `useMemo(() => issues, [issues])` doesn't provide any performance benefit and should be avoided.
**Action:** Always verify if `useMemo` is wrapping a computation or just returning a reference. If it's just a reference, avoid using `useMemo`.
