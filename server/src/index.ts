/**
 * index.ts
 *
 * Starts the API.
 */
import { app } from './app.js';
import { env } from './config/env.js';

app.listen(env.port, (error) => {
  if (error) {
    console.error(`The API could not start on port ${env.port}: ${error.message}`);
    process.exit(1);
  }
  console.log(`API ready at http://localhost:${env.port}/api/health`);
});
