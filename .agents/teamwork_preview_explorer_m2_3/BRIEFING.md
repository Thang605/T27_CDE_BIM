# BRIEFING — 2026-05-28T04:31:09+07:00

## Mission
Analyze GIS Map Integration requirements, including database schema, API changes, and frontend Map page options.

## 🔒 My Identity
- Archetype: Explorer
- Roles: Investigator, Reporter
- Working directory: c:\Dropbox\CDE-OpenBIM\.agents\teamwork_preview_explorer_m2_3
- Original parent: 8395a51a-63b3-4617-9fd9-cabc21b4a46d
- Milestone: Milestone 2: GIS Map Integration

## 🔒 Key Constraints
- Read-only investigation — do NOT implement code changes.
- Operating in CODE_ONLY network mode: no downloading packages, check existing libs or design custom SVG/canvas/Leaflet fallback.
- Strictly follow team messaging and handoff protocols.

## Current Parent
- Conversation ID: 8395a51a-63b3-4617-9fd9-cabc21b4a46d
- Updated: 2026-05-28T04:31:09+07:00

## Investigation State
- **Explored paths**:
  - `server/prisma/schema.prisma` — Schema definitions for database models.
  - `server/src/routes/project.routes.ts` — CRUD endpoints for projects.
  - `client/package.json` — Frontend package dependencies.
  - `client/src/App.tsx` — Sidebar layout and routing setup.
  - `client/src/pages/ProjectsPage.tsx` — Project listing and management.
  - `client/src/services/api.ts` — Frontend API client service functions.
- **Key findings**:
  - `Project` schema does not store coordinates yet. Proposed: `latitude Float?` and `longitude Float?`.
  - `PATCH /api/projects/:id` doesn't validate or update coordinates. Proposed: add coordinates parsing & validation logic.
  - `package.json` doesn't contain leaflet. Proposed: Dynamic script injector loader with an offline-resilient interactive SVG outline map of Vietnam.
  - Default centering: Da Nang (`[16.0544, 108.2022]`). Unpositioned projects will be shown in a sidebar with a coordinate assignment option.
- **Unexplored areas**: None. Complete investigation of all request points is done.

## Key Decisions Made
- Standardize the default coordinate to Da Nang (`16.0544`, `108.2022`).
- Build a hybrid React Map component supporting both dynamic Leaflet/OpenStreetMap via CDN (online mode) and a self-contained vector SVG Map of Vietnam (offline/CODE_ONLY mode).
- Group projects with null coordinates under an "Unmapped Projects" category sidebar instead of positioning them at coordinates `[0,0]`.

## Artifact Index
- c:\Dropbox\CDE-OpenBIM\.agents\teamwork_preview_explorer_m2_3\original_prompt.md — Original request prompt log.
- c:\Dropbox\CDE-OpenBIM\.agents\teamwork_preview_explorer_m2_3\BRIEFING.md — My working memory briefing.
- c:\Dropbox\CDE-OpenBIM\.agents\teamwork_preview_explorer_m2_3\handoff.md — GIS Integration analysis report and recommendations.
