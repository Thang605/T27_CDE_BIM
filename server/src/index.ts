import dotenv from 'dotenv';
dotenv.config({ path: '../.env' });
dotenv.config(); // Also try local .env

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';
import fs from 'fs';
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
import prisma from './config/database.js';

// BigInt JSON serialization — safe replacer instead of prototype mutation
const bigIntReplacer = (_key: string, value: unknown) =>
  typeof value === 'bigint' ? Number(value) : value;

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: false, // CSP is complex with 3D/WebGL - configure manually in production
}));
app.use(cors({
  origin: process.env.CLIENT_URL || true, // true = allow all origins (needed for Cloudflare Tunnel)
  credentials: true,
  exposedHeaders: ['X-Fragment-Format', 'Content-Length'],
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true }));

// Override res.json to handle BigInt serialization
app.use((_req, res, next) => {
  const originalJson = res.json.bind(res);
  res.json = (body: unknown) => {
    return originalJson(JSON.parse(JSON.stringify(body, bigIntReplacer)));
  };
  next();
});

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
app.use('/api/issues', issueRouter);
app.use('/api/fragments', fragmentRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/projects', projectRouter);
app.use('/api/notifications', notificationRouter);
app.use('/api/audit-logs', auditRouter);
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

const server = app.listen(PORT, () => {
  console.log(`🚀 CDE-OpenBIM Server running on http://localhost:${PORT}`);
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

export default app;
