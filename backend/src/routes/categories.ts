import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import type { Database } from '../db';
import { asyncHandler, conflict, notFound } from '../errors';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { categoryCreateSchema, categoryUpdateSchema } from '../schemas';
import { serializeCategory } from '../serializers';
import type { AuthService } from '../services/authService';

export function createCategoryRoutes(db: Database, authService: AuthService): Router {
  const router = Router();
  const adminOnly = [requireAuth(authService), requireAdmin];

  router.get(
    '/',
    asyncHandler(async (_req, res) => {
      const result = await db.query('SELECT * FROM categories ORDER BY name ASC');
      res.status(200).json({ items: result.rows.map(serializeCategory) });
    }),
  );

  router.post(
    '/',
    ...adminOnly,
    asyncHandler(async (req, res) => {
      const input = categoryCreateSchema.parse(req.body);
      const existing = await db.query('SELECT id FROM categories WHERE name = $1', [input.name]);
      if (existing.rowCount && existing.rowCount > 0) {
        throw conflict('CATEGORY_ALREADY_EXISTS', 'Категория с таким названием уже существует');
      }

      const id = randomUUID();
      const result = await db.query(
        'INSERT INTO categories (id, name, description) VALUES ($1, $2, $3) RETURNING *',
        [id, input.name, input.description ?? null],
      );
      res.status(201).json({ category: serializeCategory(result.rows[0]) });
    }),
  );

  router.patch(
    '/:id',
    ...adminOnly,
    asyncHandler(async (req, res) => {
      const input = categoryUpdateSchema.parse(req.body);
      const current = await db.query('SELECT * FROM categories WHERE id = $1', [req.params.id]);
      if (!current.rows[0]) {
        throw notFound('CATEGORY_NOT_FOUND', 'Категория не найдена');
      }

      if (input.name && input.name !== String(current.rows[0].name)) {
        const duplicate = await db.query('SELECT id FROM categories WHERE name = $1 AND id <> $2', [
          input.name,
          req.params.id,
        ]);
        if (duplicate.rowCount && duplicate.rowCount > 0) {
          throw conflict('CATEGORY_ALREADY_EXISTS', 'Категория с таким названием уже существует');
        }
      }

      const result = await db.query(
        `UPDATE categories
         SET name = COALESCE($2, name),
             description = CASE WHEN $3::boolean THEN $4 ELSE description END
         WHERE id = $1
         RETURNING *`,
        [
          req.params.id,
          input.name ?? null,
          input.description !== undefined,
          input.description ?? null,
        ],
      );
      res.status(200).json({ category: serializeCategory(result.rows[0]) });
    }),
  );

  router.delete(
    '/:id',
    ...adminOnly,
    asyncHandler(async (req, res) => {
      const used = await db.query('SELECT id FROM auctions WHERE category_id = $1 LIMIT 1', [req.params.id]);
      if (used.rowCount && used.rowCount > 0) {
        throw conflict('CATEGORY_IN_USE', 'К категории привязаны лоты, удаление невозможно');
      }

      const result = await db.query('DELETE FROM categories WHERE id = $1', [req.params.id]);
      if (!result.rowCount) {
        throw notFound('CATEGORY_NOT_FOUND', 'Категория не найдена');
      }
      res.status(204).send();
    }),
  );

  return router;
}
