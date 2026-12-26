/**
 * app.ts
 *
 * The Express app: its routes and middleware, without starting it.
 */
import express from 'express';
import { handleError, notFound } from './middleware/errors.js';
import { contentRouter } from './routes/content.js';
import { healthRouter } from './routes/health.js';

export const app = express();

app.disable('x-powered-by');
app.use(express.json());

app.use('/api/health', healthRouter);
app.use('/api/content', contentRouter);

app.use(notFound);
app.use(handleError);
