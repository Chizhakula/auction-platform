import { Router } from 'express';
import { asyncHandler } from '../errors';
import { requireAuth } from '../middleware/auth';
import type { AuthOptions } from '../services/authService';
import { AuthService } from '../services/authService';
import type { Database } from '../db';
import { loginSchema, refreshSchema, registerSchema } from '../schemas';

export function createAuthRoutes(db: Database, options: AuthOptions): Router {
  const router = Router();
  const authService = new AuthService(db, options);

  router.post(
    '/register',
    asyncHandler(async (req, res) => {
      const input = registerSchema.parse(req.body);
      const result = await authService.register(input);
      res.status(201).json(result);
    }),
  );

  router.post(
    '/login',
    asyncHandler(async (req, res) => {
      const input = loginSchema.parse(req.body);
      const result = await authService.login(input);
      res.status(200).json(result);
    }),
  );

  router.post(
    '/refresh',
    asyncHandler(async (req, res) => {
      const input = refreshSchema.parse(req.body);
      const result = await authService.refresh(input.refreshToken);
      res.status(200).json(result);
    }),
  );

  router.post(
    '/logout',
    asyncHandler(async (req, res) => {
      const input = refreshSchema.parse(req.body);
      await authService.logout(input.refreshToken);
      res.status(204).send();
    }),
  );

  router.get(
    '/me',
    requireAuth(authService),
    asyncHandler(async (req, res) => {
      const user = await authService.getUserById(req.user!.id);
      res.status(200).json({
        user: {
          id: String(user.id),
          email: String(user.email),
          fullName: String(user.full_name),
          role: String(user.role),
          status: String(user.status),
        },
      });
    }),
  );

  return router;
}
