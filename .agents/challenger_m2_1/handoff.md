# Milestone 2 Verification Handoff Report

## 1. Observation
We observed the following regarding the project configuration, build, and validation tests:

### File Paths and Schemas
- **Coordinate Validation Schema** (found in `c:\Dropbox\CDE-OpenBIM\server\src\routes\project.routes.ts` around lines 57-73):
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

- **Built-in M2 Test File** (`c:\Dropbox\CDE-OpenBIM\server\verify_m2_tests.ts`):
  Runs basic verification of coordinates including out-of-bound ranges (`latitude > 90`, `longitude < -180`, etc.).

### Command Executions and Results
1. **Milestone 2 Verification Tests Execution**:
   - Command: `cmd /c npx tsx verify_m2_tests.ts` executed in `c:\Dropbox\CDE-OpenBIM\server`
   - Output:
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

2. **Frontend client Build Verification**:
   - Command: `cmd /c npm run build --workspace=client` executed in `c:\Dropbox\CDE-OpenBIM`
   - Output:
     ```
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
     ✓ built in 12.41s
     ```

3. **Adversarial Coordinates Validation Tests**:
   - Created and ran `c:\Dropbox\CDE-OpenBIM\server\src\tests\adversarial_coordinate_tests.ts`
   - Command: `cmd /c npx tsx src/tests/adversarial_coordinate_tests.ts` executed in `c:\Dropbox\CDE-OpenBIM\server`
   - Output:
     ```
     === Starting Adversarial Coordinates Validation Tests ===
     Starting Express server programmatically on port 3004...
     📦 Serving frontend from C:\Dropbox\CDE-OpenBIM\client\dist
     🚀 CDE-OpenBIM Server running on http://localhost:3004
     Logged in as user: admin@abc-design.vn

     === Adversarial Coordinates Validation Test Results ===
     [PASS] Valid latitude and longitude boundary: 90, 180
            Payload: {"name":"Boundary Max Project","code":"BNDMAX","companyId":"7b9145ff-d077-4b81-98c3-0dc4542f601d","latitude":90,"longitude":180}
            Expected HTTP status: 201, Actual: 201
            Response: {"id":"d7e8e5f0-f1bf-44ee-af45-d7f110134235","name":"Boundary Max Project","code":"BNDMAX","description":null,"status":"ACTIVE","latitude":90,"longitude":180,"companyId":"7b9145ff-d077-4b81-98c3-0dc4542f601d","driveRootId":null,"createdAt":"2026-05-27T21:37:23.643Z","updatedAt":"2026-05-27T21:37:23.643Z"}
            Notes: Exact maximum limit
     [PASS] Valid latitude and longitude boundary: -90, -180
            Payload: {"name":"Boundary Min Project","code":"BNDMIN","companyId":"7b9145ff-d077-4b81-98c3-0dc4542f601d","latitude":-90,"longitude":-180}
            Expected HTTP status: 201, Actual: 201
            Response: {"id":"843d8d89-85b9-4508-badf-419930607036","name":"Boundary Min Project","code":"BNDMIN","description":null,"status":"ACTIVE","latitude":-90,"longitude":-180,"companyId":"7b9145ff-d077-4b81-98c3-0dc4542f601d","driveRootId":null,"createdAt":"2026-05-27T21:37:23.679Z","updatedAt":"2026-05-27T21:37:23.679Z"}
            Notes: Exact minimum limit
     [PASS] Out of bounds latitude: 90.0001
            Payload: {"name":"Out Lat High Project","code":"OUTLATH","companyId":"7b9145ff-d077-4b81-98c3-0dc4542f601d","latitude":90.0001,"longitude":100}
            Expected HTTP status: 400, Actual: 400
            Response: {"error":"Invalid input","details":{"formErrors":[],"fieldErrors":{"latitude":["Number must be less than or equal to 90"]}}}
            Notes: Slightly above latitude max limit
     [PASS] Out of bounds latitude: -90.0001
            Payload: {"name":"Out Lat Low Project","code":"OUTLATL","companyId":"7b9145ff-d077-4b81-98c3-0dc4542f601d","latitude":-90.0001,"longitude":100}
            Expected HTTP status: 400, Actual: 400
            Response: {"error":"Invalid input","details":{"formErrors":[],"fieldErrors":{"latitude":["Number must be greater than or equal to -90"]}}}
            Notes: Slightly below latitude min limit
     [PASS] Out of bounds longitude: 180.0001
            Payload: {"name":"Out Lng High Project","code":"OUTLNGH","companyId":"7b9145ff-d077-4b81-98c3-0dc4542f601d","latitude":10,"longitude":180.0001}
            Expected HTTP status: 400, Actual: 400
            Response: {"error":"Invalid input","details":{"formErrors":[],"fieldErrors":{"longitude":["Number must be less than or equal to 180"]}}}
            Notes: Slightly above longitude max limit
     [PASS] Out of bounds longitude: -180.0001
            Payload: {"name":"Out Lng Low Project","code":"OUTLNGL","companyId":"7b9145ff-d077-4b81-98c3-0dc4542f601d","latitude":10,"longitude":-180.0001}
            Expected HTTP status: 400, Actual: 400
            Response: {"error":"Invalid input","details":{"formErrors":[],"fieldErrors":{"longitude":["Number must be greater than or equal to -180"]}}}
            Notes: Slightly below longitude min limit
     [PASS] String representations of valid numbers
            Payload: {"name":"String Num Project","code":"STRNUM","companyId":"7b9145ff-d077-4b81-98c3-0dc4542f601d","latitude":"16.0544","longitude":"108.2022"}
            Expected HTTP status: 201, Actual: 201
            Response: {"id":"31670e7f-3845-4460-a719-771414b61c23","name":"String Num Project","code":"STRNUM","description":null,"status":"ACTIVE","latitude":16.0544,"longitude":108.2022,"companyId":"7b9145ff-d077-4b81-98c3-0dc4542f601d","driveRootId":null,"createdAt":"2026-05-27T21:37:23.723Z","updatedAt":"2026-05-27T21:37:23.723Z"}
            Notes: Zod preprocess should parse valid string numbers into floats
     [PASS] String representation of invalid out-of-bounds number
            Payload: {"name":"String Invalid Project","code":"STRINV","companyId":"7b9145ff-d077-4b81-98c3-0dc4542f601d","latitude":"90.5","longitude":"100"}
            Expected HTTP status: 400, Actual: 400
            Response: {"error":"Invalid input","details":{"formErrors":[],"fieldErrors":{"latitude":["Number must be less than or equal to 90"]}}}
            Notes: Parsed but should fail min/max limit check
     [PASS] Non-numeric string value (abc)
            Payload: {"name":"String Abc Project","code":"STRABC","companyId":"7b9145ff-d077-4b81-98c3-0dc4542f601d","latitude":"abc","longitude":"108.2022"}
            Expected HTTP status: 400, Actual: 400
            Response: {"error":"Invalid input","details":{"formErrors":[],"fieldErrors":{"latitude":["Expected number, received nan"]}}}
            Notes: Preprocessed to NaN, should fail validation
     [FAIL] Boolean value (true)
            Payload: {"name":"Boolean True Project","code":"BOOLTRUE","companyId":"7b9145ff-d077-4b81-98c3-0dc4542f601d","latitude":true,"longitude":100}
            Expected HTTP status: 400, Actual: 201
            Response: {"id":"85663fa7-fdb9-4487-88b7-e7c5d8338d2b","name":"Boolean True Project","code":"BOOLTRUE","description":null,"status":"ACTIVE","latitude":1,"longitude":100,"companyId":"7b9145ff-d077-4b81-98c3-0dc4542f601d","driveRootId":null,"createdAt":"2026-05-27T21:37:23.764Z","updatedAt":"2026-05-27T21:37:23.764Z"}
            Notes: Preprocessed using Number(true) which becomes 1. If it returns 201, it is a Zod preprocess quirk.
     [FAIL] Boolean value (false)
            Payload: {"name":"Boolean False Project","code":"BOOLFALSE","companyId":"7b9145ff-d077-4b81-98c3-0dc4542f601d","latitude":10,"longitude":false}
            Expected HTTP status: 400, Actual: 201
            Response: {"id":"03c7127c-4dba-40ab-9ec4-ba1b51c5c2ce","name":"Boolean False Project","code":"BOOLFALSE","description":null,"status":"ACTIVE","latitude":10,"longitude":0,"companyId":"7b9145ff-d077-4b81-98c3-0dc4542f601d","driveRootId":null,"createdAt":"2026-05-27T21:37:23.785Z","updatedAt":"2026-05-27T21:37:23.785Z"}
            Notes: Preprocessed using Number(false) which becomes 0. If it returns 201, it is a Zod preprocess quirk.
     [FAIL] Empty array []
            Payload: {"name":"Array Empty Project","code":"ARREMPTY","companyId":"7b9145ff-d077-4b81-98c3-0dc4542f601d","latitude":[],"longitude":100}
            Expected HTTP status: 400, Actual: 201
            Response: {"id":"7f2a579a-6ca0-447e-944a-989db8a1177a","name":"Array Empty Project","code":"ARREMPTY","description":null,"status":"ACTIVE","latitude":0,"longitude":100,"companyId":"7b9145ff-d077-4b81-98c3-0dc4542f601d","driveRootId":null,"createdAt":"2026-05-27T21:37:23.816Z","updatedAt":"2026-05-27T21:37:23.816Z"}
            Notes: Preprocessed using Number([]) which becomes 0. If it returns 201, it is a Zod preprocess quirk.
     [FAIL] Array with number [16.05]
            Payload: {"name":"Array Num Project","code":"ARRNUM","companyId":"7b9145ff-d077-4b81-98c3-0dc4542f601d","latitude":[16.05],"longitude":100}
            Expected HTTP status: 400, Actual: 201
            Response: {"id":"5d6d25f0-91b6-4d86-8f87-b1c14ab26b9f","name":"Array Num Project","code":"ARRNUM","description":null,"status":"ACTIVE","latitude":16.05,"longitude":100,"companyId":"7b9145ff-d077-4b81-98c3-0dc4542f601d","driveRootId":null,"createdAt":"2026-05-27T21:37:23.848Z","updatedAt":"2026-05-27T21:37:23.848Z"}
            Notes: Preprocessed using Number([16.05]) which becomes 16.05. If it returns 201, it is a Zod preprocess quirk.
     ```

## 2. Logic Chain
- Zod's `z.preprocess()` is used in `server/src/routes/project.routes.ts` on the fields `latitude` and `longitude`.
- The preprocessor evaluates `(val) => (val === '' || val === null || val === undefined) ? null : Number(val)`.
- If the incoming JSON payload contains `latitude: true`, the condition `true === '' || true === null || true === undefined` evaluates to `false`.
- The preprocessor then executes `Number(true)`, which yields `1`.
- The parsed value of `1` is a valid number, matching `z.number().min(-90).max(90).nullable()`.
- Thus, the API endpoint returns `201 Created` for `latitude: true`, storing the coordinate value as `1`.
- Similarly, boolean `false` resolves to `0`, empty array `[]` resolves to `0`, and single-element array `[16.05]` resolves to `16.05`.
- This is a validation bypass that lets clients submit non-numeric structures and successfully persist them as coordinates.

## 3. Caveats
- No other potential quirks (like Object inputs `{}` which evaluate to `NaN` and are correctly caught) bypass the system because they return `NaN`, which fails the Zod min/max constraints.
- We did not modify the server-side validator schema since we are operating under a "Review-only" mandate.

## 4. Conclusion
- **Coordinate Bound Checks**: Physical ranges (Latitude [-90, 90] and Longitude [-180, 180]) are validated correctly for valid numbers and strings, and out-of-range floats are rejected with `400 Bad Request`.
- **Validation Vulnerability / Type Coercion Bug**: The input validator is vulnerable to JS type coercion due to Zod preprocess utilizing `Number(val)`. Clients can successfully submit `true`, `false`, `[]`, or `[num]` arrays as coordinates and bypass type-checking.
- **Frontend Build**: The React 19 / Vite client successfully compiles to production bundles in 12.41 seconds without warnings/errors.
- **Verification Test Suite**: The verification test suite runs successfully with `7/7` passing tests.

## 5. Verification Method
1. To run the standard test suite:
   ```bash
   cd server
   cmd /c npx tsx verify_m2_tests.ts
   ```
2. To run the adversarial test suite:
   ```bash
   cd server
   cmd /c npx tsx src/tests/adversarial_coordinate_tests.ts
   ```
3. Inspect `server/src/routes/project.routes.ts` schemas (`createProjectSchema` and `updateProjectSchema`) to observe the Zod preprocessing logic.

---

# Adversarial Review / Challenge Report

**Overall risk assessment**: MEDIUM (due to database pollution risk via coordinate validation type-coercion bypass)

## Challenges

### [Medium] Challenge 1: Type-Coercion Validation Bypass via Zod Preprocess
- **Assumption challenged**: Zod preprocess function `Number(val)` is sufficient to handle and sanitize number parsing for coordinate inputs.
- **Attack scenario**: A client sends a POST or PATCH request with `{ latitude: true, longitude: [] }`. The preprocessor coerces `true` to `1` and `[]` to `0`. The values pass the Zod validation checks and are saved in the database as lat: `1.0`, lng: `0.0`.
- **Blast radius**: Allows client request payloads with nonsensical/malformed structures to pass validation, contaminating coordinates data in the database.
- **Mitigation**: Tighten the preprocessor to only coerce types when the input is actually a numeric string or null/empty. For example:
  ```typescript
  latitude: z.preprocess(
    (val) => {
      if (val === '' || val === null || val === undefined) return null;
      if (typeof val === 'string' && !isNaN(Number(val))) return Number(val);
      return val; // Let Zod's schema validator throw type error if it is boolean, array, etc.
    },
    z.number().min(-90).max(90).nullable()
  ).optional()
  ```

## Stress Test Results
- Scenario `latitude = 90.0001` → Expected `400` → Actual `400` → **PASS**
- Scenario `latitude = true` → Expected `400` → Actual `201` → **FAIL** (preprocessed to `1`)
- Scenario `longitude = false` → Expected `400` → Actual `201` → **FAIL** (preprocessed to `0`)
- Scenario `latitude = []` → Expected `400` → Actual `201` → **FAIL** (preprocessed to `0`)
- Scenario `latitude = [16.05]` → Expected `400` → Actual `201` → **FAIL** (preprocessed to `16.05`)

## Unchallenged Areas
- Leaflet map rendering or client GIS display: Not analyzed due to out-of-scope for backend API route testing criteria.
