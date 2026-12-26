/**
 * config/env.ts
 *
 * The server's settings, read once from the environment (server/.env on your
 * computer, the host's settings online).
 */
const port = Number(process.env.PORT ?? 5000);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error(`PORT must be a number from 1 to 65535, but it is "${process.env.PORT}"`);
}

export const env = {
  port,
  /** Secret: it holds the database password. Never print it */
  mongoUrl: process.env.MONGO_URL?.trim() ?? '',
};
