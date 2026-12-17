import { createApp } from './app.js';
import { env } from './config/env.js';
import { checkDbHealth, closePool } from './lib/db/pool.js';
import { logger } from './lib/logger.js';
import { startAutonomousScheduler } from './lib/scheduler/fallbackCron.js';

async function bootstrap() {
  const db = await checkDbHealth();
  if (!db.ok) {
    logger.warn({ error: db.error }, 'PostgreSQL not reachable at startup; API will return 503 on /health');
  } else {
    logger.info({ latencyMs: db.latencyMs }, 'PostgreSQL connected');
  }

  const app = createApp();
  startAutonomousScheduler();
  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, timezone: env.TIMEZONE }, 'DevPilot AI backend listening');
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down gracefully');
    server.close(async () => {
      await closePool();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error({ err }, 'Fatal startup error');
  process.exit(1);
});
