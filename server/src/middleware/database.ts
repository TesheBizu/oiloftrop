/**
 * middleware/database.ts
 *
 * Makes sure the database is connected before a route uses it. If it is not,
 * the visitor gets a 503 and the reason goes to the server's log.
 */
import type { RequestHandler } from 'express';
import { connectDatabase, explainDatabaseError } from '../config/database.js';

export const requireDatabase: RequestHandler = async (_req, res, next) => {
  try {
    await connectDatabase();
  } catch (error) {
    console.error(`Database: ${explainDatabaseError(error)}`);
    res.status(503).json({ error: 'The database is not available' });
    return;
  }
  next();
};
