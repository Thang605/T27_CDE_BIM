# Scope: Tier 5 Adversarial Coverage Hardening

## Architecture
- **Client**: React 19 + TypeScript + Vite. 3D Viewer uses Three.js + @thatopen/components.
- **Server**: Express + TypeScript + Prisma (SQLite).
- **Data Flow**: REST API endpoints for document, project, issue, and walking state updates.
- **Testing**: End-to-End opaque-box tests run on port 3005 via a sandboxed SQLite DB.

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| 1 | Adversarial Gap Analysis | Spawn 2 Challengers to analyze source code and existing tests to identify coverage gaps (coordinate boundaries, input validation, camera gimbal locks, keyboard focus shielding, status transitions) and generate adversarial test cases. | none | DONE |
| 2 | Implementation & Fixes | Spawn Worker to integrate adversarial tests, resolve bugs/loopholes in client/server code, and ensure all tests pass. | M1 | DONE |
| 3 | Review & Forensic Audit | Spawn 2 Reviewers to verify correctness, and 1 Forensic Auditor to verify code integrity and issue a CLEAN verdict. | M2 | DONE |

## Interface Contracts
### Client ↔ Server Document Status Transition
- `PATCH /api/documents/:id/status`
- Payload: `{ status: 'APPROVED' | 'REJECTED' | 'PUBLISHED', reason?: string }`
- Response: Updated document object

### Client ↔ Server Project Coordinates
- `PATCH /api/projects/:id`
- Payload: `{ latitude?: number, longitude?: number }`
- Response: Updated project object
- Constraints: Latitude in `[-90, 90]`, Longitude in `[-180, 180]`.
