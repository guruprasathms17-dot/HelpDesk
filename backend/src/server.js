const env = require('./config/env');
const app = require('./app');
const db = require('./config/db');

const server = app.listen(env.port, () => {
  console.log(`HelpDesk Pro API listening on http://localhost:${env.port}`);
  console.log(`Environment: ${env.nodeEnv}`);
  console.log(`Health check: http://localhost:${env.port}/api/v1/health`);
});

// Graceful shutdown so PostgreSQL pool connections close cleanly
async function shutdown(signal) {
  console.log(`\nReceived ${signal}. Shutting down gracefully...`);
  server.close(async () => {
    try {
      await db.pool.end();
      console.log('PostgreSQL pool closed.');
      process.exit(0);
    } catch (err) {
      console.error('Error closing PostgreSQL pool:', err.message);
      process.exit(1);
    }
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
