## 2024-05-18 - Optimize Iterations and Memoize
**Learning:** The Issues page calculated statistics on every render using three separate Array.prototype.filter calls.
**Action:** Reduced O(3N) to O(N) by calculating the counts in a single loop and wrapped it in useMemo.
