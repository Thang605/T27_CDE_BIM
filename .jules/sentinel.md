## 2024-05-24 - Path traversal in fragment routes
**Vulnerability:** Found unsanitized `req.params.name` in `fragment.routes.ts` which allows path traversal when reading files (e.g. `path.resolve(process.cwd(), 'fragments', `${name}.json`)`).
**Learning:** Even if `req.params.name` is obtained from URL parameters, an attacker can use `..%2f..%2f` to construct paths like `../../../etc/passwd`. `path.resolve` handles the `..` and resolves to the target directory.
**Prevention:** Always validate or sanitize user input before using it in file paths. One can use `path.basename(name)` to ensure only the filename is used, or ensure that the resolved path starts with the intended directory.
