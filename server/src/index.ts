import dotenv from 'dotenv';
dotenv.config({ path: '../.env' });
dotenv.config(); // Also try local .env

// BigInt JSON serialization
(BigInt.prototype as any).toJSON = function () {
  return Number(this);
};
import express from 'express';
import cors from 'cors';
import { authRouter } from './routes/auth.routes.js';
import { documentRouter } from './routes/document.routes.js';
import { issueRouter } from './routes/issue.routes.js';
import { fragmentRouter } from './routes/fragment.routes.js';
import { dashboardRouter } from './routes/dashboard.routes.js';
import { projectRouter } from './routes/project.routes.js';
import prisma from './config/database.js';

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors({
  origin: process.env.CLIENT_URL || true, // true = allow all origins (needed for Cloudflare Tunnel)
  credentials: true,
  exposedHeaders: ['X-Fragment-Format', 'Content-Length'],
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true }));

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
app.use('/api/documents', documentRouter);
app.use('/api/issues', issueRouter);
app.use('/api/fragments', fragmentRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/projects', projectRouter);
// Serve uploads directory
import path from 'path';
app.use('/uploads', express.static(path.resolve(process.cwd(), '../uploads')));

// Production: serve frontend static files from client/dist
// This allows single-port deployment (API + Frontend on port 3001)
const clientDist = path.resolve(process.cwd(), '../client/dist');
import fs from 'fs';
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
  console.error('Server error:', err.message);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`🚀 CDE-OpenBIM Server running on http://localhost:${PORT}`);
});

export default app;
