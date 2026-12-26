/**
 * middleware/errors.ts
 *
 * The last two steps of every request: an unknown address answers 404, and an
 * unexpected error answers 500 without showing its details to the visitor.
 */
import type { ErrorRequestHandler, RequestHandler } from 'express';

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: 'Not found' });
};

export const handleError: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  // Express marks a bad request, such as broken JSON, with its own 4xx status
  const status = err?.status >= 400 && err?.status < 500 ? err.status : 500;
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Something went wrong' : 'Bad request' });
};
