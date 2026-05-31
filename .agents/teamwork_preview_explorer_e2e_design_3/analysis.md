# Analysis — E2E Test Suite Design for CDE-OpenBIM

## Core Findings Summary
This report outlines the architectural design and detailed test specifications for a comprehensive End-to-End (E2E) test suite for CDE-OpenBIM. The proposed solution integrates the verification logic from existing isolated empirical scripts (`server/verify_m1_tests.ts`, `server/verify_m2_tests.ts`, etc.) into a unified Playwright test runner. The E2E suite verifies application features across 4 execution Tiers, comprising exactly 49 test cases covering:
1. **ISO 19650 Document Management & Approval Workflows**
2. **GIS Map Integration**
3. **3D Viewer Markup Tools**
4. **First-Person Walk Mode & 3D ViewCube**

---

## 1. Structure of the Unified E2E Test Runner

To guarantee reliable execution, isolation from local development services, and proper lifecycle management, we propose the following E2E runner structure.

### Key Architectural Characteristics
- **Isolated Testing Ports**: Run the backend Express server on port `4001` and the client Vite preview/dev server on port `4000`.
- **Database Sandboxing**: Instead of mutating development data (`dev.db`), copy the Prisma schema to compile a temporary SQLite database `e2e-test.db` specifically for the test session. Deploy migrations and run seeds dynamically before tests boot.
- **Unified Process Coordination**: Use a node orchestrator script to manage the lifecycle of client and server processes, executing tests tier-by-tier and cleaning up resources upon exit.

### Proposed Directory Layout
All testing infrastructure is contained within the standard testing locations as per layout rules:
```
cde-openbim/
├── e2e/
│   ├── config/
│   │   └── playwright.config.ts       # Playwright browser and test configurations
│   ├── runner.ts                      # Node database migration, server orchestration & cleanup script
│   └── specs/
│       ├── tier1_basic.spec.ts        # Happy path & element visibility tests (20 cases)
│       ├── tier2_advanced.spec.ts     # Edge cases, permission blocks & validation (20 cases)
│       ├── tier3_pairwise.spec.ts     # Inter-feature contract tests (4 cases)
│       └── tier4_workloads.spec.ts    # Multi-role real-world end-to-end workflows (5 cases)
```

### Proposed Runner Script Implementation Sketch (`e2e/runner.ts`)
```typescript
import { execSync, spawn, ChildProcess } from 'child_process';
import path from 'path';
import fs from 'fs';
import waitOn from 'wait-on';

const ROOT_DIR = path.resolve(__dirname, '..');
const TEST_DB_PATH = path.join(ROOT_DIR, 'server', 'prisma', 'e2e-test.db');
let serverProcess: ChildProcess | null = null;
let clientProcess: ChildProcess | null = null;

async function setupDatabase() {
  console.log('📦 Setting up isolated E2E Test Database...');
  
  // Clean up any left-over database files
  if (fs.existsSync(TEST_DB_PATH)) {
    fs.unlinkSync(TEST_DB_PATH);
  }

  // Set environment for database migrations
  const env = {
    ...process.env,
    DATABASE_URL: `file:${TEST_DB_PATH}`,
  };

  // Push schema to isolated database
  console.log('-> Running prisma db push...');
  execSync('npx prisma db push --schema=server/prisma/schema.prisma', {
    cwd: ROOT_DIR,
    env,
    stdio: 'inherit',
  });

  // Run seed script
  console.log('-> Seeding initial users and projects...');
  execSync('npx tsx server/prisma/seed.ts', {
    cwd: ROOT_DIR,
    env,
    stdio: 'inherit',
  });
}

async function bootApplications() {
  console.log('🚀 Booting Server and Client on isolated ports...');

  const serverEnv = {
    ...process.env,
    PORT: '4001',
    DATABASE_URL: `file:${TEST_DB_PATH}`,
    NODE_ENV: 'test',
    DEMO_MODE: 'true',
  };

  // Spin up Backend
  serverProcess = spawn('npx', ['tsx', 'server/src/index.ts'], {
    cwd: ROOT_DIR,
    env: serverEnv,
    shell: true,
  });

  serverProcess.stdout?.on('data', (data) => console.log(`[Server] ${data.toString().trim()}`));
  serverProcess.stderr?.on('data', (data) => console.error(`[Server ERR] ${data.toString().trim()}`));

  // Spin up Client (pointing API requests to port 4001)
  const clientEnv = {
    ...process.env,
    PORT: '4000',
    VITE_API_URL: 'http://localhost:4001',
  };

  clientProcess = spawn('npx', ['vite', 'client', '--port', '4000', '--strictPort'], {
    cwd: ROOT_DIR,
    env: clientEnv,
    shell: true,
  });

  clientProcess.stdout?.on('data', (data) => console.log(`[Client] ${data.toString().trim()}`));
  clientProcess.stderr?.on('data', (data) => console.error(`[Client ERR] ${data.toString().trim()}`));

  // Wait for ports to become active
  console.log('⏳ Waiting for HTTP ports to respond...');
  await waitOn({
    resources: ['http://localhost:4001/api/auth/login', 'http://localhost:4000'],
    timeout: 30000,
  });
  console.log('🎯 Ports are live. Boot complete.');
}

function runPlaywrightTests(): number {
  console.log('🏃 Executing Playwright E2E Test Suites Tier-by-Tier...');
  let hasFailed = false;

  const tiers = [
    { name: 'Tier 1: Basic Features', path: 'e2e/specs/tier1_basic.spec.ts' },
    { name: 'Tier 2: Advanced & Boundaries', path: 'e2e/specs/tier2_advanced.spec.ts' },
    { name: 'Tier 3: Pairwise Interactions', path: 'e2e/specs/tier3_pairwise.spec.ts' },
    { name: 'Tier 4: Workload Scenarios', path: 'e2e/specs/tier4_workloads.spec.ts' },
  ];

  for (const tier of tiers) {
    console.log(`\n=== Running ${tier.name} ===`);
    try {
      execSync(`npx playwright test ${tier.path}`, {
        cwd: ROOT_DIR,
        stdio: 'inherit',
        env: { ...process.env, VITE_API_URL: 'http://localhost:4001' }
      });
      console.log(`✅ ${tier.name} PASSED.`);
    } catch (error) {
      console.error(`❌ ${tier.name} FAILED.`);
      hasFailed = true;
    }
  }

  return hasFailed ? 1 : 0;
}

function cleanup() {
  console.log('🧹 Cleaning up test processes and files...');
  if (serverProcess) {
    serverProcess.kill();
  }
  if (clientProcess) {
    clientProcess.kill();
  }
  if (fs.existsSync(TEST_DB_PATH)) {
    try {
      fs.unlinkSync(TEST_DB_PATH);
      console.log('🗑️ Sandbox database file deleted.');
    } catch (e: any) {
      console.warn(`Could not delete sandbox db: ${e.message}`);
    }
  }
}

async function main() {
  let exitCode = 1;
  try {
    await setupDatabase();
    await bootApplications();
    exitCode = runPlaywrightTests();
  } catch (error) {
    console.error('Fatal execution failure in E2E runner:', error);
    exitCode = 1;
  } finally {
    cleanup();
    process.exit(exitCode);
  }
}

main();
```

---

## 2. Comprehensive List of 49 E2E Test Cases

We structure the 49 test cases into four tiers. The features targeted are:
- **Feature A**: ISO 19650 Document Management & Approval Workflows
- **Feature B**: GIS Map Integration
- **Feature C**: 3D Viewer Markup Tools
- **Feature D**: First-Person Walk Mode & 3D ViewCube

---

### Tier 1: Basic Feature Validation (20 Tests — 5 per feature)

#### Feature A (ISO 19650 Document Workflows)
1. **Happy Path Upload to WIP**: Verify that an `ENGINEER` can upload a document. Check that the document is successfully added to the `WIP` tab and saved with `WIP` status in the DB.
2. **Transition WIP to PENDING**: Submit a `WIP` document for review. Verify the UI updates to show the document under the `PENDING` tab and its status switches to `PENDING` in the database.
3. **BIM Manager Approval (PENDING -> APPROVED)**: Log in as a `BIM_MANAGER`. Locate a `PENDING` document and approve it. Verify its status changes to `APPROVED` and it transitions to the `Shared` tab/folder.
4. **BIM Manager Publication (APPROVED -> PUBLISHED)**: Select an `APPROVED` document and publish it. Verify it transitions to the `PUBLISHED` status and appears under the `Published` folder view.
5. **Document Archival**: Select a `PUBLISHED` document and archive it. Verify the status updates to `ARCHIVED` and it appears under the `Archived` folder.

#### Feature B (GIS Map Integration)
6. **GIS Map Rendering**: Open the Map/GIS tab. Assert that the container (Leaflet or similar) loads successfully and does not display errors.
7. **Coordinate Load & Marker Placement**: Query projects from DB. Verify that markers populate on the map coordinate points matching database entries.
8. **Marker Popups / Details Pane**: Click a project marker on the map. Verify a popup reveals correct details: project code, name, and a link pointing to the project viewer.
9. **Project Settings Coordinates Update**: Log in as `ADMIN`. Edit a project's coordinates in the settings form (e.g., latitude: `16.0544`, longitude: `108.2022`). Submit and check database update.
10. **Updated Marker Position Sync**: Navigate to the Map page after updating project coordinates in settings. Assert that the marker is placed at the newly configured latitude/longitude coordinates.

#### Feature C (3D Viewer Markup Tools)
11. **Annotation Toolbar Rendering**: Open a model in the 3D Viewer. Verify that the annotation toolbar mounts on the viewport with all drawing controls (Arrow, Rectangle, Circle, Text, Freehand, Cloud).
12. **Freehand Draw Mode**: Toggle the Freehand tool. Drag the mouse on the Canvas overlay and verify that line vectors are drawn on the canvas screen.
13. **Shape Tool Annotations**: Toggle the Circle tool. Draw on the overlay. Toggle the Text tool and type. Verify text overlays at click coordinate.
14. **Overlay History & Clearing**: Draw multiple annotations on the canvas overlay. Verify a clear button triggers canvas clearing, removing all annotations from the screen.
15. **Composite Screenshot Exporter**: Draw annotations on the canvas. Trigger the screenshot merge function. Verify that the result is a base64 string combining WebGL frame buffer and 2D canvas drawings.

#### Feature D (First-Person Walk Mode & 3D ViewCube)
16. **First-Person Walk Toggle**: Click the "Walk Mode" button in the Viewer toolbar. Verify that the camera mode flips from standard Orbit mode to First Person.
17. **Keyboard WASD Movement**: In Walk Mode, simulate pressing `W` (forward) and `S` (backward) keys. Verify that camera coordinates change proportionally to speed.
18. **Elevation Controls (Q/E)**: In Walk Mode, simulate pressing `E` (elevation up) and `Q` (elevation down). Verify that the camera translation y-axis/z-axis value adapts.
19. **ViewCube Widget Mounting**: Load the 3D Viewer. Verify that the 3D ViewCube is visible in a corner of the screen and aligns its CSS rotation with the Three.js camera.
20. **ViewCube Orthographic Alignments**: Click the "Front" face of the ViewCube. Verify that camera coordinates instantly transition to align orthographically along the Front camera vector.

---

### Tier 2: Edge Cases, Permissions, & Adversarial Inputs (20 Tests — 5 per feature)

#### Feature A (ISO 19650 Document Workflows)
21. **Rejecting a PENDING Document**: BIM Manager rejects a PENDING document. Verify status becomes `REJECTED` and the rejection reason is saved and visible in the document timeline.
22. **Role-Based Permission Enforcement**: Log in as a `VIEWER` or `ENGINEER`. Attempt to call the status transition API `PATCH /api/documents/:id/status` to change a document status to APPROVED or PUBLISHED. Verify that a `403 Forbidden` response is returned.
23. **Invalid Workflow Transition Rejection**: Attempt to bypass the workflow state machine by patching a `WIP` document directly to `APPROVED` or `PUBLISHED`. Verify that the server rejects this with a `400 Bad Request` block.
24. **Multi-version Revision Independence**: Upload a new version of an `APPROVED` document. Verify that the new version defaults back to `WIP` status and does not automatically inherit the prior version's approved status.
25. **Tab Filter Segment Isolation**: Navigate documents by tab view. Verify that the WIP tab only displays WIP/REJECTED files, Shared tab only displays APPROVED files, Published tab only displays PUBLISHED, and Archived tab only displays ARCHIVED.

#### Feature B (GIS Map Integration)
26. **Adversarial Coordinates Max Limits**: Admin edits project coordinates with values exceeding limits (e.g., latitude: `90.0001`, longitude: `180.0001`). Verify the backend returns `400 Bad Request`.
27. **Adversarial Coordinates Min Limits**: Admin edits coordinates with values below limits (e.g., latitude: `-90.0001`, longitude: `-180.0001`). Verify the backend returns `400 Bad Request`.
28. **Coordinates Type Sanitization**: Attempt to post invalid types to the coordinates update API (e.g., string `"abc"`, boolean `true`, empty array `[]`). Verify Zod schemas reject the updates with `400 Bad Request`.
29. **Admin-only Coordinate Modification**: Log in as `ENGINEER` or `VIEWER`. Attempt to patch project coordinates via `PATCH /api/projects/:id`. Verify response is `403 Forbidden`.
30. **Map Search & Filter Query**: Type a specific project name in the search bar on the Map page. Verify that only matching project markers are visible, and mismatched markers are filtered out.

#### Feature C (3D Viewer Markup Tools)
31. **Drift-Free Canvas Resizing**: Draw a circle on the canvas centered around an object. Resize the viewport container. Verify coordinates scale using normalized logic, maintaining annotation placement relative to the 3D model.
32. **High-DPI Retina Scaling**: Simulate `window.devicePixelRatio = 2.0`. Verify that the backing store canvas width/height are set to double the CSS dimensions to prevent blurred line rendering.
33. **WebGL Screenshot Buffer Persistence**: Capture a screenshot when the viewer has been idle. Verify that the screenshot includes model geometry instead of being blank, by ensuring `renderer.render()` is called immediately before capturing the frame buffer.
34. **High-Load Markup Rendering Stability**: Generate and draw 500+ freehand vectors and circle overlays on the markup canvas. Resize the window and confirm there are no memory leaks or UI freezes.
35. **BCF Viewport Metadata Restoration**: Create a markup, and save it. Verify that the camera position, target vector, and zoom parameters are saved in the DB, allowing other users to load the issue and restore the viewpoint.

#### Feature D (First-Person Walk Mode & 3D ViewCube)
36. **Walk Mode Input Shield**: Focus a text area or input field. Press WASD keys. Verify that camera position does not change (movement keys are ignored during typing).
37. **Walk vs Sprint Speed Scaling**: Simulate walking (W key) versus sprinting (W + Shift keys). Verify that the camera position delta changes by exactly a `2.5x` multiplier.
38. **ViewCube Collinear Singularity Offset**: Click the "Top" or "Bottom" face of the ViewCube. Verify that camera coordinates apply a slight Z-axis offset (e.g. `±0.001`) to avoid gimbal lock singularity crashes.
39. **Mouse Drag Pitch Rotation Boundaries**: Simulate mouse looking up and down. Verify that camera polar rotations are clamped to prevent the viewport from flipping upside down.
40. **Stuck Key State Cleaning on Focus Loss**: Hold `W` key to walk, and trigger window blur. Verify that all key states are reset to prevent the camera from moving indefinitely.

---

### Tier 3: Pairwise Cross-Feature Interactions (4 Tests)

41. **Walk Mode + Markup Tools Integration (Issue Viewport Restoration)**:
    - *Scenario*: Log in as a BIM Manager, toggle Walk Mode, walk to an interior coordinates location, rotate camera, and draw a Cloud annotation around a pipeline. Trigger "Create Issue". Log in as an Engineer, open the newly created issue, click its thumbnail preview, and verify the camera restores to the walk coordinates and overlays the markup correctly.
42. **Document Workflow + Map Sync Integration**:
    - *Scenario*: Approve a document under the WIP tab to transition it to `APPROVED` (Shared). Navigate to the Map page, click the project marker, and verify that the updated project status metadata reflects the change and enables the project viewer links.
43. **GIS Coordinates Config + Large Local Origin Offset Mapping**:
    - *Scenario*: Set project coordinates on the Map settings page. Open the 3D Viewer for the project. Verify that the Three.js viewport successfully maps camera click selections to real-world GIS space coordinates by correctly accounting for large coordinate offsets (e.g., VN-2000 projections).
44. **Markup Toolbar + Document Rejection Timeline**:
    - *Scenario*: BIM Manager opens a PDF document, draws a Text markup "Re-route conduit", and rejects the document. The Engineer logs in, opens the Rejected document folder, opens the file, and confirms the markup is loaded onto the canvas screen.

---

### Tier 4: Real-World Workload Scenarios (5 Tests)

45. **Collaborative Design Review and Issue Lifecycle**:
    - *Workflow*:
      1. Engineer uploads a new IFC model version (status = `WIP`).
      2. Engineer submits the model for review (status = `PENDING`).
      3. BIM Manager logs in, opens the ViewerPage.
      4. BIM Manager snaps camera to the "Right" side view using the ViewCube, then switches to Walk Mode to walk down the hallway.
      5. Finding a structural clash, the manager draws a Cloud markup and types "Ventilation clash", taking a screenshot.
      6. Manager creates an Issue, which saves the BCF camera vectors and screenshot.
      7. Manager rejects the document with comments.
      8. Engineer opens the Rejected folder, clicks the issue, views the camera perspective, fixes the design, uploads a new version, and restarts review.
46. **ISO 19650 Quality Assurance Milestone Release Phase**:
    - *Workflow*:
      1. Lead Engineer uploads 5 discipline models (ARCH, STR, MEP, HVAC, SITE) as WIP.
      2. Engineer submits all 5 models to PENDING review.
      3. BIM Manager approves 4 models (status changes to APPROVED/Shared) and rejects 1 model (MEP) with comments.
      4. BIM Manager publishes the 4 approved models (status changes to PUBLISHED).
      5. Admin verifies the 4 published models on the Map page, and checks that public download links are now active.
47. **Project Coordinate Setup & GIS Dashboard Deployment**:
    - *Workflow*:
      1. Admin creates a new project "Binh Dinh Highway".
      2. Admin opens project settings and inputs out-of-bounds coordinates (latitude `95.0`, longitude `190.0`), asserting validation blocks the save.
      3. Admin inputs correct coordinates (latitude `13.7667`, longitude `109.2333`) and saves.
      4. Engineer uploads land survey drawings to WIP, and submits to PENDING.
      5. BIM Manager logs in, opens the GIS Map page, searches for "Binh Dinh", clicks the marker, and clicks the documents link on the popup to view the files.
48. **Network Disruption and Offline Annotation Cache Recovery**:
    - *Workflow*:
      1. Engineer opens a massive IFC model in the viewer.
      2. Switches to Walk Mode, walks deep inside the structure, and draws several markup shapes.
      3. Simulate network disconnection (using Playwright network throttling offline mode).
      4. Engineer continues drawing annotations. Verify the system buffers/caches the drawings JSON locally.
      5. Reconnect network. User saves the issue. Confirm the buffered markup syncs to the server successfully.
49. **BIM Manager Regulatory Archive Workflow**:
    - *Workflow*:
      1. BIM Manager reviews older project documents in the PUBLISHED folder.
      2. Transitions outdated revision documents to ARCHIVED.
      3. System moves the files to the Archived tab/folder, restricts permissions so only Admin can view/download.
      4. Verifies audit log records the transition, uploader ID, archiver ID, timestamp, and previous revision tags.

---

## 3. Evidence Chain & Traceability Matrix

Every test case and design decision in this report is mapped to exact files and lines in the codebase:

| Resource Element | Code Location Reference | Evidence & Logic |
|---|---|---|
| Document Statuses | `server/prisma/schema.prisma:152-159` | Defines the `WIP`, `PENDING`, `APPROVED`, `PUBLISHED`, `REJECTED`, `ARCHIVED` status enums. |
| Role permissions | `server/verify_m1_tests.ts:269-451` | Demonstrates that ENGINEER/VIEWER cannot approve/publish, while ADMIN/BIM_MANAGER can change statuses. |
| Coordinates limit validation | `server/verify_m2_tests.ts:251-277` | Confirms database/API constraints rejecting lat/long boundaries. |
| Coordinate mappings | `server/verify_m3_tests.ts:27-81` | BCF mapping vectors calculations using Three.js layout offsets. |
| Canvas resize drift | `server/verify_m3_tests.ts:87-122` & `client/src/verify_resize_drift.cjs` | Simulates canvas coordinate scaling via normalized mappings on container resize. |
| WebGL buffer | `client/src/verify_screenshot_buffer.cjs:7-31` | Shows that the browser clears backbuffer, requiring render before screenshot capture. |
| Input field key shielding | `server/verify_m4_tests.ts:42-50` | Blocks keyboard WASD capturing when typing in input/textarea/contenteditable elements. |
| ViewCube Transform Negation | `server/verify_m4_tests.ts:115-124` & `client/src/verify_milestone4.cjs:68-73` | Details the negation of indexes 1, 4, 6, and 9 for converting Y-up Three.js matrix coordinates to Y-down CSS 3D space. |
| Gimbal lock offsets | `server/verify_m4_tests.ts:142-184` | Adding `±0.001` offset to collinear top/bottom view camera targets to prevent camera vector division by zero crashes. |
| Walk speed sprint scaling | `server/verify_m4_tests.ts:89-91` & `client/src/tests/viewer.test.ts:205-210` | 2.5x speed multiplier integration for shift modifier walking. |
