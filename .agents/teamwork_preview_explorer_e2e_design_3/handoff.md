# Handoff Report — E2E Test Suite Design

## 1. Observation
We observed the following relevant files and structures in the workspace:
- **`ORIGINAL_REQUEST.md`**: Outlines features including:
  - R1: 3D Viewer Markup Tools (Arrow, Rectangle, Circle, Text, Freehand, Cloud).
  - R2: First-Person Walk Mode and 3D ViewCube.
  - R3: ISO 19650 Document Management (WIP, Shared, Published, Archived).
  - R4: GIS Map Integration.
- **`PROJECT.md`**: Maps these requirements to Milestones M1 through M5.
- **`server/prisma/schema.prisma`**:
  - `UserRole` enum defines: `ADMIN`, `BIM_MANAGER`, `ENGINEER`, `VIEWER` (lines 17-22).
  - `DocumentStatus` enum defines: `WIP`, `PENDING`, `APPROVED`, `PUBLISHED`, `REJECTED`, `ARCHIVED` (lines 152-159).
  - `Project` model contains `latitude` and `longitude` fields (lines 83-84).
- **`server/verify_m1_tests.ts`**:
  - Sets up server on isolated port 3002 (line 10).
  - Verifies document role authorization transitions (lines 269-451).
- **`server/verify_m2_tests.ts`**:
  - Sets up server on isolated port 3003 (line 10).
  - Verifies project latitude/longitude coordinates constraints (lines 251-314).
- **`server/verify_m3_tests.ts`** & **`client/src/verify_resize_drift.cjs`**:
  - Implements logic for coordinate maps mapping (lines 27-81).
  - Simulates viewport resizing container scaling to prevent visual drift (lines 87-122).
  - WebGL screenshot buffer persistence tests (lines 126-151).
- **`server/verify_m4_tests.ts`** & **`client/src/verify_milestone4.cjs`**:
  - Verifies keyboard input shielding to block walk mode keys (lines 42-50).
  - ViewCube inverse camera transform negation (lines 115-124).
  - Gimbal lock avoidance offsets (`±0.001`) for top/bottom cameras (lines 142-184).
  - Sprint speed multipliers (2.5x walk speed) (lines 89-91).

---

## 2. Logic Chain
1. **Runner Structure**: The existing verification tests spawn isolated express apps on hardcoded ports (e.g. 3002, 3003). To unify them without port collision or developer-db pollution, we must run the entire app (Client + Server) on isolated ports (`4000` / `4001`) and run migrations against a separate Sandbox SQLite database file (`e2e-test.db`).
2. **Feature Grouping**: The requirements map perfectly into 4 core features:
   - Feature A: ISO 19650 Document Management & Approval Workflows
   - Feature B: GIS Map Integration
   - Feature C: 3D Viewer Markup Tools
   - Feature D: First-Person Walk Mode & 3D ViewCube
3. **Tier Division**:
   - *Tier 1* validates simple success paths and DOM element rendering (5 tests per feature = 20 tests).
   - *Tier 2* tests boundary values, invalid input types (e.g., Zod preprocess validation checks), role-based endpoint permissions, and math alignment checks like resizing, gimbal lock, and typing shields (5 tests per feature = 20 tests).
   - *Tier 3* validates cross-feature integrations such as walking to an issue spot, drawing markup, saving viewport, and restoring (4 tests).
   - *Tier 4* walks through realistic user workflows from creation/upload to review, rejection, resolution, coordinate verification, offline caching, and archiving (5 tests).
   - *Total*: 20 (Tier 1) + 20 (Tier 2) + 4 (Tier 3) + 5 (Tier 4) = **49 test cases**.

---

## 3. Caveats
- **Visual Testing**: The Three.js WebGL canvas visual rendering depends on headless browser WebGL support. When executing these tests, the CI/CD environment must run Playwright using custom launch flags `--use-gl=angle` or `--use-gl=swiftshader` if hardware acceleration is absent.
- **Prisma Seed file location**: The database setup assumes `server/prisma/seed.ts` is available to execute. If the seed logic changes, the setup phase of the runner must adjust parameters accordingly.

---

## 4. Conclusion
We designed a unified, sandboxed E2E testing framework structure and defined a strict set of 49 test cases divided across 4 tiers. This is fully documented in `analysis.md` in the working directory. The proposed design is actionable and can be implemented directly by an implementer agent.

---

## 5. Verification Method
To verify this report:
1. View the main findings and structure details in the analysis file:
   `c:\Dropbox\CDE-OpenBIM\.agents\teamwork_preview_explorer_e2e_design_3\analysis.md`
2. Confirm the 49 test cases listed align precisely with the 4 milestones in `PROJECT.md` and coordinates restrictions in `server/prisma/schema.prisma`.
