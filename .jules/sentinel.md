## 2024-11-09 - Improve Directory Boundary Defenses
**Vulnerability:** Weak path validation allows directory traversal via unsanitized URL parameters and partial directory matching in `startsWith()`.
**Learning:** URL parameters mapped to file paths must be strictly sanitized to the filename only. `startsWith` path boundary checks are vulnerable if the base directory path does not explicitly end with a path separator (`path.sep`).
**Prevention:** Always use `path.basename()` when using URL parameters as filenames, and ensure `startsWith()` base directory checks include `path.sep` as a suffix.
