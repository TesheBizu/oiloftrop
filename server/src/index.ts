/**
 * index.ts
 *
 * Starts the API and connects it to the database. The API keeps running without
 * the database, and tries again when a request needs it.
 */
import { app } from './app.js';
import { connectDatabase, explainDatabaseError } from './config/database.js';
import { env } from './config/env.js';

app.listen(env.port, (error) => {
  if (error) {
    console.error(`The API could not start on port ${env.port}: ${error.message}`);
    process.exit(1);
  }
  console.log(`API ready at http://localhost:${env.port}/api/health`);
});

connectDatabase()
  .then(() => console.log('Database connected'))
  .catch((error: unknown) => console.error(`Database: ${explainDatabaseError(error)}`));
