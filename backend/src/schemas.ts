import { z } from 'zod';

export const uuidSchema = z.string().uuid();

export const moneySchema = z
  .string()
  .trim()
  .regex(/^\d+(?:\.\d{1,2})?$/, 'Денежное значение должно содержать не больше двух знаков после запятой');

const emailSchema = z.string().trim().toLowerCase().email('Некорректный email');
const passwordSchema = z.string().min(8, 'Пароль должен содержать минимум 8 символов').max(72);
const fullNameSchema = z.string().trim().min(2).max(255);

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  fullName: fullNameSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(20),
});

export const categoryCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).optional().nullable(),
});

export const categoryUpdateSchema = categoryCreateSchema.partial();

const isoDateSchema = z.coerce.date();

export const auctionCreateSchema = z.object({
  title: z.string().trim().min(3).max(255),
  description: z.string().trim().min(10).max(10000),
  imageUrl: z.string().trim().url().max(2048).optional().nullable(),
  categoryId: uuidSchema,
  startPrice: moneySchema,
  minBidStep: moneySchema,
  startsAt: isoDateSchema,
  endsAt: isoDateSchema,
});

export const auctionUpdateSchema = auctionCreateSchema.partial();

export const bidCreateSchema = z.object({
  amount: moneySchema,
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const auctionListSchema = paginationSchema.extend({
  status: z.enum(['DRAFT', 'ACTIVE', 'FINISHED', 'CANCELLED']).optional(),
  categoryId: uuidSchema.optional(),
  search: z.string().trim().max(255).optional(),
});

export const notificationsListSchema = paginationSchema.extend({
  onlyUnread: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => value === 'true'),
});

export const userStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'BLOCKED']),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshInput = z.infer<typeof refreshSchema>;
export type CategoryCreateInput = z.infer<typeof categoryCreateSchema>;
export type CategoryUpdateInput = z.infer<typeof categoryUpdateSchema>;
export type AuctionCreateInput = z.infer<typeof auctionCreateSchema>;
export type AuctionUpdateInput = z.infer<typeof auctionUpdateSchema>;
export type BidCreateInput = z.infer<typeof bidCreateSchema>;
export type AuctionListInput = z.infer<typeof auctionListSchema>;
export type NotificationsListInput = z.infer<typeof notificationsListSchema>;
