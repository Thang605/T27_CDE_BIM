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

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true,
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Routes
app.use('/api/auth', authRouter);
app.use('/api/documents', documentRouter);
app.use('/api/issues', issueRouter);
app.use('/api/fragments', fragmentRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/projects', projectRouter);

// Error handler
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Server error:', err.message);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`🚀 CDE-OpenBIM Server running on http://localhost:${PORT}`);
});

export default app;
