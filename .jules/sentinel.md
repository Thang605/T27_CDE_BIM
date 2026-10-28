## 2026-10-28 - Unbounded Database Query (DoS Risk)
**Vulnerability:** Found an unbounded `prisma.company.findMany()` call without pagination or limit constraints in the `/api/companies` endpoint.
**Learning:** In a Prisma-backed API, missing `take` or pagination on collection endpoints creates a Denial of Service (DoS) risk and performance bottleneck, as an attacker could force the server to load huge amounts of data into memory.
**Prevention:** Ensure all `findMany()` operations without strict `where` clauses (like fetching all items) use a `take` parameter as a safe upper bound.
