# Handoff Report — Challenger 2 (Doc Transitions & Markups)

## 1. Observation

During white-box security auditing of CDE-OpenBIM codebase, the following files and lines were analyzed:
* **`server/src/routes/document.routes.ts`**:
  * Line 96: `documentRouter.post('/', async (req: AuthRequest, res) => {`
  * Line 153: `documentRouter.post('/upload', upload.single('file'), async (req: AuthRequest, res) => {`
  * Line 349: `documentRouter.post('/:id/revise', async (req: AuthRequest, res) => {`
  * Line 285: `documentRouter.patch('/:id/status', async (req: AuthRequest, res) => {`
* **`server/src/services/workflow.service.ts`**:
  * Line 84: `async rejectDocument(documentId: string, approverId: string, reason: string) {`
* **`server/src/routes/issue.routes.ts`**:
  * Line 119: `const updateIssueSchema = z.object({ ... })`
* **`server/src/services/audit.service.ts`**:
  * Line 40: `async logDocumentUpload(userId: string, docId: string, nameCode: string, ip?: string)`
  * Line 64: `async logIssueUpdate(userId: string, issueId: string, changes: Record<string, any>, ip?: string)`
* **`server/src/index.ts`**:
  * Line 40: `app.use(express.json({ limit: '50mb' }));`
* **`client/src/pages/MapPage.tsx`**:
  * Line 38: `const getCoordinates = (lat: number, lng: number) => { ... }`
* **`e2e/runner.ts` and `e2e/specs.ts`**:
  * Active E2E tests 50 to 58 executing adversarial verification vectors.

We ran the E2E runner locally using `cmd.exe /c "npx tsx e2e/runner.ts"`, which returned:
```
[Runner] 📊 E2E Test Execution Summary:
   - TOTAL:  58
   - PASSED: 58
   - FAILED: 0
============================================================
[Runner] 🎉 All E2E tests passed successfully!
```

---

## 2. Logic Chain

1. **Authorization Bypasses**:
   * The routes `/api/documents`, `/api/documents/upload`, and `/api/documents/:id/revise` only utilize `authMiddleware`. Because they lack permission checks like `requirePermission('document:upload')`, a user registered with the read-only `VIEWER` role can bypass UI elements to write document metadata, upload physical IFC models, and create new revisions that reset status back to `WIP`.
   * The route `PATCH /api/documents/:id/status` validates roles but does not query project membership (`ProjectMember`). A user belonging to Project B can modify workflow transitions of documents in Project A by targeting their ID directly.
   * `workflowService.rejectDocument` contains no `UserRole` checks on the `approverId`, unlike `approveDocument` and `archiveDocument`, meaning the workflow service itself does not protect rejection boundaries.

2. **DoS & Parsing Gaps**:
   * A global body parsing limit of `50mb` in `server/src/index.ts` allows large payloads (e.g., massive base64 screenshots) to be parsed synchronously via the single CPU thread of Node, exposing the server to synchronous event-loop blocks.
   * BCF XML files up to 50MB are read entirely as strings and parsed using global regex patterns (`const topicRegex = /<Topic[^>]*>(.*?)<\/Topic>/gs;`), which are susceptible to ReDoS and process memory exhaustion.
   * Viewport coordinates are excluded from `updateIssueSchema` in `issue.routes.ts`, preventing users from correcting cameras or markups on existing issues.

3. **Traceability & Integration Gaps**:
   * Changes to coordinates via `PATCH /api/projects/:id` are processed without calling `auditService` or recording the coordinate modification.
   * Convenience methods `logDocumentUpload` and `logIssueUpdate` in `auditService` are never called by the controllers.
   * Document and issue creations/modifications do not touch the parent project's `updatedAt` field, causing the projects' sorting in the UI map sidebar to remain static.
   * The projection boundary math in `MapPage.tsx` projects coordinates outside of Vietnam `[8.0 - 24.0 lat, 102.0 - 110.0 lng]` to negative canvas space, rendering markers invisible.

---

## 3. Caveats

* The sandbox database is SQLite, which behaves differently from a production Postgres DB in terms of concurrent connections and data locks.
* Testing of WebGL screenshot generation was conducted through browser canvas simulation under Node since a headless browser is not instantiated by the backend test suite.

---

## 4. Conclusion

There are critical authorization bypasses allowing `VIEWER` users to manipulate document revisions and status updates across projects, severe auditing omissions for project coordinates/document uploads, event loop block risks from large base64 screenshots, and coordinates rendering overflow on the GIS map.

---

## 5. Verification Method

To verify these vulnerabilities and the test cases proving them:
1. View the detailed report at `.agents/sub_orch_tier5/challenger_2_report.md`.
2. Inspect the test code blocks added to the end of `e2e/specs.ts` (Test IDs 50 to 58).
3. Run the sandboxed E2E tests:
   ```cmd
   cmd.exe /c "npx tsx e2e/runner.ts"
   ```
   All 58 tests must complete successfully, confirming that the vulnerabilities are present and verified by the assertions.
