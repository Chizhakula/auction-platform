import { normalizeDecimal } from './money';

type Row = Record<string, any>;

function money(value: unknown): string {
  return normalizeDecimal(String(value));
}

function dateToIso(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function serializeUser(row: Row) {
  return {
    id: String(row.id),
    email: String(row.email),
    fullName: String(row.full_name),
    role: String(row.role) as 'USER' | 'ADMIN',
    status: String(row.status) as 'ACTIVE' | 'BLOCKED',
    createdAt: dateToIso(row.created_at),
    updatedAt: dateToIso(row.updated_at),
  };
}

export function serializeCategory(row: Row) {
  return {
    id: String(row.id),
    name: String(row.name),
    description: row.description === null ? null : String(row.description),
  };
}

export function serializeAuction(row: Row) {
  return {
    id: String(row.id),
    title: String(row.title),
    description: String(row.description),
    imageUrl: row.image_url === null ? null : String(row.image_url),
    sellerId: String(row.seller_id),
    sellerName: row.seller_name === null || row.seller_name === undefined
      ? undefined
      : String(row.seller_name),
    categoryId: String(row.category_id),
    startPrice: money(row.start_price),
    minBidStep: money(row.min_bid_step),
    currentPrice: row.current_price === null ? null : money(row.current_price),
    startsAt: dateToIso(row.starts_at),
    endsAt: dateToIso(row.ends_at),
    status: String(row.status) as 'DRAFT' | 'ACTIVE' | 'FINISHED' | 'CANCELLED',
    winnerId: row.winner_id === null ? null : String(row.winner_id),
    winnerName: row.winner_name === null || row.winner_name === undefined
      ? null
      : String(row.winner_name),
    createdAt: dateToIso(row.created_at),
    updatedAt: dateToIso(row.updated_at),
  };
}

export function serializeBid(row: Row) {
  return {
    id: String(row.id),
    auctionId: String(row.auction_id),
    bidderId: String(row.bidder_id),
    bidderName: String(row.bidder_name),
    amount: money(row.amount),
    createdAt: dateToIso(row.created_at),
  };
}

export function serializeNotification(row: Row) {
  return {
    id: String(row.id),
    type: String(row.type) as 'NEW_BID' | 'OUTBID' | 'AUCTION_FINISHED' | 'AUCTION_CANCELLED',
    title: String(row.title),
    message: String(row.message),
    isRead: Boolean(row.is_read),
    createdAt: dateToIso(row.created_at),
  };
}
