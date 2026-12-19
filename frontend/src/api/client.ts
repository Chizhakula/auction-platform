// Клиент REST API backend платформы аукционов (Node.js + Express + PostgreSQL).
// При недоступности сервера интерфейс автоматически переключается на демо-данные.

export const API_BASE = 'http://localhost:3000/api';

export interface ApiTokens {
  accessToken: string;
  refreshToken: string;
}

export interface ApiUser {
  id: string;
  email: string;
  fullName: string;
  role: 'USER' | 'ADMIN';
}

export interface ApiCategory {
  id: string;
  name: string;
  description: string | null;
}

export interface ApiAuction {
  id: string;
  title: string;
  description: string;
  imageUrl: string | null;
  sellerId: string;
  sellerName?: string;
  categoryId: string;
  startPrice: string;
  minBidStep: string;
  currentPrice: string | null;
  startsAt: string | null;
  endsAt: string | null;
  status: 'DRAFT' | 'ACTIVE' | 'FINISHED' | 'CANCELLED';
  winnerId: string | null;
  winnerName: string | null;
}

export interface ApiBid {
  id: string;
  auctionId: string;
  bidderId: string;
  bidderName: string;
  amount: string;
  createdAt: string | null;
}

export interface ApiNotification {
  id: string;
  type: 'NEW_BID' | 'OUTBID' | 'AUCTION_FINISHED' | 'AUCTION_CANCELLED';
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string | null;
}

const DEMO_EMAIL = 'shabit@example.com';
const DEMO_PASSWORD = 'shabit123';
const TOKENS_KEY = 'aurum_tokens';

export function loadTokens(): ApiTokens | null {
  try {
    const raw = localStorage.getItem(TOKENS_KEY);
    return raw ? (JSON.parse(raw) as ApiTokens) : null;
  } catch {
    return null;
  }
}

export function saveTokens(tokens: ApiTokens | null): void {
  if (tokens) localStorage.setItem(TOKENS_KEY, JSON.stringify(tokens));
  else localStorage.removeItem(TOKENS_KEY);
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; auth?: boolean } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const tokens = loadTokens();
  if (options.auth && tokens) headers['Authorization'] = `Bearer ${tokens.accessToken}`;

  const res = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (res.status === 204) return undefined as T;

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = data as { error?: { code?: string; message?: string } };
    throw new ApiError(res.status, err.error?.code ?? 'UNKNOWN', err.error?.message ?? `HTTP ${res.status}`);
  }
  return data as T;
}

/** Проверяет, жив ли backend. */
export async function pingBackend(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/categories`, { signal: AbortSignal.timeout(3000) });
    return res.ok;
  } catch {
    return false;
  }
}

/** Входит под демо-пользователем, при первом запуске — регистрирует его. */
export async function ensureDemoUser(): Promise<ApiUser> {
  const tryLogin = () =>
    request<{ user: ApiUser; tokens: ApiTokens }>('/auth/login', {
      method: 'POST',
      body: { email: DEMO_EMAIL, password: DEMO_PASSWORD },
    });

  let result: { user: ApiUser; tokens: ApiTokens };
  try {
    result = await tryLogin();
  } catch (e) {
    if (e instanceof ApiError && e.code === 'INVALID_CREDENTIALS') {
      result = await request('/auth/register', {
        method: 'POST',
        body: { email: DEMO_EMAIL, password: DEMO_PASSWORD, fullName: 'шабит' },
      });
    } else {
      throw e;
    }
  }
  saveTokens(result.tokens);
  return result.user;
}

export const api = {
  listCategories: () => request<{ items: ApiCategory[] }>('/categories'),

  listAuctions: (params: { search?: string; categoryId?: string; status?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.categoryId) qs.set('categoryId', params.categoryId);
    if (params.status) qs.set('status', params.status);
    qs.set('limit', '100');
    return request<{ items: ApiAuction[]; total: number }>(`/auctions?${qs.toString()}`);
  },

  getAuction: (id: string) => request<{ auction: ApiAuction }>(`/auctions/${id}`),

  listBids: (auctionId: string) =>
    request<{ items: ApiBid[]; total: number }>(`/auctions/${auctionId}/bids?limit=100`),

  placeBid: (auctionId: string, amount: string) =>
    request<{ bid: ApiBid }>(`/auctions/${auctionId}/bids`, {
      method: 'POST',
      body: { amount },
      auth: true,
    }),

  listWatchlist: () =>
    request<{ items: ApiAuction[] }>('/watchlist?limit=100', { auth: true }),

  addToWatchlist: (auctionId: string) =>
    request(`/watchlist/${auctionId}`, { method: 'POST', auth: true }),

  removeFromWatchlist: (auctionId: string) =>
    request(`/watchlist/${auctionId}`, { method: 'DELETE', auth: true }),

  listNotifications: () =>
    request<{ items: ApiNotification[]; total: number }>('/notifications?limit=100', { auth: true }),

  readAllNotifications: () => request('/notifications/read-all', { method: 'POST', auth: true }),
};
