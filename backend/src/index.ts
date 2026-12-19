import { createApp } from './app';
import { config } from './config';
import { PgDatabase } from './db';
import { AuctionService } from './services/auctionService';

async function main() {
  const db = new PgDatabase(config.databaseUrl);
  const app = await createApp(db, {
    accessSecret: config.jwtAccessSecret,
    refreshSecret: config.jwtRefreshSecret,
    accessTokenTtlSeconds: config.accessTokenTtlSeconds,
    refreshTokenTtlSeconds: config.refreshTokenTtlSeconds,
    corsOrigins: config.corsOrigins,
  });

  const auctionService = new AuctionService(db);
  const expiredTimer = setInterval(() => {
    auctionService
      .finishExpired()
      .catch((error) => console.error('Не удалось завершить просроченные аукционы:', error));
  }, 60_000);
  expiredTimer.unref();

  const server = app.listen(config.port, () => {
    console.log(`Auction Platform API запущен: http://localhost:${config.port}`);
  });

  const shutdown = async () => {
    clearInterval(expiredTimer);
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
