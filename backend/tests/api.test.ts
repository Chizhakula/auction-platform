import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import type { Express } from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { createMemoryDatabase } from './memoryDatabase';
import type { Database } from '../src/db';

const authOptions = {
  accessSecret: 'test-access-secret',
  refreshSecret: 'test-refresh-secret',
  accessTokenTtlSeconds: 900,
  refreshTokenTtlSeconds: 7 * 24 * 60 * 60,
  corsOrigins: ['http://localhost:5173'],
};

describe('Auction Platform API', () => {
  let db: Database;
  let app: Express;
  let adminToken = '';
  let sellerToken = '';
  let firstBidderToken = '';
  let secondBidderToken = '';
  let categoryId = '';
  let auctionId = '';
  let sellerRefreshToken = '';

  beforeAll(async () => {
    ({ db } = await createMemoryDatabase());
    app = await createApp(db, authOptions);

    await db.query(
      `INSERT INTO users (id, email, password_hash, full_name, role)
       VALUES ($1, $2, $3, $4, 'ADMIN')`,
      [
        randomUUID(),
        'admin@example.com',
        await bcrypt.hash('AdminPass123', 4),
        'Тестовый администратор',
      ],
    );

    const login = await request(app).post('/api/auth/login').send({
      email: 'admin@example.com',
      password: 'AdminPass123',
    });
    adminToken = login.body.tokens.accessToken;
  });

  afterAll(async () => {
    await db.close();
  });

  async function registerUser(email: string, fullName: string) {
    const response = await request(app).post('/api/auth/register').send({
      email,
      password: 'BuyerPass123',
      fullName,
    });
    expect(response.status).toBe(201);
    return response.body;
  }

  it('возвращает состояние работоспособности', async () => {
    const response = await request(app).get('/api/health');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      status: 'ok',
      service: 'auction-platform-api',
    });
  });

  it('регистрирует пользователей и обновляет refresh token только один раз', async () => {
    const seller = await registerUser('seller@example.com', 'Сергей Продавцов');
    const firstBidder = await registerUser('first@example.com', 'Иван Покупаев');
    const secondBidder = await registerUser('second@example.com', 'Мария Ставкова');

    sellerToken = seller.tokens.accessToken;
    sellerRefreshToken = seller.tokens.refreshToken;
    firstBidderToken = firstBidder.tokens.accessToken;
    secondBidderToken = secondBidder.tokens.accessToken;

    const refreshed = await request(app).post('/api/auth/refresh').send({
      refreshToken: sellerRefreshToken,
    });
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.tokens.accessToken).toBeTruthy();

    const reused = await request(app).post('/api/auth/refresh').send({
      refreshToken: sellerRefreshToken,
    });
    expect(reused.status).toBe(401);
    expect(reused.body.error.code).toBe('INVALID_REFRESH_TOKEN');
  });

  it('отклоняет неверный пароль и неавторизованный доступ', async () => {
    const login = await request(app).post('/api/auth/login').send({
      email: 'seller@example.com',
      password: 'WrongPass123',
    });
    expect(login.status).toBe(401);

    const me = await request(app).get('/api/auth/me');
    expect(me.status).toBe(401);
  });

  it('создаёт категорию только для администратора', async () => {
    const forbidden = await request(app)
      .post('/api/categories')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ name: 'Электроника', description: 'Техника' });
    expect(forbidden.status).toBe(403);

    const created = await request(app)
      .post('/api/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Электроника', description: 'Техника и гаджеты' });
    expect(created.status).toBe(201);
    categoryId = created.body.category.id;

    const duplicate = await request(app)
      .post('/api/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Электроника' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('CATEGORY_ALREADY_EXISTS');
  });

  it('скрывает черновик от чужих пользователей', async () => {
    const created = await request(app)
      .post('/api/auctions')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({
        title: 'Игровой ноутбук Example X15',
        description: 'Мощный ноутбук для учёбы, работы и игр. Состояние отличное.',
        categoryId,
        startPrice: '1000.00',
        minBidStep: '50.00',
        startsAt: new Date(Date.now() - 5000).toISOString(),
        endsAt: new Date(Date.now() + 1200).toISOString(),
      });

    expect(created.status).toBe(201);
    expect(created.body.auction.status).toBe('DRAFT');
    const draftAuctionId = created.body.auction.id;

    const sellerView = await request(app)
      .get(`/api/auctions/${draftAuctionId}`)
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(sellerView.status).toBe(200);

    const strangerView = await request(app)
      .get(`/api/auctions/${draftAuctionId}`)
      .set('Authorization', `Bearer ${firstBidderToken}`);
    expect(strangerView.status).toBe(404);

    const publicList = await request(app).get('/api/auctions');
    expect(publicList.body.items.some((item: any) => item.id === draftAuctionId)).toBe(false);
  });

  it('публикует аукцион и применяет бизнес-правила ставок', async () => {
    const created = await request(app)
      .post('/api/auctions')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({
        title: 'Игровой ноутбук Example X15',
        description: 'Мощный ноутбук для учёбы, работы и игр. Состояние отличное.',
        categoryId,
        startPrice: '1000.00',
        minBidStep: '50.00',
        startsAt: new Date(Date.now() - 5000).toISOString(),
        endsAt: new Date(Date.now() + 1600).toISOString(),
      });
    expect(created.status).toBe(201);
    auctionId = created.body.auction.id;

    const published = await request(app)
      .post(`/api/auctions/${auctionId}/publish`)
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(published.status).toBe(200);
    expect(published.body.auction.status).toBe('ACTIVE');

    const sellerBid = await request(app)
      .post(`/api/auctions/${auctionId}/bids`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ amount: '1100.00' });
    expect(sellerBid.status).toBe(409);
    expect(sellerBid.body.error.code).toBe('SELLER_CANNOT_BID');

    const firstBid = await request(app)
      .post(`/api/auctions/${auctionId}/bids`)
      .set('Authorization', `Bearer ${firstBidderToken}`)
      .send({ amount: '1000.00' });
    expect(firstBid.status).toBe(201);
    expect(firstBid.body.bid.amount).toBe('1000.00');

    const tooLow = await request(app)
      .post(`/api/auctions/${auctionId}/bids`)
      .set('Authorization', `Bearer ${secondBidderToken}`)
      .send({ amount: '1040.00' });
    expect(tooLow.status).toBe(409);
    expect(tooLow.body.error.code).toBe('BID_TOO_LOW');
    expect(tooLow.body.error.details.minimumAmount).toBe('1050.00');

    const secondBid = await request(app)
      .post(`/api/auctions/${auctionId}/bids`)
      .set('Authorization', `Bearer ${secondBidderToken}`)
      .send({ amount: '1500.00' });
    expect(secondBid.status, JSON.stringify(secondBid.body)).toBe(201);
    expect(secondBid.body.bid.amount).toBe('1500.00');

    const bids = await request(app).get(`/api/auctions/${auctionId}/bids`);
    expect(bids.status).toBe(200);
    expect(bids.body.total).toBe(2);
    expect(bids.body.items[0].amount).toBe('1500.00');

    const auction = await request(app).get(`/api/auctions/${auctionId}`);
    expect(auction.body.auction.currentPrice).toBe('1500.00');
  });

  it('добавляет лот в избранное и создаёт уведомления', async () => {
    const watch = await request(app)
      .post(`/api/watchlist/${auctionId}`)
      .set('Authorization', `Bearer ${secondBidderToken}`);
    expect(watch.status).toBe(201);

    const watchlist = await request(app)
      .get('/api/watchlist')
      .set('Authorization', `Bearer ${secondBidderToken}`);
    expect(watchlist.status).toBe(200);
    expect(watchlist.body.items.some((item: any) => item.id === auctionId)).toBe(true);

    const sellerNotifications = await request(app)
      .get('/api/notifications?onlyUnread=true')
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(sellerNotifications.status).toBe(200);
    expect(
      sellerNotifications.body.items.some((item: any) => item.type === 'NEW_BID'),
    ).toBe(true);

    const outbidNotifications = await request(app)
      .get('/api/notifications?onlyUnread=true')
      .set('Authorization', `Bearer ${firstBidderToken}`);
    expect(
      outbidNotifications.body.items.some((item: any) => item.type === 'OUTBID'),
    ).toBe(true);
  });

  it('завершает аукцион и определяет победителя', async () => {
    await new Promise((resolve) => setTimeout(resolve, 1700));

    const finished = await request(app)
      .post(`/api/auctions/${auctionId}/finish`)
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(finished.status).toBe(200);
    expect(finished.body.auction.status).toBe('FINISHED');
    expect(finished.body.auction.winnerName).toBe('Мария Ставкова');

    const bidAfterFinish = await request(app)
      .post(`/api/auctions/${auctionId}/bids`)
      .set('Authorization', `Bearer ${firstBidderToken}`)
      .send({ amount: '2000.00' });
    expect(bidAfterFinish.status).toBe(409);
    expect(bidAfterFinish.body.error.code).toBe('AUCTION_NOT_ACTIVE');
  });

  it('позволяет администратору видеть пользователей и статистику', async () => {
    const users = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(users.status).toBe(200);
    expect(users.body.total).toBe(4);

    const stats = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(stats.status).toBe(200);
    expect(stats.body).toMatchObject({
      users: 4,
      activeAuctions: 0,
      finishedAuctions: 1,
      bids: 2,
    });
  });

  it('блокирует пользователя и запрещает ему дальнейшую работу', async () => {
    const users = await request(app)
      .get('/api/admin/users?search=second')
      .set('Authorization', `Bearer ${adminToken}`);
    const target = users.body.items.find((item: any) => item.email === 'second@example.com');

    const blocked = await request(app)
      .patch(`/api/admin/users/${target.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'BLOCKED' });
    expect(blocked.status).toBe(200);
    expect(blocked.body.user.status).toBe('BLOCKED');

    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${secondBidderToken}`);
    expect(me.status).toBe(403);
    expect(me.body.error.code).toBe('ACCOUNT_BLOCKED');
  });
});
