import { createApp } from './app.js';
import { config } from './config.js';
import { openDatabase } from './db.js';
import { logger } from './logger.js';

const db = openDatabase(config.dbPath);
const app = createApp(db);

const server = app.listen(config.port, () => {
  logger.info({ port: config.port, env: config.env }, 'Eclat server listening');
});

// Graceful shutdown so in-flight requests finish and SQLite closes cleanly (docker stop, k8s, etc.).
function shutdown(signal) {
  logger.info({ signal }, 'shutting down');
  server.close(() => {
    db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
process.on('unhandledRejection', (err) => {
  logger.fatal({ err }, 'unhandled rejection');
  process.exit(1);
});
