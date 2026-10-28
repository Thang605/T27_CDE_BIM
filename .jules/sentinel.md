## 2024-10-24 - Path Traversal in Fragment Service
**Vulnerability:** The API routes in `server/src/routes/fragment.routes.ts` (`/:name/metadata`, `/:name`) allowed arbitrary file reads because they constructed paths via `path.resolve` without boundary checking the final string.
**Learning:** `path.resolve()` does not inherently prevent path traversal if user input containing `../` pushes the resolved path out of the intended directory. Partial path matches must also be avoided.
**Prevention:** After resolving paths, always verify the result begins exactly with the base directory and trailing path separator: `resolvedPath.startsWith(baseDir + path.sep)`.
