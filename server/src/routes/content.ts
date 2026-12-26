/**
 * routes/content.ts
 *
 * GET /api/content is everything the public site shows.
 */
import { Router } from 'express';
import { getContent } from '../controllers/content.js';
import { requireDatabase } from '../middleware/database.js';

export const contentRouter = Router();

contentRouter.get('/', requireDatabase, getContent);
