## 2024-03-21 - Path Traversal Prevention
**Vulnerability:** The application was vulnerable to path traversal because `startsWith` was used on a directory path without appending a trailing slash or path separator. This meant a request for `/uploads/documents-malicious` would pass the check for `/uploads/documents`.
**Learning:** Node's `path.resolve` does not append a trailing slash, so string operations like `startsWith` can match partial directory names.
**Prevention:** Always append `path.sep` to the base directory when using `startsWith` for path boundary checks.
