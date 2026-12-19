# Backend платформы онлайн-аукционов

REST API для проведения английских онлайн-аукционов: участники делают повышающие ставки, побеждает автор максимальной ставки после окончания лота.

## Функциональность

- регистрация и вход пользователей;
- access token JWT и refresh token с серверным отзывом;
- роли `USER` и `ADMIN`, блокировка пользователей;
- категории лотов;
- создание, редактирование, публикация, отмена и завершение аукционов;
- приём ставок с проверкой минимального шага и времени окончания;
- автоматическое определение победителя;
- избранные аукционы;
- уведомления о новых ставках, перебитии ставки и завершении лота;
- административная статистика;
- единый формат ошибок и валидация входных данных.

## Стек

- Node.js 24+
- TypeScript
- Express
- PostgreSQL 16+
- `pg` — драйвер PostgreSQL;
- JWT + bcryptjs;
- Zod — валидация входных данных;
- Vitest + Supertest + pg-mem — автотесты API.

## Структура проекта

```text
migrations/              SQL-схема PostgreSQL
docs/api-contract.md     API-контракт, модель данных и бизнес-правила
docs/report-outline.md   Заготовка структуры пояснительной записки
src/
  app.ts                 Сборка Express-приложения и middleware
  config.ts              Конфигурация окружения
  db.ts                  Интерфейс БД, пул PostgreSQL и миграции
  errors.ts              Единый формат ошибок
  money.ts               Точные денежные вычисления через целые центы
  schemas.ts             Zod-схемы запросов
  serializers.ts         Преобразование строк БД в API-ответы
  middleware/auth.ts     JWT-аутентификация и проверка роли
  routes/                HTTP-маршруты
  services/              Бизнес-логика аутентификации и аукционов
tests/                   Сценарные тесты API
```

## Запуск PostgreSQL

Если PostgreSQL уже установлен, создайте базу и укажите `DATABASE_URL` в `.env`.

Локальный вариант через Docker:

```bash
docker compose up -d postgres
```

## Настройка

Скопируйте пример окружения:

```bash
cp .env.example .env
```

Заполните секреты в `.env`:

```dotenv
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/auction_platform
PORT=3000
JWT_ACCESS_SECRET=длинная-случайная-строка
JWT_REFRESH_SECRET=другая-длинная-случайная-строка
CORS_ORIGINS=http://localhost:5173
```

Для локального администратора можно дополнительно задать:

```dotenv
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=сильный-пароль
ADMIN_NAME=Администратор платформы
```

## Команды

```bash
npm install
npm run seed       # миграции + категории + администратор при наличии ADMIN_*
npm run dev        # разработка
npm test           # сценарные тесты API
npm run typecheck  # проверка TypeScript
npm run build      # сборка в dist/
npm start          # запуск production-сборки
npm audit          # аудит зависимостей
```

При старте приложения миграция `migrations/001_init.sql` применяется автоматически.

## Проверка

Текущее состояние проекта:

- `npm audit` — 0 уязвимостей;
- `npm run typecheck` — ошибок нет;
- `npm test` — 10 сценариев API пройдены;
- `npm run build` — production-сборка успешно создаётся.

Тесты используют `pg-mem` — PostgreSQL-совместимый эмулятор в памяти. Production-режим требует настоящий PostgreSQL через `DATABASE_URL`.

## Основные маршруты

| Метод | Путь | Назначение |
|---|---|---|
| `POST` | `/api/auth/register` | Регистрация |
| `POST` | `/api/auth/login` | Вход |
| `POST` | `/api/auth/refresh` | Обновление токенов |
| `GET` | `/api/auth/me` | Текущий пользователь |
| `GET` | `/api/categories` | Категории |
| `GET` | `/api/auctions` | Список аукционов |
| `POST` | `/api/auctions` | Создание лота |
| `POST` | `/api/auctions/:id/publish` | Публикация |
| `POST` | `/api/auctions/:id/bids` | Ставка |
| `POST` | `/api/auctions/:id/finish` | Завершение |
| `GET` | `/api/watchlist` | Избранное |
| `GET` | `/api/notifications` | Уведомления |
| `GET` | `/api/admin/stats` | Статистика |
| `GET` | `/api/health` | Проверка работоспособности |

Полный контракт с моделью данных, кодами ошибок и примерами: [`docs/api-contract.md`](docs/api-contract.md).

## Правила работы аукциона

1. Продавец создаёт лот в статусе `DRAFT`.
2. После публикации статус становится `ACTIVE`.
3. Первая ставка не может быть ниже стартовой цены.
4. Каждая следующая ставка должна быть не ниже текущей цены плюс минимальный шаг.
5. Продавец не может ставить на собственный лот.
6. После наступления `endsAt` активный лот можно завершить.
7. Победителем становится автор самой высокой ставки.
8. Статусы переходят по схеме `DRAFT → ACTIVE → FINISHED`; черновик или активный лот можно отменить.

## Безопасность

- пароли хранятся только в виде bcrypt-хешей;
- refresh token в базе сохраняется в виде SHA-256 хеша и отзывается после использования;
- секреты не зашиты в код и должны задаваться через переменные окружения;
- все SQL-запросы параметризованы;
- доступ к защищённым действиям проверяется через JWT и роль;
- входные данные валидируются Zod;
- CORS ограничивается списком разрешённых origin из окружения.

## Запуск на локальной Windows-машине (без Docker)

1. Установить PostgreSQL 17 (winget install PostgreSQL.PostgreSQL.17) и задать пароль `postgres`.
2. Создать кластер и базу (один раз):

   ```
   "%PGBIN%\initdb.exe" -D "%PGDATA%" -U postgres -E UTF8 --locale=C
   "%PGBIN%\pg_ctl.exe" -D "%PGDATA%" -l server.log -w start
   psql -U postgres -h localhost -c "CREATE DATABASE auction_platform;"
   psql -U postgres -h localhost -d auction_platform -f migrations/001_init.sql
   ```

3. Скопировать `.env.example` в `.env`, заполнить `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
4. `npm run seed` — администратор и категории; `node scripts/seed-demo-data.mjs` — демо-лоты и ставки (сервер должен работать).
5. `npm run build && node dist/index.js` — API на http://localhost:3000.

Фронтенд (папка `app`) автоматически переключается в live-режим при доступном backend и работает на демо-данных, если он недоступен.
