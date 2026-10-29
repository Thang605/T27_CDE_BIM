## 2023-10-26 - React Array Filtering Re-evaluation Bottleneck
**Learning:** Re-computing filtered lists and length counts from large arrays during every React render cycle (especially multiple times via `.filter().length`) causes significant performance overhead in functional components.
**Action:** Use `useMemo` to consolidate array passes into O(N) instead of O(xN), and memoize derived data (filtered lists, counts) based only on necessary dependencies to prevent re-evaluation on unrelated state changes.
