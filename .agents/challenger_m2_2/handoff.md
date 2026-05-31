# Verification Report — Milestone 2: GIS Map Integration

## 1. Observation

### Build Verification
Running the build command `cmd /c npm run build` at the workspace root directory `c:\Dropbox\CDE-OpenBIM` completed successfully:
```
> cde-openbim@0.1.0 build
> npm run build --workspace=client && npm run build --workspace=server


> client@0.1.0 build
> tsc && vite build

vite v7.3.3 building client environment for production...
transforming...
✓ 1670 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                      0.62 kB │ gzip:     0.41 kB
dist/assets/worker-u5_w900i.mjs  3,253.39 kB
dist/assets/index-BYilUjJu.css      10.95 kB │ gzip:     2.89 kB
dist/assets/index-CTf_2Mgg.js    6,436.83 kB │ gzip: 1,207.80 kB

(!) Some chunks are larger than 500 kB after minification. Consider:
- Using dynamic import() to code-split the application
- Use build.rollupOptions.output.manualChunks to improve chunking: https://rollupjs.org/configuration-options/#output-manualchunks
- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.
✓ built in 12.07s

> cde-server@0.1.0 build
> tsc
```

### Route & Validation Inspection
In `c:\Dropbox\CDE-OpenBIM\server\src\routes\project.routes.ts`, the inputs for project coordinates are parsed and validated using Zod:
```typescript
const createProjectSchema = z.object({
  name: z.string().min(1).max(200),
  code: z.string().min(2).max(20).regex(/^[A-Z0-9]+$/, 'Code must be uppercase alphanumeric'),
  description: z.string().optional(),
  companyId: z.string().uuid(),
  latitude: z.preprocess((val) => (val === '' || val === null || val === undefined) ? null : Number(val), z.number().min(-90).max(90).nullable()).optional(),
  longitude: z.preprocess((val) => (val === '' || val === null || val === undefined) ? null : Number(val), z.number().min(-180).max(180).nullable()).optional(),
});

const updateProjectSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().optional().nullable(),
  status: z.enum(['ACTIVE', 'ARCHIVED', 'COMPLETED']).optional(),
  latitude: z.preprocess((val) => (val === '' || val === null || val === undefined) ? null : Number(val), z.number().min(-90).max(90).nullable()).optional(),
  longitude: z.preprocess((val) => (val === '' || val === null || val === undefined) ? null : Number(val), z.number().min(-180).max(180).nullable()).optional(),
});
```

### Test Suite Execution
Running the programmatic test suite `cmd /c npx tsx verify_m2_tests.ts` inside `c:\Dropbox\CDE-OpenBIM\server` succeeded with the following logs:
```
=== Starting Milestone 2 Coordinates Verification ===
Starting Express server programmatically on port 3003...
📦 Serving frontend from C:\Dropbox\CDE-OpenBIM\client\dist
🚀 CDE-OpenBIM Server running on http://localhost:3003
Logged in as user: admin@abc-design.vn (Role: ADMIN)
Cleaning up test projects...
Test projects cleaned up successfully.

=== Milestone 2 Verification Results ===
[    PASS] Create project with valid coordinates (Da Nang)
[    PASS] Create project with null coordinates
[    PASS] Create project with invalid latitude (>90) should fail
[    PASS] Create project with invalid longitude (<-180) should fail
[    PASS] Update project to new valid coordinates
[    PASS] Update project coordinates to null (unposition)
[    PASS] Update project with invalid latitude (< -90) should fail

Summary: 7/7 passed.
🎉 All Milestone 2 tests passed!
```

### Adversarial Boundary & Stress-testing
We verified the exact Zod parsing behavior against boundary conditions:
- **Boundary bounds (90, -90, 180, -180)**: Validated successfully.
- **Out of bounds (90.1, -90.1, 180.1, -180.1)**: Rejected correctly (Zod returned `success: false`).
- **Coercion**: String representations of coordinates (e.g. `"12.34"`) are successfully parsed and coerced to numbers (yielding `12.34`). Non-numeric strings (e.g. `"abc"`) result in `NaN` and are correctly rejected.
- **Partial Updates (PATCH)**: Hypothesized that updating a project without providing coordinate values might clear the coordinates due to Zod preprocessing. We verified that because the Zod fields are wrapped in `.optional()`, Zod bypasses preprocessors entirely if the keys are missing or explicitly `undefined`. This correctly preserves the coordinates on the database during partial updates.

---

## 2. Logic Chain

1. **Frontend Build Success**: The compilation command compiles all frontend assets cleanly to `client/dist`, confirming that the React and TypeScript frontend builds cleanly.
2. **Correct Coordinates Range Enforcement**: The `z.number().min(-90).max(90)` validation rules for latitude and `z.number().min(-180).max(180)` for longitude in `project.routes.ts` directly reject invalid coordinates.
3. **Robust Input Coercion**: The Zod preprocess function maps empty string `""`, `null`, and `undefined` to `null` while attempting to parse numeric strings into floats, correctly sanitizing client requests.
4. **Clean Partial Update Semantics**: Our Zod stress-tests confirmed that `z.optional()` short-circuits on missing fields. Consequently, updating only project information (such as changing a project's name) via `PATCH /api/projects/:id` does not overwrite the existing coordinate data in the database.
5. **Programmatic Test Results**: The verification test suite programmatically tests target combinations (valid values, null coordinates, invalid ranges for latitude and longitude, updating values, resetting coordinates to null) and returns a clean run confirming the system handles the endpoints correctly.

---

## 3. Caveats

- The Leaflet library initialization on the front-end page attempts to load scripts and assets online. If external networks are blocked or offline, it falls back gracefully to a vector SVG map of Vietnam.

---

## 4. Conclusion

Milestone 2 GIS Map Integration builds cleanly and runs successfully. The API coordinate bounds are validated correctly, blocking out-of-bounds inputs while correctly preserving coordinates during partial updates.

---

## 5. Verification Method

To rerun the verification tests and confirm the build:

1. **Build the workspace (Frontend & Backend):**
   ```cmd
   cmd /c npm run build
   ```
2. **Execute the validation test suite:**
   ```cmd
   cd server
   cmd /c npx tsx verify_m2_tests.ts
   ```
