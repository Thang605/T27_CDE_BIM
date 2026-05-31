# Scope: E2E Testing Track

## Architecture
- Client: React 19 + TypeScript + Vite. E2E tests will mock and simulate client interactions (WASD, Walk Mode, ViewCube, Markup canvas resizing and merging, coordinate mapping).
- Server: Express + TypeScript + Prisma (SQLite). E2E tests will run API integration tests against the live Express server running on an isolated test port (e.g., 3004).
- Data Flow: Tests will run programmatically, starting the Express server, logging in as various roles, sending API payloads, verifying DB records via Prisma, and running client logic simulations.

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| 1 | E2E Test Suite Design | Create TEST_INFRA.md and design 49 test cases across 4 Tiers | none | DONE |
| 2 | E2E Test Suite Setup & Runner | Set up test directory and runner script that boots the server and handles execution | M1 | DONE |
| 3 | Tier 1 & 2 Implementation | Implement all 40 unit and API tests for Tier 1 and Tier 2 | M2 | DONE |
| 4 | Tier 3 & 4 Implementation | Implement 9 cross-feature and workload integration tests for Tier 3 and Tier 4 | M3 | DONE |
| 5 | Verification & Publishing | Execute all tests, run forensic audits, and generate TEST_READY.md | M4 | DONE |

## Interface Contracts
- The test suite interacts with standard client/server API contracts defined in PROJECT.md:
  - `POST /api/auth/login` (email/password login)
  - `POST /api/projects` (create project)
  - `PATCH /api/projects/:id` (update coordinates)
  - `PATCH /api/documents/:id/status` (transition ISO 19650 status)
