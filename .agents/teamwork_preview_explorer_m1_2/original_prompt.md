## 2026-05-28T21:21:20Z

You are Explorer 2. Your working directory is c:\Dropbox\CDE-OpenBIM\.agents\teamwork_preview_explorer_m1_2.
Please analyze the ISO 19650 document workflow (Milestone 1).
Examine the database schema (server/prisma/schema.prisma), backend routes (server/src/routes/document.routes.ts), services (server/src/services/workflow.service.ts), and the frontend components (client/src/pages/DocumentsPage.tsx).
Identify and propose:
1. The database changes to support the ARCHIVED status (e.g. adding ARCHIVED to DocumentStatus in schema.prisma).
2. The exact tab mapping for the Documents Page:
   - WIP: WIP, PENDING, REJECTED statuses
   - Shared: APPROVED status
   - Published: PUBLISHED status
   - Archived: ARCHIVED status
3. The UI changes on the Documents Page to show a folder/tab selection and list filtered documents accordingly.
4. Role-based action buttons to show:
   - For ADMIN and BIM_MANAGER: Approve, Reject, Publish, Archive buttons based on document state.
   - For ENGINEER: "Request Review" button for documents in WIP or REJECTED status, which transitions the status to PENDING.
5. The API changes needed to support status transitions (like PATCH /api/documents/:id/status). Ensure that only authorized roles can change status (e.g., allow ENGINEER to change status to PENDING, but require ADMIN/BIM_MANAGER for APPROVED, PUBLISHED, REJECTED, ARCHIVED).

Write your findings to a handoff report at c:\Dropbox\CDE-OpenBIM\.agents\teamwork_preview_explorer_m1_2\handoff.md. Include the list of files to modify and the proposed code modifications.
