/**
 * Vercel Serverless Entry Point
 *
 * Vercel's @vercel/node runtime looks for a default export (or named `app`
 * export) from files inside the /api directory and wraps it as a serverless
 * function.  We simply re-export the configured Express app from the server
 * package — `app.listen()` is skipped automatically when VERCEL=1 is set.
 *
 * All requests to /api/* are routed here via the rewrites in vercel.json.
 */
export { default } from '../server/src/index.js';
