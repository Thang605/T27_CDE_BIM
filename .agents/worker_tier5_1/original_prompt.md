## 2026-05-28T05:24:52Z
You are the Worker (role: teamwork_preview_worker). Your task is to implement security fixes, input validation boundaries, and auditing triggers in the client/server codebase, update the corresponding E2E test assertions, and verify that all E2E tests pass.

Your Working Directory:
Create your progress.md and handoff.md in `c:/Dropbox/CDE-OpenBIM/.agents/worker_tier5_1`. Update progress.md regularly with timestamp (Last visited).

Tasks to Perform:
1. In `server/src/routes/document.routes.ts`:
   - Guard `POST /` (document metadata upload), `POST /upload` (document file upload), and `POST /:id/revise` (revision upload) to require permission gates or role validations. Ensure users with a `VIEWER` role are blocked and returned a `403 Forbidden` response.
   - Guard `PATCH /:id/status` (document status transitions) by verifying that the authenticated user (`req.user.id`) is a member of the project that the document belongs to. Query the `ProjectMember` table to check membership. If they are not a member, return `403`.
2. In `server/src/routes/issue.routes.ts`:
   - Guard `POST /` (issue creation) and `PATCH /:id` (issue updates) by verifying that the authenticated user (`req.user.id`) is a member of the project (`projectId` or `issue.projectId`). If not, return `403`.
3. In `server/src/routes/rfi.routes.ts`:
   - Guard `POST /` (RFI creation) and `PATCH /:id` (RFI updates) by verifying that the authenticated user (`req.user.id`) is a member of the project (`projectId`). If not, return `403`.
4. In `server/src/routes/project.routes.ts`:
   - Trigger a central audit log on project details/coordinate modifications (`PATCH /:id`). Call the appropriate audit logging function or write directly to the `AuditLog` table using Prisma. Ensure it appears in `/api/audit-logs` query.
5. In `client/src/pages/MapPage.tsx`:
   - In the `getCoordinates(lat, lng)` function, clamp the input `lat` and `lng` to the regional bounding box boundaries (latitude in `[8.0, 24.0]`, longitude in `[102.0, 110.0]`) before calculating coordinates to prevent SVG projection overflow.
6. In `e2e/specs.ts`:
   - The new adversarial tests (IDs 53, 54, 55, 56, 57, 58) were written to assert the security flaws (i.e. expecting requests to succeed with 201/200, or audit log to be absent). Update these assertions to expect the new secure behavior:
     - Test 53 (Unauthorized Issue Creation): expect status `403` instead of `201`.
     - Test 54 (Unauthorized RFI Creation): expect status `403` instead of `201`.
     - Test 55 (Viewer uploads metadata): expect status `403` instead of `201`.
     - Test 56 (Viewer revises document): expect status `403` instead of `200`.
     - Test 57 (Cross-Project status manipulation): expect status `403` instead of `200`.
     - Test 58 (Audit coordinate modification logs): assert that the project update log DOES exist (`hasProjectUpdateLog === true`).
7. Run the E2E test suite to verify all changes:
   - Command: `npx tsx e2e/runner.ts`
   - All 58 E2E test cases must pass successfully.

MANDATORY INTEGRITY WARNING:
> DO NOT CHEAT. All implementations must be genuine. DO NOT
> hardcode test results, create dummy/facade implementations, or
> circumvent the intended task. A Forensic Auditor will independently
> verify your work. Integrity violations WILL be detected and your
> work WILL be rejected.

Report back to conversation ID f050667f-eba0-4fee-b50b-474683037b50 when all tests pass successfully, providing file paths and test log outputs.
