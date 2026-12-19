# Auction Platform — платформа проведения онлайн-аукционов

Курсовой проект: backend для платформы онлайн-аукционов (английский аукцион)
с веб-интерфейсом. Backend — Node.js + Express + TypeScript + PostgreSQL:
JWT-аутентификация (access/refresh), роли USER/ADMIN, категории, лоты,
транзакционное размещение ставок с блокировкой строки лота, избранное,
уведомления, раздача изображений.

## Структура

- `backend/` — REST API (Express + PostgreSQL). Спецификация: `backend/docs/api-contract.md`
- `frontend/` — React + TypeScript + Vite + Tailwind. Работает в двух режимах:
  **live** (данные из backend, бейдж «LIVE · PostgreSQL») и **демо** (локальные
  данные, если backend недоступен)
- `start-platform.bat` — запуск PostgreSQL + backend на локальной Windows-машине

## Быстрый старт

1. PostgreSQL 17, база `auction_platform`, миграция `backend/migrations/001_init.sql`
2. `backend/.env` по образцу `.env.example`, затем:
   ```bash
   cd backend && npm install && npm run seed && npm run build && node dist/index.js
   ```
3. Демо-лоты и ставки (сервер должен работать): `node backend/scripts/seed-demo-data.mjs`
4. Фронтенд: `cd frontend && npm install && npm run dev`

Демо-доступ: `shabit@example.com` / `shabit123` (покупатель-продавец),
`bidder@example.com` / `bidder123` (второй участник торгов),
админ задаётся через `ADMIN_EMAIL`/`ADMIN_PASSWORD` в `.env`.

## Тесты

```bash
cd backend && npm test
```

Интересный кейс: мок-база в тестах (pg-mem) не воспроизводит ограничение
реального PostgreSQL на `FOR UPDATE` с внешним соединением — баг пойман
только при интеграционном запуске на живой БД (исправлен в `auctionService`).
