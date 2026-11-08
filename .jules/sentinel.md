## 2025-02-24 - Improve Path Validation

**Vulnerability:** Path traversal possible if directory matching via `startsWith` does not append `path.sep` (e.g. `/uploads/documents-hack` matches `/uploads/documents`), and unvalidated filename parameters used in `path.resolve` could lead to interacting with files in unauthorized directories.
**Learning:** Using `startsWith` without a trailing path separator is insufficient for path containment checks. Filename inputs must always be explicitly sanitized to ensure they don't contain path separators before joining.
**Prevention:** Always append `path.sep` to the target directory path during `startsWith` boundary checks. Wrap parameter variables representing a single filename in `path.basename()` before appending to directory paths.
