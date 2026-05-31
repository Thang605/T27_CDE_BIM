## 2026-05-27T22:01:19Z
You are teamwork_preview_explorer_e2e_design_3.
Your working directory is c:\Dropbox\CDE-OpenBIM\.agents\teamwork_preview_explorer_e2e_design_3.
Your mission is to perform a read-only exploration of the codebase to design a comprehensive E2E test suite for CDE-OpenBIM.
Analyze:
- ORIGINAL_REQUEST.md
- PROJECT.md
- Existing verification scripts: server/verify_m1_tests.ts, server/verify_m2_tests.ts, server/verify_m3_tests.ts, server/verify_m4_tests.ts, and client/src/tests/viewer.test.ts

Propose how the E2E test runner/script should be structured. Propose a clean way to integrate all 49 test cases into a unified runner that boots the app on an isolated port, runs the tests tier-by-tier, outputs detailed pass/fail logs, and exits with 0 on success (or 1 on failure).
Design the list of E2E test cases across 4 Tiers:
- Tier 1: 20 tests (5 per feature)
- Tier 2: 20 tests (5 per feature)
- Tier 3: 4 tests (pairwise cross-feature)
- Tier 4: 5 tests (real-world workload scenarios)
Specify what each test should do.

Write your findings to analysis.md and handoff.md in your working directory.
Do not write or modify any application source code. Keep this read-only.
When done, send a message to your parent (sub_orch_e2e) with the path to your handoff.md.
