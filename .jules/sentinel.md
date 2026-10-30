## 2024-10-31 - Fix Partial Directory Matching Byappss
**Vulnerability:** A partial directory matching vulnerability in file download endpoints. Checking if `resolvedPath.startsWith(path.resolve(UPLOADS_DIR))` without a trailing separator could match a sibling directory (e.g. `/uploads/documents-secret` when checking `/uploads/documents`).
**Learning:** `startsWith` string comparisons in Node.js path checks are dangerous because directories are not strictly bounded unless trailing slash is appended.
**Prevention:** Always append `path.sep` to the base directory path before checking `.startsWith()` to enforce strict directory boundary checks and avoid path traversal vulnerabilities.
