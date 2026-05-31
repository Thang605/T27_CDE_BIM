## 2026-05-27T21:22:50Z
You are the Worker for Milestone 1: ISO 19650 Document Workflow. Your task is to implement the changes detailed below in the workspace c:\Dropbox\CDE-OpenBIM.

Please perform the following steps:
1. Mark Milestone 1 status as IN_PROGRESS in c:\Dropbox\CDE-OpenBIM\PROJECT.md.
2. Update the database schema (server/prisma/schema.prisma) to add ARCHIVED status to the DocumentStatus enum.
3. Run the database migration using `npx prisma migrate dev --name add_archived_status` or `npx prisma db push` to apply this change to the SQLite database.
4. Modify the backend service:
   - c:\Dropbox\CDE-OpenBIM\server\src\services\workflow.service.ts: Update submitForReview to accept WIP or REJECTED status, and implement archiveDocument(documentId, userId) to archive APPROVED or PUBLISHED documents (validating that the user has BIM_MANAGER or ADMIN role).
5. Modify the backend routes:
   - c:\Dropbox\CDE-OpenBIM\server\src\routes\document.routes.ts: Remove the route-level `requirePermission('document:approve')` from `PATCH /api/documents/:id/status`. Perform dynamic permission check in the controller: check that ENGINEER can only change status to PENDING. Call the appropriate workflow service functions and verify audit logging handles ARCHIVED.
6. Modify the frontend:
   - c:\Dropbox\CDE-OpenBIM\client\src\pages\DocumentsPage.tsx: Add folder-like tabs (WIP: WIP, PENDING, REJECTED; Shared: APPROVED; Published: PUBLISHED; Archived: ARCHIVED), display the document count in each tab, and filter the table. Display action buttons conditionally by user role (fetched from localStorage 'user' role: ADMIN, BIM_MANAGER, ENGINEER). Let ENGINEER request review, and ADMIN/BIM_MANAGER approve, reject, publish, archive.
   - c:\Dropbox\CDE-OpenBIM\client\src\index.css: Add CSS variables and badge styling for ARCHIVED status.
7. Run the client and server builds (e.g. `npm run build` at project root or client/server subfolders) to ensure there are no compilation or type errors.
8. Mark Milestone 1 status as DONE in c:\Dropbox\CDE-OpenBIM\PROJECT.md.
9. Write your handoff report to c:\Dropbox\CDE-OpenBIM\.agents\implementer_m1\handoff.md detailing the files modified, migrations run, build output, and how you verified your changes.

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A Forensic Auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.
