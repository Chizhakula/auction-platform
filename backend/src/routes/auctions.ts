import { Router } from 'express';
import type { Database } from '../db';
import { asyncHandler, notFound } from '../errors';
import { optionalAuth, requireAuth } from '../middleware/auth';
import {
  auctionCreateSchema,
  auctionListSchema,
  auctionUpdateSchema,
  bidCreateSchema,
} from '../schemas';
import type { AuthService } from '../services/authService';
import { AuctionService } from '../services/auctionService';

export function createAuctionRoutes(db: Database, authService: AuthService): Router {
  const router = Router();
  const service = new AuctionService(db);
  const auth = requireAuth(authService);
  const optional = optionalAuth(authService);

  router.get(
    '/',
    optional,
    asyncHandler(async (req, res) => {
      const filters = auctionListSchema.parse(req.query);
      const result = await service.list(filters, req.user);
      res.status(200).json(result);
    }),
  );

  router.post(
    '/',
    auth,
    asyncHandler(async (req, res) => {
      const input = auctionCreateSchema.parse(req.body);
      const auction = await service.create(input, req.user!);
      res.status(201).json({ auction });
    }),
  );

  router.get(
    '/:id',
    optional,
    asyncHandler(async (req, res) => {
      const auction = await service.getById(req.params.id, req.user);
      res.status(200).json({ auction });
    }),
  );

  router.patch(
    '/:id',
    auth,
    asyncHandler(async (req, res) => {
      const input = auctionUpdateSchema.parse(req.body);
      const auction = await service.update(req.params.id, input, req.user!);
      res.status(200).json({ auction });
    }),
  );

  router.post(
    '/:id/publish',
    auth,
    asyncHandler(async (req, res) => {
      const auction = await service.publish(req.params.id, req.user!);
      res.status(200).json({ auction });
    }),
  );

  router.post(
    '/:id/cancel',
    auth,
    asyncHandler(async (req, res) => {
      const auction = await service.cancel(req.params.id, req.user!);
      res.status(200).json({ auction });
    }),
  );

  router.post(
    '/:id/finish',
    auth,
    asyncHandler(async (req, res) => {
      const auction = await service.finish(req.params.id, req.user!);
      res.status(200).json({ auction });
    }),
  );

  router.get(
    '/:id/bids',
    asyncHandler(async (req, res) => {
      const result = await service.listBids(req.params.id);
      res.status(200).json(result);
    }),
  );

  router.post(
    '/:id/bids',
    auth,
    asyncHandler(async (req, res) => {
      const input = bidCreateSchema.parse(req.body);
      const bid = await service.placeBid(req.params.id, input, req.user!);
      res.status(201).json({ bid });
    }),
  );

  router.all('*', (_req, _res, next) => {
    next(notFound('ROUTE_NOT_FOUND', 'Маршрут не найден'));
  });

  return router;
}
