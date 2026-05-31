## 2026-05-28T22:09:36Z
You are teamwork_preview_worker.
Your working directory is c:\Dropbox\CDE-OpenBIM\.agents\worker_e2e_impl_2. Update your progress.md and handoff.md there.
Your mission is to fix a security defect in the backend issue PATCH route and add a missing assertion in the E2E test suite.

Specifically, perform these steps:
1. Modify the backend `PATCH /api/issues/:id` route in `server/src/routes/issue.routes.ts`:
   - Import `hasPermission` from `../config/rbac.js` at the top.
   - Inside the route handler, check that `req.user` is present (return `401` if not).
   - If `status === 'CLOSED'`, verify the user has the `issue:close` permission using `hasPermission`. If not, return `403` with an appropriate error message (e.g. `Permission denied: issue:close`).
   - If `status` is NOT `'CLOSED'`, verify the user has the `issue:edit` permission using `hasPermission`. If not, return `403` with an appropriate error message (e.g. `Permission denied: issue:edit`).
2. Modify `e2e/specs.ts` at Test 35 (`Markup Issue: Unauthorized Status Update Checks (Edge Case)`):
   - Add the missing assertions to verify that a VIEWER gets blocked from making the PATCH request.
   - Assert that the response status is `403`.
   - Assert that the response body/text includes the permission error message.
3. Run the E2E test runner (`npx tsx e2e/runner.ts` or `cmd /c npx tsx e2e/runner.ts` as appropriate on Windows) to verify that all 49 tests now pass successfully.
4. If there are compilation or other errors, resolve them.
5. Update `c:\Dropbox\CDE-OpenBIM\TEST_READY.md` if any output or log changes, ensuring it lists all 49 tests passing.

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A Forensic Auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

When done, write a detailed handoff.md in your working directory and notify the parent via a message containing the path to your handoff.md.
