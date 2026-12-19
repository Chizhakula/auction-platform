import { Router } from 'express';
import type { Database } from '../db';
import { asyncHandler, notFound } from '../errors';
import { requireAuth } from '../middleware/auth';
import { notificationsListSchema } from '../schemas';
import { serializeNotification } from '../serializers';
import type { AuthService } from '../services/authService';

export function createNotificationRoutes(db: Database, authService: AuthService): Router {
  const router = Router();
  const auth = requireAuth(authService);

  router.get(
    '/',
    auth,
    asyncHandler(async (req, res) => {
      const filters = notificationsListSchema.parse(req.query);
      const conditions = ['user_id = $1'];
      const params: unknown[] = [req.user!.id];

      if (filters.onlyUnread) {
        conditions.push('is_read = false');
      }

      const where = `WHERE ${conditions.join(' AND ')}`;
      const totalResult = await db.query(
        `SELECT COUNT(*)::int AS total FROM notifications ${where}`,
        params,
      );
      const total = Number(totalResult.rows[0]?.total ?? 0);
      const rows = await db.query(
        `SELECT * FROM notifications ${where}
         ORDER BY created_at DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, filters.limit, (filters.page - 1) * filters.limit],
      );

      res.status(200).json({
        items: rows.rows.map(serializeNotification),
        page: filters.page,
        limit: filters.limit,
        total,
      });
    }),
  );

  router.patch(
    '/:id/read',
    auth,
    asyncHandler(async (req, res) => {
      const result = await db.query(
        `UPDATE notifications
         SET is_read = true
         WHERE id = $1 AND user_id = $2
         RETURNING *`,
        [req.params.id, req.user!.id],
      );
      if (!result.rows[0]) {
        throw notFound('NOTIFICATION_NOT_FOUND', 'Уведомление не найдено');
      }
      res.status(200).json({ notification: serializeNotification(result.rows[0]) });
    }),
  );

  router.post(
    '/read-all',
    auth,
    asyncHandler(async (req, res) => {
      const result = await db.query(
        `UPDATE notifications
         SET is_read = true
         WHERE user_id = $1 AND is_read = false`,
        [req.user!.id],
      );
      res.status(200).json({ updated: result.rowCount ?? 0 });
    }),
  );

  return router;
}
