import { randomUUID } from 'node:crypto';
import type { Database, Queryable } from '../db';
import {
  badRequest,
  conflict,
  notFound,
} from '../errors';
import { decimalToCents, centsToDecimal, normalizeDecimal } from '../money';
import type {
  AuctionCreateInput,
  AuctionListInput,
  AuctionUpdateInput,
  BidCreateInput,
} from '../schemas';
import { serializeAuction, serializeBid } from '../serializers';
import type { RequestUser } from '../middleware/auth';

type Row = Record<string, any>;

const AUCTION_SELECT = `
  SELECT
    a.*,
    seller_user.full_name AS seller_name,
    winner_user.full_name AS winner_name
  FROM auctions a
  JOIN users seller_user ON seller_user.id = a.seller_id
  LEFT JOIN users winner_user ON winner_user.id = a.winner_id
`;

export class AuctionService {
  constructor(private readonly db: Database) {}

  async list(filters: AuctionListInput, user?: RequestUser) {
    const conditions: string[] = [];
    const params: unknown[] = [];
    const addParam = (value: unknown) => {
      params.push(value);
      return `$${params.length}`;
    };

    if (filters.status) {
      conditions.push(`a.status = ${addParam(filters.status)}`);

      if (filters.status === 'DRAFT' && user?.role !== 'ADMIN') {
        if (!user) {
          conditions.push('1 = 0');
        } else {
          conditions.push(`a.seller_id = ${addParam(user.id)}`);
        }
      }
    } else if (user?.role !== 'ADMIN') {
      if (!user) {
        conditions.push(`a.status <> 'DRAFT'`);
      } else {
        conditions.push(`(a.status <> 'DRAFT' OR a.seller_id = ${addParam(user.id)})`);
      }
    }

    if (filters.categoryId) {
      conditions.push(`a.category_id = ${addParam(filters.categoryId)}`);
    }

    if (filters.search) {
      const search = `%${filters.search}%`;
      conditions.push(`(a.title ILIKE ${addParam(search)} OR a.description ILIKE ${addParam(search)})`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const totalResult = await this.db.query(
      `SELECT COUNT(*)::int AS total FROM auctions a ${where}`,
      params,
    );
    const total = Number(totalResult.rows[0]?.total ?? 0);

    const rowsResult = await this.db.query(
      `${AUCTION_SELECT}
       ${where}
       ORDER BY
         CASE a.status
           WHEN 'ACTIVE' THEN 0
           WHEN 'DRAFT' THEN 1
           ELSE 2
         END,
         a.ends_at ASC
       LIMIT ${addParam(filters.limit)}
       OFFSET ${addParam((filters.page - 1) * filters.limit)}`,
      params,
    );

    return {
      items: rowsResult.rows.map(serializeAuction),
      page: filters.page,
      limit: filters.limit,
      total,
    };
  }

  async create(input: AuctionCreateInput, seller: RequestUser) {
    const startPriceCents = decimalToCents(input.startPrice);
    const minBidStepCents = decimalToCents(input.minBidStep);

    if (startPriceCents < 0n) {
      throw badRequest('INVALID_START_PRICE', 'Стартовая цена не может быть отрицательной');
    }
    if (minBidStepCents <= 0n) {
      throw badRequest('INVALID_BID_STEP', 'Минимальный шаг ставки должен быть больше нуля');
    }
    if (input.endsAt <= input.startsAt) {
      throw badRequest('INVALID_AUCTION_TIME', 'Время окончания должно быть позже времени начала');
    }

    await this.ensureCategoryExists(input.categoryId);

    const id = randomUUID();
    const result = await this.db.query(
      `INSERT INTO auctions (
         id, seller_id, category_id, title, description, image_url,
         start_price, min_bid_step, starts_at, ends_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7::numeric, $8::numeric, $9, $10)
       RETURNING *`,
      [
        id,
        seller.id,
        input.categoryId,
        input.title,
        input.description,
        input.imageUrl ?? null,
        centsToDecimal(startPriceCents),
        centsToDecimal(minBidStepCents),
        input.startsAt,
        input.endsAt,
      ],
    );

    return serializeAuction({
      ...result.rows[0],
      seller_name: seller.fullName,
      winner_name: null,
    });
  }

  async getById(id: string, user?: RequestUser) {
    const row = await this.findAuctionRow(id, user);
    return serializeAuction(row);
  }

  async update(id: string, input: AuctionUpdateInput, user: RequestUser) {
    const current = await this.findAuctionRow(id, user);
    this.ensureAuctionOwnerOrAdmin(current, user);

    if (String(current.status) !== 'DRAFT') {
      throw conflict('AUCTION_NOT_DRAFT', 'Редактировать можно только лот в статусе DRAFT');
    }

    const nextTitle = input.title ?? String(current.title);
    const nextDescription = input.description ?? String(current.description);
    const nextImageUrl = input.imageUrl === undefined ? current.image_url : input.imageUrl;
    const nextCategoryId = input.categoryId ?? String(current.category_id);
    const nextStartPrice = input.startPrice ?? String(current.start_price);
    const nextMinBidStep = input.minBidStep ?? String(current.min_bid_step);
    const nextStartsAt = input.startsAt ?? new Date(String(current.starts_at));
    const nextEndsAt = input.endsAt ?? new Date(String(current.ends_at));

    const startPriceCents = decimalToCents(nextStartPrice);
    const minBidStepCents = decimalToCents(nextMinBidStep);

    if (startPriceCents < 0n) {
      throw badRequest('INVALID_START_PRICE', 'Стартовая цена не может быть отрицательной');
    }
    if (minBidStepCents <= 0n) {
      throw badRequest('INVALID_BID_STEP', 'Минимальный шаг ставки должен быть больше нуля');
    }
    if (nextEndsAt <= nextStartsAt) {
      throw badRequest('INVALID_AUCTION_TIME', 'Время окончания должно быть позже времени начала');
    }

    if (input.categoryId && input.categoryId !== String(current.category_id)) {
      await this.ensureCategoryExists(input.categoryId);
    }

    const bidsCount = await this.countBids(id);
    if (
      bidsCount > 0 &&
      (input.startPrice !== undefined || input.minBidStep !== undefined)
    ) {
      throw conflict('AUCTION_HAS_BIDS', 'Цену и шаг ставки нельзя изменить после первой ставки');
    }

    await this.db.query(
      `UPDATE auctions
       SET title = $2,
           description = $3,
           image_url = $4,
           category_id = $5,
           start_price = $6::numeric,
           min_bid_step = $7::numeric,
           starts_at = $8,
           ends_at = $9,
           updated_at = now()
       WHERE id = $1`,
      [
        id,
        nextTitle,
        nextDescription,
        nextImageUrl,
        nextCategoryId,
        centsToDecimal(startPriceCents),
        centsToDecimal(minBidStepCents),
        nextStartsAt,
        nextEndsAt,
      ],
    );

    return this.getById(id, user);
  }

  async publish(id: string, user: RequestUser) {
    const current = await this.findAuctionRow(id, user);
    this.ensureAuctionOwnerOrAdmin(current, user);

    if (String(current.status) !== 'DRAFT') {
      throw conflict('AUCTION_NOT_DRAFT', 'Опубликовать можно только лот в статусе DRAFT');
    }
    if (new Date(String(current.ends_at)) <= new Date()) {
      throw conflict('AUCTION_ALREADY_EXPIRED', 'Время окончания аукциона уже прошло');
    }

    await this.db.query(
      `UPDATE auctions
       SET status = 'ACTIVE', updated_at = now()
       WHERE id = $1 AND status = 'DRAFT'`,
      [id],
    );

    return this.getById(id, user);
  }

  async cancel(id: string, user: RequestUser) {
    const current = await this.findAuctionRow(id, user);
    this.ensureAuctionOwnerOrAdmin(current, user);

    if (!['DRAFT', 'ACTIVE'].includes(String(current.status))) {
      throw conflict('AUCTION_CANNOT_BE_CANCELLED', 'Отменить можно только активный или черновой лот');
    }

    await this.db.transaction(async (client) => {
      await client.query(
        `UPDATE auctions
         SET status = 'CANCELLED', updated_at = now()
         WHERE id = $1`,
        [id],
      );

      const recipients = await client.query(
        `SELECT DISTINCT bidder_id AS user_id
         FROM bids
         WHERE auction_id = $1
         UNION
         SELECT seller_id AS user_id
         FROM auctions
         WHERE id = $1`,
        [id],
      );

      for (const recipient of recipients.rows) {
        await this.createNotification(client, String(recipient.user_id), {
          type: 'AUCTION_CANCELLED',
          title: 'Аукцион отменён',
          message: `Лот «${String(current.title)}» отменён.`,
        });
      }
    });

    return this.getById(id, user);
  }

  async finish(id: string, user: RequestUser) {
    await this.findAuctionRow(id, user);
    this.ensureAuctionOwnerOrAdmin(await this.findAuctionRow(id, user), user);

    await this.db.transaction(async (client) => {
      const result = await client.query(
        `SELECT * FROM auctions a
         WHERE a.id = $1
         FOR UPDATE`,
        [id],
      );
      const auction = result.rows[0];

      if (!auction) {
        throw notFound('AUCTION_NOT_FOUND', 'Аукцион не найден');
      }
      if (String(auction.status) !== 'ACTIVE') {
        throw conflict('AUCTION_NOT_ACTIVE', 'Завершить можно только активный аукцион');
      }
      if (new Date(String(auction.ends_at)) > new Date()) {
        throw conflict('AUCTION_NOT_ENDED', 'Время окончания аукциона ещё не наступило');
      }

      const topBid = await client.query(
        `SELECT *
         FROM bids
         WHERE auction_id = $1
         ORDER BY amount DESC, created_at ASC
         LIMIT 1`,
        [id],
      );
      const winner = topBid.rows[0] ?? null;

      await client.query(
        `UPDATE auctions
         SET status = 'FINISHED',
             winner_id = $2,
             updated_at = now()
         WHERE id = $1`,
        [id, winner ? String(winner.bidder_id) : null],
      );

      await this.createNotification(client, String(auction.seller_id), {
        type: 'AUCTION_FINISHED',
        title: 'Аукцион завершён',
        message: winner
          ? `Лот «${String(auction.title)}» завершён. Победная ставка: ${normalizeDecimal(String(winner.amount))}.`
          : `Лот «${String(auction.title)}» завершён без ставок.`,
      });

      if (winner) {
        await this.createNotification(client, String(winner.bidder_id), {
          type: 'AUCTION_FINISHED',
          title: 'Вы победили в аукционе',
          message: `Ваша ставка на лот «${String(auction.title)}» оказалась победной.`,
        });
      }
    });

    return this.getById(id, user);
  }

  async finishExpired() {
    const result = await this.db.query(
      `WITH finished AS (
         UPDATE auctions a
         SET status = 'FINISHED',
             winner_id = (
               SELECT b.bidder_id
               FROM bids b
               WHERE b.auction_id = a.id
               ORDER BY b.amount DESC, b.created_at ASC
               LIMIT 1
             ),
             updated_at = now()
         WHERE a.status = 'ACTIVE' AND a.ends_at <= now()
         RETURNING a.id
       )
       SELECT COUNT(*)::int AS count FROM finished`,
    );
    return Number(result.rows[0]?.count ?? 0);
  }

  async listBids(auctionId: string) {
    await this.findAuctionRow(auctionId);
    const result = await this.db.query(
      `SELECT b.*, u.full_name AS bidder_name
       FROM bids b
       JOIN users u ON u.id = b.bidder_id
       WHERE b.auction_id = $1
       ORDER BY b.amount DESC, b.created_at ASC`,
      [auctionId],
    );

    return {
      items: result.rows.map(serializeBid),
      total: result.rowCount ?? result.rows.length,
    };
  }

  async placeBid(auctionId: string, input: BidCreateInput, bidder: RequestUser) {
    const amountCents = decimalToCents(input.amount);
    if (amountCents <= 0n) {
      throw badRequest('INVALID_BID_AMOUNT', 'Сумма ставки должна быть больше нуля');
    }

    const bid = await this.db.transaction(async (client) => {
      // Блокируем только строку лота: FOR UPDATE несовместим с внешним соединением
      // в AUCTION_SELECT (LEFT JOIN winner_user) на реальном PostgreSQL.
      const auctionResult = await client.query(
        `SELECT * FROM auctions a
         WHERE a.id = $1
         FOR UPDATE`,
        [auctionId],
      );
      const auction = auctionResult.rows[0];

      if (!auction) {
        throw notFound('AUCTION_NOT_FOUND', 'Аукцион не найден');
      }
      if (String(auction.status) !== 'ACTIVE') {
        throw conflict('AUCTION_NOT_ACTIVE', 'Ставки принимаются только на активный аукцион');
      }

      const now = new Date();
      const startsAt = new Date(String(auction.starts_at));
      const endsAt = new Date(String(auction.ends_at));
      if (now < startsAt || now > endsAt) {
        throw conflict('AUCTION_NOT_ACCEPTING_BIDS', 'Аукцион сейчас не принимает ставки');
      }
      if (String(auction.seller_id) === bidder.id) {
        throw conflict('SELLER_CANNOT_BID', 'Продавец не может делать ставки на собственный лот');
      }

      const topBidResult = await client.query(
        `SELECT *
         FROM bids
         WHERE auction_id = $1
         ORDER BY amount DESC, created_at ASC
         LIMIT 1`,
        [auctionId],
      );
      const topBid = topBidResult.rows[0] ?? null;

      const minimumCents = topBid
        ? decimalToCents(String(topBid.amount)) + decimalToCents(String(auction.min_bid_step))
        : decimalToCents(String(auction.start_price));

      if (amountCents < minimumCents) {
        throw conflict(
          'BID_TOO_LOW',
          `Минимально возможная ставка: ${centsToDecimal(minimumCents)}`,
          { minimumAmount: centsToDecimal(minimumCents) },
        );
      }

      const bidId = randomUUID();
      const createdBid = await client.query(
        `INSERT INTO bids (id, auction_id, bidder_id, amount)
         VALUES ($1, $2, $3, $4::numeric)
         RETURNING *`,
        [bidId, auctionId, bidder.id, centsToDecimal(amountCents)],
      );

      await client.query(
        `UPDATE auctions
         SET current_price = $2::numeric, updated_at = now()
         WHERE id = $1`,
        [auctionId, centsToDecimal(amountCents)],
      );

      await this.createNotification(client, String(auction.seller_id), {
        type: 'NEW_BID',
        title: 'Новая ставка',
        message: `На лот «${String(auction.title)}» поступила ставка ${centsToDecimal(amountCents)}.`,
      });

      if (topBid && String(topBid.bidder_id) !== bidder.id) {
        await this.createNotification(client, String(topBid.bidder_id), {
          type: 'OUTBID',
          title: 'Вашу ставку перебили',
          message: `На лот «${String(auction.title)}» появилась ставка ${centsToDecimal(amountCents)}.`,
        });
      }

      return {
        ...createdBid.rows[0],
        bidder_name: bidder.fullName,
      };
    });

    return serializeBid(bid);
  }

  private async findAuctionRow(id: string, user?: RequestUser): Promise<Row> {
    const result = await this.db.query(`${AUCTION_SELECT} WHERE a.id = $1`, [id]);
    const row = result.rows[0];
    if (!row) {
      throw notFound('AUCTION_NOT_FOUND', 'Аукцион не найден');
    }

    if (String(row.status) === 'DRAFT' && user?.role !== 'ADMIN' && String(row.seller_id) !== user?.id) {
      throw notFound('AUCTION_NOT_FOUND', 'Аукцион не найден');
    }

    return row;
  }

  private ensureAuctionOwnerOrAdmin(auction: Row, user: RequestUser) {
    if (user.role !== 'ADMIN' && String(auction.seller_id) !== user.id) {
      throw notFound('AUCTION_NOT_FOUND', 'Аукцион не найден');
    }
  }

  private async ensureCategoryExists(categoryId: string) {
    const result = await this.db.query('SELECT id FROM categories WHERE id = $1', [categoryId]);
    if (!result.rows[0]) {
      throw notFound('CATEGORY_NOT_FOUND', 'Категория не найдена');
    }
  }

  private async countBids(auctionId: string): Promise<number> {
    const result = await this.db.query(
      'SELECT COUNT(*)::int AS count FROM bids WHERE auction_id = $1',
      [auctionId],
    );
    return Number(result.rows[0]?.count ?? 0);
  }

  private async createNotification(
    client: Queryable,
    userId: string,
    input: { type: string; title: string; message: string },
  ) {
    await client.query(
      `INSERT INTO notifications (id, user_id, type, title, message)
       VALUES ($1, $2, $3, $4, $5)`,
      [randomUUID(), userId, input.type, input.title, input.message],
    );
  }
}
