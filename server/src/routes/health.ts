/**
 * routes/health.ts
 *
 * GET /api/health answers "ok" while the API is running.
 */
import { Router } from 'express';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  res.json({ status: 'ok' });
});
