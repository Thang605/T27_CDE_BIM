import { Router } from 'express';
import { authService } from '../services/auth.service.js';
import { createRateLimit } from '../middleware/rate-limit.middleware.js';

export const authRouter: import("express").Router = Router();

// Rate limits to mitigate brute-force / credential stuffing.
// Keyed by IP+email so attackers can't share quota across emails.
const loginLimiter = createRateLimit({
  windowMs: 15 * 60_000,
  max: 8,
  keyFn: (req) => `${req.ip}:${(req.body?.email ?? '').toString().toLowerCase()}`,
  message: 'Quá nhiều lần đăng nhập sai. Vui lòng thử lại sau ít phút.',
});
const registerLimiter = createRateLimit({
  windowMs: 60 * 60_000,
  max: 5,
  message: 'Quá nhiều yêu cầu đăng ký từ địa chỉ này.',
});
const refreshLimiter = createRateLimit({ windowMs: 15 * 60_000, max: 30 });

// POST /api/auth/register
authRouter.post('/register', registerLimiter, async (req, res) => {
  try {
    const { email, password, name } = req.body;
    // Note: role is intentionally NOT accepted from public registration
    // to prevent privilege escalation. All new users default to VIEWER.
    // Only ADMIN can assign roles via user management.
    if (!email || !password || !name) {
      res.status(400).json({ error: 'Email, password, and name are required' });
      return;
    }
    const result = await authService.register(email, password, name);
    res.status(201).json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/auth/login
authRouter.post('/login', loginLimiter, async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required' });
      return;
    }
    const result = await authService.login(email, password);
    res.json(result);
  } catch (err: any) {
    res.status(401).json({ error: err.message });
  }
});

// POST /api/auth/refresh
authRouter.post('/refresh', refreshLimiter, async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) {
      res.status(400).json({ error: 'Refresh token required' });
      return;
    }
    const payload = authService.verifyRefreshToken(refreshToken);
    const tokens = authService.generateTokens({
      userId: payload.userId,
      email: payload.email,
      role: payload.role,
    });
    res.json(tokens);
  } catch {
    res.status(401).json({ error: 'Invalid refresh token' });
  }
});
