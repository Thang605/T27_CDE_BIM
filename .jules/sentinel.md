## 2026-10-28 - Do Not Leak Error Messages in Production
**Vulnerability:** 500 error handlers throughout the Express router were sending raw error messages (`res.status(500).json({ error: err.message })`) instead of letting the global error handler manage it.
**Learning:** `err.message` can leak sensitive details like stack traces, SQL errors, or path locations which an attacker can use. The global error handler masks these behind `process.env.NODE_ENV !== 'production'`.
**Prevention:** Use `next(err)` to forward unexpected 500 errors to the global Express error handler instead of sending JSON responses directly in the catch blocks.
