# Project: CDE-OpenBIM Premium Features

## Architecture
- Client: React 19 + TypeScript + Vite. 3D Viewer uses Three.js + @thatopen/components.
- Server: Express + TypeScript + Prisma (SQLite).
- Data Flow: REST API endpoints communication.
- Shared interfaces: ISO 19650 document statuses (WIP, PENDING, APPROVED, PUBLISHED, REJECTED).

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| 1 | ISO 19650 Document Workflow | organizzation of WIP/Shared/Published/Archived tabs and transition actions for Admin/BIM Manager | none | DONE |
| 2 | GIS Map Integration | Mapping project coords in DB and showing markers on interactive Map page | M1 | DONE |
| 3 | 3D Viewer Markup Tools | Add annotation toolbar (Arrow, Rectangle, Circle, Text, Freehand, Cloud) and export overlay with issue | M1 | DONE |
| 4 | First-Person Walk Mode & 3D ViewCube | Implement WASD controls and orienting camera using ViewCube helper | M3 | DONE |
| 5 | E2E Testing & Final Verification | Pass E2E test suite (Tiers 1-4) and adversarial white-box testing | M4 | DONE |

## Interface Contracts
### Client ↔ Server Document Status Transition
- `PATCH /api/documents/:id/status`
- Payload: `{ status: 'APPROVED' | 'REJECTED' | 'PUBLISHED', reason?: string }`
- Response: Updated document object

### Client ↔ Server Project Coordinates
- `PATCH /api/projects/:id`
- Payload: `{ latitude?: number, longitude?: number }`
- Response: Updated project object

## Code Layout
- Client Pages: client/src/pages/
- Client Components: client/src/components/
- Client Services: client/src/services/
- Server Routes: server/src/routes/
- Server Services: server/src/services/
