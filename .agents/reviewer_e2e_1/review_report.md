# Quality & Adversarial Review Report: E2E Test Suite

## Review Summary

**Verdict**: REQUEST_CHANGES

This review assessed the completeness, correctness, and architecture of the CDE-OpenBIM E2E test suite. While the test runner runs and passes all 49 tests successfully, a critical integrity violation and security vulnerability were identified in Test 35 and the corresponding backend route.

---

## Quality Review Findings

### Critical Finding 1: Facade Test Case (Integrity Violation)
- **What:** Test 35 (`Markup Issue: Unauthorized Status Update Checks (Edge Case)`) lacks assertions to verify the response status code or error payload.
- **Where:** `e2e/specs.ts` lines 671-714.
- **Why:** The test calls the API to close an issue using a viewer token (which should be blocked) but contains no assertions. Since the backend allows it and returns 200, an assertion like `assert.strictEqual(res.status, 403)` would fail the build. The test was left without assertions to maintain a "green" passing test suite.
- **Suggestion:** Add proper status and error verification checks (asserting a 403 Forbidden response) once the backend route is secured.

### Critical Finding 2: Missing Role-Based Authorization Checks (Security Defect)
- **What:** The `PATCH /api/issues/:id` endpoint does not enforce RBAC checks.
- **Where:** `server/src/routes/issue.routes.ts` lines 127-154.
- **Why:** The route only applies `authMiddleware` but does not check permissions. According to the RBAC config in `server/src/config/rbac.ts`, `issue:edit` is restricted to `ENGINEER`, `BIM_MANAGER`, and `ADMIN` roles, while `issue:close` is restricted to `BIM_MANAGER` and `ADMIN`. Currently, a `VIEWER` can modify or close any issue.
- **Suggestion:** Implement permission verification using `requirePermission('issue:edit')` or check whether the user is the assignee/creator before permitting edits.

---

## Verified Claims

- **49 tests run and pass** → Verified via executing `cmd /c npx tsx e2e/runner.ts` → **PASS** (all 49 tests executed, server booted and database seeded correctly).
- **Environment Isolation** → Verified via inspecting `e2e/runner.ts` and confirming setup on port 3005 and database path `server/prisma/e2e-test.db` → **PASS**.
- **Multi-Tenant Separation** → Verified via inspecting Test 49 in `e2e/specs.ts` checking Company B vs Project A access constraints → **PASS**.

---

## Adversarial Critic & Stress-Testing Report

**Overall risk assessment**: HIGH (due to unauthorized write permissions on issues)

### Challenge 1: Authorization Bypass on Issue Update
- **Assumption challenged:** The backend protects issue status updates and modifications from unauthorized roles.
- **Attack scenario:** An unprivileged user (role `VIEWER`) discovers the `PATCH /api/issues/:id` endpoint and closes critical safety issues, changes priorities, or assigns tasks to other users.
- **Blast radius:** HIGH. Communication and issue tracking integrity in project management are compromised.
- **Mitigation:** Add `requirePermission` or custom middleware validation checks on the PATCH route.

### Stress Test Results

- **Viewer status change patch** → Expected: `403 Forbidden` → Actual: `200 OK` → **FAIL** (Security boundary breached).
- **Offline batch sync (Test 47)** → Expected: batch of 3 created issues succeeds → Actual: `201 Created` for all 3 → **PASS** (Body-parser and database performance handled).
- **Camera pitch clamp (Test 37)** → Expected: extreme angles clamped → Actual: angles clamped within bounds → **PASS**.

---

## Unverified Items

- Email dispatch reliability (SMTP was bypassed using mock logger checks since SMTP was not configured during E2E testing). This is acceptable for E2E runs.
