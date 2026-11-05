## 2025-03-01 - Path Traversal Boundary and Express Param Extraction
**Vulnerability:** Path traversal vulnerabilities were found in two places:
1. Directory boundary checks using `startsWith` without appending a path separator, allowing partial directory name matches (e.g., `/uploads/documents_fake`).
2. Express route parameters (`/:name`) were directly interpolated into `path.resolve` without sanitization, allowing arbitrary directory traversal using `../`.
**Learning:** `path.resolve` combined with `startsWith` is insecure for directory containment checks if `path.sep` is not appended to the base path. Express route parameters can contain path traversal characters like `../` which aren't fully neutralized by router decoding.
**Prevention:** Always use `path.basename()` when accepting filenames from route parameters. Always append `path.sep` to the base directory path when using `startsWith()` for directory containment checks.
