import { Router } from 'express';
import type { Database } from '../db';
import { asyncHandler, conflict, notFound } from '../errors';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { paginationSchema, userStatusSchema } from '../schemas';
import { serializeUser } from '../serializers';
import type { AuthService } from '../services/authService';

export function createAdminRoutes(db: Database, authService: AuthService): Router {
  const router = Router();
  const adminOnly = [requireAuth(authService), requireAdmin];

  router.get(
    '/users',
    ...adminOnly,
    asyncHandler(async (req, res) => {
      const { page, limit } = paginationSchema.parse(req.query);
      const totalResult = await db.query('SELECT COUNT(*)::int AS total FROM users');
      const total = Number(totalResult.rows[0]?.total ?? 0);
      const rows = await db.query(
        `SELECT * FROM users
         ORDER BY created_at DESC
         LIMIT $1 OFFSET $2`,
        [limit, (page - 1) * limit],
      );

      res.status(200).json({ items: rows.rows.map(serializeUser), page, limit, total });
    }),
  );

  router.patch(
    '/users/:id/status',
    ...adminOnly,
    asyncHandler(async (req, res) => {
      const input = userStatusSchema.parse(req.body);
      const current = await db.query('SELECT * FROM users WHERE id = $1', [req.params.id]);
      if (!current.rows[0]) {
        throw notFound('USER_NOT_FOUND', 'Пользователь не найден');
      }
      if (String(current.rows[0].role) === 'ADMIN' && input.status === 'BLOCKED') {
        throw conflict('ADMIN_CANNOT_BE_BLOCKED', 'Администратора нельзя заблокировать');
      }

      const result = await db.query(
        `UPDATE users
         SET status = $2, updated_at = now()
         WHERE id = $1
         RETURNING *`,
        [req.params.id, input.status],
      );
      res.status(200).json({ user: serializeUser(result.rows[0]) });
    }),
  );

  router.get(
    '/stats',
    ...adminOnly,
    asyncHandler(async (_req, res) => {
      const result = await db.query(`
        SELECT
          (SELECT COUNT(*)::int FROM users) AS users,
          (SELECT COUNT(*)::int FROM auctions WHERE status = 'ACTIVE') AS active_auctions,
          (SELECT COUNT(*)::int FROM auctions WHERE status = 'FINISHED') AS finished_auctions,
          (SELECT COUNT(*)::int FROM bids) AS bids
      `);
      const row = result.rows[0];
      res.status(200).json({
        users: Number(row.users),
        activeAuctions: Number(row.active_auctions),
        finishedAuctions: Number(row.finished_auctions),
        bids: Number(row.bids),
      });
    }),
  );

  return router;
}
