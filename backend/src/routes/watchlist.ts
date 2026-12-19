import { Router } from 'express';
import type { Database } from '../db';
import { asyncHandler, notFound } from '../errors';
import { requireAuth } from '../middleware/auth';
import { paginationSchema } from '../schemas';
import { serializeAuction } from '../serializers';
import { AuctionService } from '../services/auctionService';
import type { AuthService } from '../services/authService';

export function createWatchlistRoutes(db: Database, authService: AuthService): Router {
  const router = Router();
  const auth = requireAuth(authService);
  const auctionService = new AuctionService(db);

  router.get(
    '/',
    auth,
    asyncHandler(async (req, res) => {
      const { page, limit } = paginationSchema.parse(req.query);
      const totalResult = await db.query(
        'SELECT COUNT(*)::int AS total FROM watchlist WHERE user_id = $1',
        [req.user!.id],
      );
      const total = Number(totalResult.rows[0]?.total ?? 0);
      const rows = await db.query(
        `SELECT a.*, seller_user.full_name AS seller_name, winner_user.full_name AS winner_name
         FROM watchlist w
         JOIN auctions a ON a.id = w.auction_id
         JOIN users seller_user ON seller_user.id = a.seller_id
         LEFT JOIN users winner_user ON winner_user.id = a.winner_id
         WHERE w.user_id = $1
           AND (a.status <> 'DRAFT' OR a.seller_id = $1)
         ORDER BY w.created_at DESC
         LIMIT $2 OFFSET $3`,
        [req.user!.id, limit, (page - 1) * limit],
      );

      res.status(200).json({
        items: rows.rows.map(serializeAuction),
        page,
        limit,
        total,
      });
    }),
  );

  router.post(
    '/:auctionId',
    auth,
    asyncHandler(async (req, res) => {
      await auctionService.getById(req.params.auctionId, req.user);
      const result = await db.query(
        `INSERT INTO watchlist (user_id, auction_id)
         VALUES ($1, $2)
         ON CONFLICT (user_id, auction_id) DO NOTHING`,
        [req.user!.id, req.params.auctionId],
      );

      res.status(result.rowCount && result.rowCount > 0 ? 201 : 200).json({
        auctionId: req.params.auctionId,
        inWatchlist: true,
      });
    }),
  );

  router.delete(
    '/:auctionId',
    auth,
    asyncHandler(async (req, res) => {
      await db.query('DELETE FROM watchlist WHERE user_id = $1 AND auction_id = $2', [
        req.user!.id,
        req.params.auctionId,
      ]);
      res.status(204).send();
    }),
  );

  router.all('*', (_req, _res, next) => {
    next(notFound('ROUTE_NOT_FOUND', 'Маршрут не найден'));
  });

  return router;
}
