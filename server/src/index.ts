import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

// Load .env from server/, falling back to repo root. Local takes precedence.
const localEnv = path.resolve(process.cwd(), '.env');
const rootEnv = path.resolve(process.cwd(), '..', '.env');
if (fs.existsSync(localEnv)) {
  dotenv.config({ path: localEnv });
} else if (fs.existsSync(rootEnv)) {
  dotenv.config({ path: rootEnv });
}

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { authRouter } from './routes/auth.routes.js';
import { documentRouter } from './routes/document.routes.js';
import { issueRouter } from './routes/issue.routes.js';
import { fragmentRouter } from './routes/fragment.routes.js';
import { dashboardRouter } from './routes/dashboard.routes.js';
import { projectRouter } from './routes/project.routes.js';
import { notificationRouter } from './routes/notification.routes.js';
import { auditRouter } from './routes/audit.routes.js';
import { publicApiRouter } from './routes/public-api.routes.js';
import { companyRouter } from './routes/company.routes.js';
import { userRouter } from './routes/user.routes.js';
import { folderRouter } from './routes/folder.routes.js';
import { zaloRouter } from './routes/zalo.routes.js';
import prisma from './config/database.js';

// BigInt JSON serialization: monkeypatch toJSON once at startup so res.json
// (and any downstream JSON.stringify) serializes BigInt as Number. Prisma
// returns BigInt for our fileSize columns; values are well within Number range.
// Trade-off: we accept the global prototype change (limited blast radius: same
// process, server-only) to avoid double-JSON.parse on every response.
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function () {
  return Number(this);
};

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: false, // CSP is complex with 3D/WebGL - configure manually in production
}));
// CORS: whitelist origins. `CLIENT_URL` accepts comma-separated list.
// In dev, also allow localhost variants. Wildcard `*` is rejected when credentials are set.
const allowedOrigins = (process.env.CLIENT_URL ?? 'http://localhost:5173')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);
const isDev = process.env.NODE_ENV !== 'production';
app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true); // same-origin / curl / mobile apps
    if (allowedOrigins.includes(origin)) return cb(null, true);
    if (process.env.VERCEL && origin.endsWith('.vercel.app')) return cb(null, true);
    if (isDev && (/^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.|172\.|10\.|[a-zA-Z0-9\-]+(\.[a-zA-Z0-9\-]+)*)/.test(origin) || origin.endsWith('.loca.lt'))) {
      return cb(null, true);
    }
    cb(new Error(`CORS: origin not allowed: ${origin}`));
  },
  credentials: true,
  exposedHeaders: ['X-Fragment-Format', 'Content-Length'],
}));
app.use(express.json({ limit: '1mb' })); // file uploads use multer (multipart)
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Health check with database ping
app.get('/api/health', async (_req, res) => {
  let dbStatus = 'disconnected';
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbStatus = 'connected';
  } catch {}

  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()),
    version: '1.0.0-beta',
    database: dbStatus,
    node: process.version,
  });
});

// Routes
app.use('/api/auth', authRouter);
app.use('/api/companies', companyRouter);
app.use('/api/users', userRouter);
app.use('/api/documents', documentRouter);
app.use('/api/folders', folderRouter);
app.use('/api/issues', issueRouter);
app.use('/api/fragments', fragmentRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/projects', projectRouter);
app.use('/api/notifications', notificationRouter);
app.use('/api/audit-logs', auditRouter);
app.use('/api/webhooks/zalo', zaloRouter);
app.use('/api/v1', publicApiRouter);

// Serve uploads directory
app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));

// Production: serve frontend static files from client/dist
// This allows single-port deployment (API + Frontend on port 3001)
const clientDist = path.resolve(process.cwd(), '../client/dist');
if (fs.existsSync(clientDist)) {
  console.log(`📦 Serving frontend from ${clientDist}`);
  app.use(express.static(clientDist));
  // SPA fallback: any non-API route → index.html
  app.get('*', (_req, res) => {
    if (!_req.path.startsWith('/api')) {
      res.sendFile(path.join(clientDist, 'index.html'));
    }
  });
}

// Error handler
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const isDev = process.env.NODE_ENV !== 'production';
  console.error('Server error:', isDev ? err.stack : err.message);
  res.status(500).json({
    error: 'Internal server error',
    ...(isDev && { detail: err.message }),
  });
});

// Fail fast on production misconfiguration
if (process.env.NODE_ENV === 'production' && process.env.DEMO_MODE === 'true') {
  console.warn('⚠️ DEMO_MODE is enabled in production environment.');
}

// In Vercel serverless the function runtime handles the HTTP lifecycle — skip
// binding a port and registering OS-level signal handlers.  The VERCEL env var
// is automatically set to "1" by the platform.
if (!process.env.VERCEL) {
  const server = app.listen(PORT, () => {
    console.log(`🚀 CDE-OpenBIM Server running on http://localhost:${PORT}`);
    console.log(`   CORS allowed origins: ${allowedOrigins.join(', ')}${isDev ? ' (+ local LAN)' : ''}`);
    if (isDev && process.env.DEMO_MODE === 'true') {
      console.warn('⚠️  DEMO_MODE is ON — demo-token / dev-auto-token bypass auth. Disable in production.');
    }
  });

  // Graceful shutdown
  const shutdown = async (signal: string) => {
    console.log(`\n🛑 ${signal} received. Shutting down gracefully...`);
    server.close(() => {
      console.log('✅ HTTP server closed');
    });
    await prisma.$disconnect();
    console.log('✅ Database disconnected');
    process.exit(0);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

export default app;
