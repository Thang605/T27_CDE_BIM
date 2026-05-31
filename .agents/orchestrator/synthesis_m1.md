# Synthesis Report: ISO 19650 Document Workflow (Milestone 1)

## Consensus
All three Explorer subagents agree on the required changes:
1. **Prisma Schema**: Add `ARCHIVED` status to the `DocumentStatus` enum in `server/prisma/schema.prisma`. Run migrations and generate the prisma client.
2. **Workflow Service**:
   - Update `submitForReview` in `server/src/services/workflow.service.ts` to allow transition to `PENDING` from both `WIP` and `REJECTED`.
   - Implement `archiveDocument(documentId, userId)` to transition documents to `ARCHIVED` from `APPROVED` or `PUBLISHED` states, restricting to `ADMIN` and `BIM_MANAGER` roles.
3. **Backend Routes**:
   - In `server/src/routes/document.routes.ts`, remove the route-level `requirePermission('document:approve')` middleware from `PATCH /api/documents/:id/status`.
   - Check permissions dynamically inside the handler:
     - `status === 'PENDING'`: Allow `ENGINEER`, `BIM_MANAGER`, `ADMIN`.
     - Other statuses (`APPROVED`, `REJECTED`, `PUBLISHED`, `ARCHIVED`): Require `document:approve` permission (Admin/BIM Manager).
   - In case of `ARCHIVED`, invoke `workflowService.archiveDocument` and log the audit log action using `auditService.logAction` or direct entry.
4. **Frontend UI (client/src/pages/DocumentsPage.tsx)**:
   - Map four CDE folder tabs:
     - **WIP Tab**: `WIP`, `PENDING`, `REJECTED`
     - **Shared Tab**: `APPROVED`
     - **Published Tab**: `PUBLISHED`
     - **Archived Tab**: `ARCHIVED`
   - Implement `activeTab` selection buttons at the top of the Document management view.
   - Filter the documents list based on matching statuses.
   - Restrict row-level and detail drawer action buttons conditionally based on the current user's role:
     - Admin/BIM Manager: Approve, Reject, Publish, Archive.
     - Engineer: Request Review (only visible for `WIP` or `REJECTED` documents).
5. **CSS styling**: Add `.badge-archived` and `--status-archived` variables to `client/src/index.css`.

## Resolved Conflicts / Fine-tuning
- **Archiving Source State**: Explorer 3 suggested allowing archiving only from `APPROVED` or `PUBLISHED`. Since under ISO 19650, work-in-progress (WIP) files that are rejected or undergoing review should not go straight to archived without first being shared/published, we adopt the constraint that only `APPROVED` (Shared) or `PUBLISHED` files can transition to `ARCHIVED` (or we can support archiving from any state for flexibility, but enforcing the role checks is the key requirement. Let's design the service to allow archiving from `APPROVED` and `PUBLISHED` for strict ISO 19650 flow, but check role).
- **Audit Logging**: Explorer 1/2 suggested `auditService.logDocumentArchive`. Let's verify if `auditService` in the backend already has it or if we can write a helper. We can check `server/src/services/audit.service.ts` to see how other actions are logged.

## Implementation Plan
We will dispatch a `teamwork_preview_worker` subagent to apply these file modifications, run builds and verify basic functionality.
