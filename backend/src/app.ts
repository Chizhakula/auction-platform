import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { migrate, type Database } from './db';
import { errorHandler, notFound } from './errors';
import { createAdminRoutes } from './routes/admin';
import { createAuctionRoutes } from './routes/auctions';
import { createAuthRoutes } from './routes/auth';
import { createCategoryRoutes } from './routes/categories';
import { createNotificationRoutes } from './routes/notifications';
import { createWatchlistRoutes } from './routes/watchlist';
import { AuthService, type AuthOptions } from './services/authService';

export interface AppOptions extends AuthOptions {
  corsOrigins: string[];
}

export async function createApp(db: Database, appOptions: AppOptions) {
  await migrate(db);

  const app = express();
  const authService = new AuthService(db, appOptions);

  app.disable('x-powered-by');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || appOptions.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('CORS origin is not allowed'));
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use('/images', express.static('public/images'));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'auction-platform-api',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', createAuthRoutes(db, appOptions));
  app.use('/api/categories', createCategoryRoutes(db, authService));
  app.use('/api/auctions', createAuctionRoutes(db, authService));
  app.use('/api/watchlist', createWatchlistRoutes(db, authService));
  app.use('/api/notifications', createNotificationRoutes(db, authService));
  app.use('/api/admin', createAdminRoutes(db, authService));

  app.use((_req, _res, next) => {
    next(notFound('ROUTE_NOT_FOUND', 'Маршрут не найден'));
  });
  app.use(errorHandler);

  return app;
}
