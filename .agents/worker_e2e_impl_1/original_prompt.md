## 2026-05-28T05:03:00Z

You are teamwork_preview_worker.
Your working directory is c:\Dropbox\CDE-OpenBIM\.agents\worker_e2e_impl_1. Create your progress.md and handoff.md there.
Your mission is to design and implement a comprehensive, requirement-driven, opaque-box E2E test suite for the CDE-OpenBIM application under e2e/ at the project root.

You must fulfill these requirements:
1. Analyze c:\Dropbox\CDE-OpenBIM\ORIGINAL_REQUEST.md to identify the 4 features:
   - Feature 1: ISO 19650 Document Management & Approval Workflows
   - Feature 2: GIS Map Integration
   - Feature 3: 3D Viewer Markup Tools
   - Feature 4: First-Person Walk Mode & 3D ViewCube

2. Create c:\Dropbox\CDE-OpenBIM\TEST_INFRA.md based on the template in the instructions, specifying the test philosophy, feature inventory, test runner/harness structure, and real-world scenarios.

3. Implement the E2E test suite under e2e/ (e.g. e2e/specs/ or similar) containing exactly 49 test cases across 4 Tiers:
   - Tier 1: 20 test cases (5 per feature) - Happy paths, basic rendering, and element checks.
   - Tier 2: 20 test cases (5 per feature) - Edge cases, boundary coordinates, validation blocks, role permission enforcement, layout resizing, gimbal locks, input key shields.
   - Tier 3: 4 test cases - Cross-feature combinations (e.g. Walk Mode + Markup Issue viewports, Document Workflow + Map status sync).
   - Tier 4: 5 test cases - Real-world multi-role application workloads (e.g. Collaborative Design Review, Release Milestone, Network disruption / offline markup sync).
   Total: 49 test cases.

4. Establish the E2E test runner/script (e.g. e2e/runner.ts) which runs all tests and returns exit code 0 on success.
   The runner must:
   - Boot the Express server on an isolated port (e.g., 3005) so it doesn't conflict with dev.
   - Use a sandboxed/isolated SQLite database (e.g., server/prisma/e2e-test.db) by setting DATABASE_URL.
   - Automatically run migrations/db push (npx prisma db push) and run the seed script (npx tsx server/prisma/seed.ts) to populate initial users and projects before running tests.
   - Execute the 49 test cases and display clear, detailed pass/fail logs for each test.
   - Gracefully shut down the server, delete the sandbox database, and exit with code 0 on success (or 1 on failure).

5. Run the test suite and verify that the test runner executes successfully. Ensure that the test runner works and returns 0 when all tests pass.

6. Publish c:\Dropbox\CDE-OpenBIM\TEST_READY.md at the project root with the test runner command, expected outcomes, coverage summary, and feature checklist.

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A Forensic Auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

When done, write a detailed handoff.md in your working directory and notify the parent via a message.
