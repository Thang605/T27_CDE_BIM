## 2024-10-28 - Secure Path Boundary Checks
**Vulnerability:** Path traversal and partial directory matching path traversal.
**Learning:** Using `resolvedPath.startsWith(baseDir)` is insufficient for boundary checks because a path like `/var/uploads_hacked` starts with `/var/uploads`. Additionally, user input directly passed to `path.resolve` can escape directories if not validated against a base directory.
**Prevention:** Always append `path.sep` to the base directory before using `startsWith` for boundary checks: `resolvedPath.startsWith(path.resolve(baseDir) + path.sep)`.
