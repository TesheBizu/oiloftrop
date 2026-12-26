/**
 * config/database.ts
 *
 * One shared connection to MongoDB Atlas. Every caller waits for the same
 * attempt, and a failed attempt is forgotten so that the next caller tries again.
 */
import mongoose from 'mongoose';
import { env } from './env.js';

const DATABASE_NAME = 'newportfolio';

let connection: Promise<typeof mongoose> | null = null;

export async function connectDatabase(): Promise<void> {
  if (!/^mongodb(\+srv)?:\/\//.test(env.mongoUrl)) {
    throw new Error(
      env.mongoUrl
        ? 'MONGO_URL must start with mongodb+srv:// or mongodb://'
        : 'MONGO_URL is empty. Add it to server/.env and save the file',
    );
  }

  connection ??= mongoose.connect(env.mongoUrl, {
    dbName: DATABASE_NAME,
    serverSelectionTimeoutMS: 8000,
  });

  try {
    await connection;
  } catch (error) {
    connection = null;
    await mongoose.disconnect();
    throw error;
  }
}

/** Says in plain words why the connection failed, without showing the address or password */
export function explainDatabaseError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);

  if (message.startsWith('MONGO_URL')) return message;
  if (/auth/i.test(message)) {
    return 'Atlas refused the username or password. Check both in MONGO_URL. Characters such as @ : / # % in the password must be URL-encoded';
  }
  if (/querySrv|ENOTFOUND|EAI_AGAIN/i.test(message)) {
    return 'The cluster address could not be found. Check the address in MONGO_URL and your internet connection. If both are right, your network may block this kind of lookup: use the connection string for older drivers from Atlas, which starts with mongodb://';
  }
  if (error instanceof mongoose.Error.MongooseServerSelectionError) {
    return 'Atlas did not answer. In Atlas, open Network Access and allow your current IP address';
  }
  if (/URI|connection string|escaped|hostname/i.test(message)) {
    return 'MONGO_URL is not a valid connection string. Copy it again from Atlas. Characters such as @ : / # % in the password must be URL-encoded';
  }
  return `Unexpected database error (${error instanceof Error ? error.name : 'unknown'})`;
}
