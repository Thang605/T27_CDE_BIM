# Handoff Report: Milestone 1 Verification

This report details the empirical verification of the correctness of the Milestone 1 changes in CDE-OpenBIM, focusing on:
1. Role-based permissions on patching document status (for ADMIN, BIM_MANAGER, ENGINEER, and VIEWER roles).
2. Document status transitions constraints (specifically moving to PENDING from WIP or REJECTED, and preventing invalid state machine transitions).

---

## 1. Observation

We investigated the code layout and database configurations, noting the following details:
- **Database Configuration & Model Schema**: Defined in `server/prisma/schema.prisma`. It uses a SQLite database located at `file:./dev.db` with standard tables such as `users`, `projects`, `documents`, and `document_versions`. The `DocumentStatus` is defined as:
  ```prisma
  enum DocumentStatus {
    WIP           // 🟡 Work in Progress
    PENDING       // 🟠 Pending Review
    APPROVED      // 🟢 Approved (Shared)
    PUBLISHED     // 🔵 Published
    REJECTED      // 🔴 Rejected
    ARCHIVED      // 🟣 Archived
  }
  ```
- **Permission Mapping & Hierarchy**: Configured in `server/src/config/rbac.ts` where role permissions and hierarchy are defined.
- **API Status Patch Endpoint**: Implemented in `server/src/routes/document.routes.ts` under the route `PATCH /api/documents/:id/status`. It processes the transition of document status using dynamic permission checks (lines 295-304):
  ```typescript
  // Dynamic permission check: check that ENGINEER can only change status to PENDING
  const userRole = req.user!.role;
  if (userRole === 'ENGINEER' && status !== 'PENDING') {
    res.status(403).json({ error: 'Engineers can only submit documents for review (status: PENDING)' });
    return;
  }
  if (userRole === 'VIEWER') {
    res.status(403).json({ error: 'Viewers are not allowed to update status' });
    return;
  }
  ```
- **Workflow State Transitions**: Implemented in `server/src/services/workflow.service.ts` which implements restrictions like:
  - `submitForReview` (lines 23): `if (doc.status !== 'WIP' && doc.status !== 'REJECTED') throw new Error('Document must be in WIP or REJECTED status to submit for review');`
  - `approveDocument` (lines 45): `if (doc.status !== 'PENDING') throw new Error('Document must be in PENDING status to approve');`
  - `rejectDocument` (lines 87): `if (doc.status !== 'PENDING') throw new Error('Document must be in PENDING status');`
  - `publishDocument` (lines 104): `if (doc.status !== 'APPROVED') throw new Error('Document must be APPROVED before publishing');`
  - `archiveDocument` (lines 118-120): `if (doc.status !== 'APPROVED' && doc.status !== 'PUBLISHED') throw new Error('Document must be APPROVED or PUBLISHED to be archived');`

We ran a custom verification suite `server/verify_m1_tests.ts` to test all combinations.

Command executed:
```powershell
cmd /c npx tsx verify_m1_tests.ts
```

Output logs:
```
=== Starting Milestone 1 Empirical Verification ===
Starting Express server programmatically...
📦 Serving frontend from C:\Dropbox\CDE-OpenBIM\client\dist
🚀 CDE-OpenBIM Server running on http://localhost:3002
Setting up test project and users...
Created test user: viewer.test@cde-openbim.vn with role VIEWER
Using users:
- ADMIN: admin@abc-design.vn
- BIM_MANAGER: bim@abc-design.vn
- ENGINEER: arc@abc-design.vn
- VIEWER: viewer.test@cde-openbim.vn
Using existing project: Khu đô thị Sunrise - Phase 1 (PRJ01)
[Email] SMTP not configured, skipping: {
  to: 'arc@abc-design.vn',
  documentName: 'PRJ01-ZN99-STR-L00-DR-E-1986450',
  approverName: 'Nguyễn BIM Manager',
  revision: 'P01.01'
}
[Email] SMTP not configured, skipping: {
  to: 'arc@abc-design.vn',
  documentName: 'PRJ01-ZN99-STR-L00-DR-E-1430155',
  approverName: 'Admin System',
  revision: 'P01.01'
}
Cleaning up test documents...
Cleaned up 16 test documents.

=== Verification Results ===
[✅ PASS] Status transition: WIP to PENDING (by ENGINEER)
[✅ PASS] Status transition: REJECTED to PENDING (by ENGINEER)
[✅ PASS] Status transition: APPROVED to PENDING should fail (by ENGINEER)
[✅ PASS] ENGINEER cannot transition WIP to WIP
[✅ PASS] ENGINEER cannot transition WIP to APPROVED
[✅ PASS] ENGINEER cannot transition WIP to REJECTED
[✅ PASS] ENGINEER cannot transition WIP to PUBLISHED
[✅ PASS] ENGINEER cannot transition WIP to ARCHIVED
[✅ PASS] VIEWER cannot transition WIP to WIP
[✅ PASS] VIEWER cannot transition WIP to PENDING
[✅ PASS] VIEWER cannot transition WIP to APPROVED
[✅ PASS] VIEWER cannot transition WIP to REJECTED
[✅ PASS] VIEWER cannot transition WIP to PUBLISHED
[✅ PASS] VIEWER cannot transition WIP to ARCHIVED
[✅ PASS] BIM_MANAGER can transition PENDING to APPROVED
[✅ PASS] BIM_MANAGER can transition PENDING to REJECTED
[✅ PASS] BIM_MANAGER can transition APPROVED to PUBLISHED
[✅ PASS] BIM_MANAGER can transition APPROVED to ARCHIVED
[✅ PASS] BIM_MANAGER can transition PUBLISHED to ARCHIVED
[✅ PASS] ADMIN can transition PENDING to APPROVED
[✅ PASS] ADMIN can transition PENDING to REJECTED
[✅ PASS] ADMIN can transition APPROVED to PUBLISHED
[✅ PASS] ADMIN can transition APPROVED to ARCHIVED
[✅ PASS] ADMIN can transition PUBLISHED to ARCHIVED
[✅ PASS] ADMIN cannot transition WIP directly to APPROVED (must go through PENDING)
[✅ PASS] ADMIN cannot transition WIP directly to PUBLISHED (must go through APPROVED)
[✅ PASS] ADMIN cannot transition WIP directly to ARCHIVED (must go through APPROVED or PUBLISHED)

Summary: 27/27 passed.
```

---

## 2. Logic Chain

1. **Role-Based Permission Enforcement**:
   - The route `PATCH /api/documents/:id/status` has an explicit check for the `VIEWER` role, returning `403` for all transitions. Our empirical test verified this by asserting that VIEWER attempts to move WIP to any status (WIP, PENDING, APPROVED, REJECTED, PUBLISHED, ARCHIVED) results in HTTP status `403`.
   - The route enforces that an `ENGINEER` cannot move status to anything other than `PENDING`. Our test verified that attempts by an ENGINEER to transition a WIP document to WIP, APPROVED, REJECTED, PUBLISHED, or ARCHIVED returned `403`, whereas transitioning WIP to PENDING returned `200` OK and updated the database status accordingly.
   - The route permits `BIM_MANAGER` and `ADMIN` to transition status to `APPROVED`, `PUBLISHED`, `REJECTED`, and `ARCHIVED`. Our tests confirmed that both roles successfully performed these transitions (returning `200` OK and persisting the new status in the database).

2. **Status Transition Restrictions**:
   - The workflow service dictates that a document in `WIP` or `REJECTED` status can be moved to `PENDING`. Our tests verified that moving `WIP` -> `PENDING` and `REJECTED` -> `PENDING` both returned `200` OK.
   - Transitioning an `APPROVED` document to `PENDING` is restricted by `workflowService`. Our test confirmed that this yields an HTTP status `400` (Bad Request).
   - Standard state machine constraints (e.g. attempting to bypass PENDING to go from WIP directly to APPROVED, PUBLISHED, or ARCHIVED) are successfully intercepted by `workflowService` and return `400` Bad Request.

---

## 3. Caveats

- **DATABASE_URL environment variable**: The `.env` template defined `DATABASE_URL=postgresql://...`. However, the Prisma schema specifies SQLite (`provider = "sqlite"`). Setting a PostgreSQL URL overrides SQLite and forces Prisma to look for SQLite tables in a file named after the PostgreSQL connection string, which leads to `main.users table does not exist` errors. Unsetting or deleting `DATABASE_URL` resolves this, forcing Prisma to use the schema's default `file:./dev.db`. This was resolved in the test run by programmatically unsetting `process.env.DATABASE_URL`.
- **EPERM node_modules lock**: A query engine file rename lock warning was issued by Prisma CLI during db push due to concurrent access, but does not affect database operations or test runs.

---

## 4. Conclusion

Milestone 1 changes are **empirically correct and secure**:
- Role-based permissions are correctly enforced at the route level (VIEWER blocked entirely, ENGINEER restricted to PENDING, ADMIN and BIM_MANAGER granted full workflow controls).
- State transitions are strictly validated at the service level (only WIP/REJECTED can go to PENDING, and other state machine violations are blocked).

---

## 5. Verification Method

To independently execute the tests:
1. Navigate to the `server` directory.
2. Ensure you have the `dev.db` file in `server/prisma/dev.db` (run `npx prisma db push` if needed).
3. Ensure all passwords in the database are set (run `npx tsx reset_passwords.ts` if credentials fail, or let the test run).
4. Run the verification script:
   ```bash
   npx tsx verify_m1_tests.ts
   ```
5. Inspect the printed test summary showing `27/27 passed`.
