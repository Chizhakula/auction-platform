# API-контракт backend платформы онлайн-аукционов

## 1. Общие положения

- Тип аукциона: английский — побеждает участник с наибольшей ставкой.
- Базовый URL: `/api`.
- Формат запросов и ответов: JSON, кодировка UTF-8.
- Даты передаются в формате ISO 8601, например `2026-12-18T21:00:00.000Z`.
- Денежные значения сериализуются строками с двумя десятичными знаками, чтобы исключить ошибки двоичного представления чисел.
- Идентификаторы сущностей: UUIDv4.
- Ошибки возвращаются в едином виде:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Некорректные данные запроса",
    "details": []
  }
}
```

Основные коды ошибок:

| HTTP | Код | Когда возникает |
|---:|---|---|
| 400 | `VALIDATION_ERROR` | Некорректное тело запроса или параметры |
| 401 | `UNAUTHORIZED` | Отсутствует или просрочен токен доступа |
| 403 | `FORBIDDEN` | Пользователь не имеет роли или статуса для действия |
| 404 | `NOT_FOUND` | Сущность не найдена |
| 409 | `BUSINESS_RULE_VIOLATION` | Нарушено бизнес-правило аукциона |
| 500 | `INTERNAL_ERROR` | Непредвиденная серверная ошибка |

## 2. Модель данных

### User

| Поле | Тип | Описание |
|---|---|---|
| `id` | UUID | Идентификатор |
| `email` | string | Уникальный email |
| `fullName` | string | Имя пользователя |
| `role` | `USER` \| `ADMIN` | Роль |
| `status` | `ACTIVE` \| `BLOCKED` | Статус учётной записи |
| `createdAt` | ISO datetime | Дата регистрации |
| `updatedAt` | ISO datetime | Дата обновления |

Пароль хранится только в виде bcrypt-хеша и в API не возвращается.

### Category

| Поле | Тип | Описание |
|---|---|---|
| `id` | UUID | Идентификатор |
| `name` | string | Уникальное название |
| `description` | string \| null | Описание |

### Auction

| Поле | Тип | Описание |
|---|---|---|
| `id` | UUID | Идентификатор лота |
| `title` | string | Название |
| `description` | string | Описание |
| `imageUrl` | string \| null | Изображение |
| `sellerId` | UUID | Продавец |
| `sellerName` | string | Имя продавца в публичном ответе |
| `categoryId` | UUID | Категория |
| `startPrice` | decimal string | Стартовая цена |
| `minBidStep` | decimal string | Минимальный шаг повышения |
| `currentPrice` | decimal string \| null | Текущая цена; `null`, пока ставок не было |
| `startsAt` | ISO datetime | Время начала приёма ставок |
| `endsAt` | ISO datetime | Время окончания |
| `status` | `DRAFT` \| `ACTIVE` \| `FINISHED` \| `CANCELLED` | Статус лота |
| `winnerId` | UUID \| null | Победитель после завершения |
| `winnerName` | string \| null | Имя победителя после завершения |
| `createdAt` | ISO datetime | Дата создания |
| `updatedAt` | ISO datetime | Дата обновления |

Переходы статусов:

```text
DRAFT → ACTIVE → FINISHED
DRAFT → CANCELLED
ACTIVE → CANCELLED
```

### Bid

| Поле | Тип | Описание |
|---|---|---|
| `id` | UUID | Идентификатор ставки |
| `auctionId` | UUID | Лот |
| `bidderId` | UUID | Участник |
| `bidderName` | string | Имя участника |
| `amount` | decimal string | Сумма ставки |
| `createdAt` | ISO datetime | Дата ставки |

### Notification

| Поле | Тип | Описание |
|---|---|---|
| `id` | UUID | Идентификатор |
| `type` | `NEW_BID` \| `OUTBID` \| `AUCTION_FINISHED` \| `AUCTION_CANCELLED` | Тип события |
| `title` | string | Заголовок |
| `message` | string | Текст |
| `isRead` | boolean | Прочитано ли уведомление |
| `createdAt` | ISO datetime | Дата создания |

## 3. Аутентификация

Используются:

- access token JWT — 15 минут, передаётся в заголовке `Authorization: Bearer <token>`;
- refresh token — 7 дней, хранится на сервере в виде SHA-256 хеша и используется для обновления пары токенов.

### Регистрация

`POST /api/auth/register`

Запрос:

```json
{
  "email": "buyer@example.com",
  "password": "StrongPass123",
  "fullName": "Иван Покупатель"
}
```

Правила: корректный email, пароль от 8 до 72 символов, имя от 2 до 255 символов.

Ответ `201 Created`:

```json
{
  "user": { "id": "...", "email": "buyer@example.com", "fullName": "Иван Покупатель", "role": "USER", "status": "ACTIVE" },
  "tokens": { "accessToken": "...", "refreshToken": "..." }
}
```

Если email занят: `409` с кодом `EMAIL_ALREADY_EXISTS`.

### Вход

`POST /api/auth/login`

Запрос:

```json
{
  "email": "buyer@example.com",
  "password": "StrongPass123"
}
```

Ответ аналогичен регистрации. Неверные учётные данные и заблокированный аккаунт возвращают `401 INVALID_CREDENTIALS` без уточнения причины.

### Текущий пользователь

`GET /api/auth/me`

Требуется access token. Ответ `200 OK` содержит объект `user`.

### Обновление токенов

`POST /api/auth/refresh`

Запрос:

```json
{ "refreshToken": "..." }
```

Ответ содержит новую пару `tokens`. Использованный refresh token отзывается.

### Выход

`POST /api/auth/logout`

Запрос:

```json
{ "refreshToken": "..." }
```

Ответ `204 No Content`; переданный refresh token отзывается.

## 4. Категории

### Список категорий

`GET /api/categories`

Ответ `200 OK`:

```json
{
  "items": [
    { "id": "...", "name": "Электроника", "description": "..." }
  ]
}
```

### Создание категории

`POST /api/categories` — только `ADMIN`.

Запрос:

```json
{ "name": "Электроника", "description": "Смартфоны, ноутбуки и аксессуары" }
```

Ответ `201 Created`. Дубликат названия — `409 CATEGORY_ALREADY_EXISTS`.

### Изменение категории

`PATCH /api/categories/:id` — только `ADMIN`.

### Удаление категории

`DELETE /api/categories/:id` — только `ADMIN`. Удаление возможно, пока к категории не привязан хотя бы один лот; иначе `409 CATEGORY_IN_USE`.

## 5. Аукционы

### Список аукционов

`GET /api/auctions`

Query-параметры:

- `status` — `DRAFT`, `ACTIVE`, `FINISHED`, `CANCELLED`;
- `categoryId` — UUID;
- `search` — поиск по названию и описанию;
- `page` — номер страницы, по умолчанию `1`;
- `limit` — размер страницы, по умолчанию `20`, максимум `100`.

Публично возвращаются все активные, завершённые и отменённые лоты. Черновики видит только продавец и администратор.

Ответ:

```json
{
  "items": [ { "id": "...", "title": "...", "currentPrice": "1500.00" } ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

### Создание лота

`POST /api/auctions` — требуется авторизация.

Запрос:

```json
{
  "title": "Ноутбук Example X15",
  "description": "Игровой ноутбук, состояние отличное",
  "imageUrl": "https://example.com/laptop.jpg",
  "categoryId": "...",
  "startPrice": "1000.00",
  "minBidStep": "50.00",
  "startsAt": "2026-12-18T21:00:00.000Z",
  "endsAt": "2026-12-19T21:00:00.000Z"
}
```

Ответ `201 Created`, начальный статус — `DRAFT`.

### Карточка лота

`GET /api/auctions/:id`

Ответ `200 OK` или `404 AUCTION_NOT_FOUND`.

### Редактирование лота

`PATCH /api/auctions/:id` — продавец или администратор. Редактировать можно только `DRAFT`, а `startPrice` и `minBidStep` — только пока нет ставок.

### Публикация лота

`POST /api/auctions/:id/publish` — продавец или администратор.

Правила:

- текущий статус `DRAFT`;
- `endsAt` больше `startsAt`;
- если `startsAt` уже в прошлом, аукцион становится активным сразу;
- при успешной публикации статус `ACTIVE`.

### Отмена лота

`POST /api/auctions/:id/cancel` — продавец или администратор. Доступны статусы `DRAFT` и `ACTIVE`.

### Завершение лота

`POST /api/auctions/:id/finish` — продавец или администратор.

Лот должен быть `ACTIVE`, а его время окончания наступило. Победителем становится автор максимальной ставки. Без ставок лот завершается без победителя.

## 6. Ставки

### Список ставок лота

`GET /api/auctions/:id/bids`

Ответ `200 OK`:

```json
{
  "items": [
    { "id": "...", "bidderName": "Иван Покупатель", "amount": "1500.00", "createdAt": "..." }
  ],
  "total": 1
}
```

Ставки отсортированы по убыванию суммы.

### Сделать ставку

`POST /api/auctions/:id/bids` — требуется авторизация.

Запрос:

```json
{ "amount": "1500.00" }
```

Бизнес-правила:

- лот существует и находится в статусе `ACTIVE`;
- текущее время находится между `startsAt` и `endsAt`;
- участник не является продавцом;
- участник активен;
- если ставок ещё нет, сумма не меньше `startPrice`;
- иначе сумма не меньше `currentPrice + minBidStep`.

При успешной ставке `201 Created` возвращается объект `bid`, а лот обновляет `currentPrice`. Уведомления создаются продавцу и участнику, чью ставку перебили.

## 7. Избранное

### Список избранного

`GET /api/watchlist`

### Добавить в избранное

`POST /api/watchlist/:auctionId`

Ответ `201 Created`. Повторное добавление — идемпотентный `200 OK`.

### Удалить из избранного

`DELETE /api/watchlist/:auctionId`

Ответ `204 No Content`, даже если записи уже не было.

## 8. Уведомления

### Список уведомлений

`GET /api/notifications?onlyUnread=false&page=1&limit=20`

### Отметить одно уведомление прочитанным

`PATCH /api/notifications/:id/read`

### Отметить все прочитанными

`POST /api/notifications/read-all`

## 9. Администрирование

### Список пользователей

`GET /api/admin/users?page=1&limit=20` — только `ADMIN`.

### Изменение статуса пользователя

`PATCH /api/admin/users/:id/status` — только `ADMIN`.

Запрос:

```json
{ "status": "BLOCKED" }
```

Нельзя заблокировать другого администратора.

### Сводная статистика

`GET /api/admin/stats` — только `ADMIN`.

Ответ:

```json
{
  "users": 10,
  "activeAuctions": 4,
  "finishedAuctions": 12,
  "bids": 87
}
```

## 10. Проверка работоспособности

`GET /api/health`

Ответ `200 OK`:

```json
{ "status": "ok", "service": "auction-platform-api", "timestamp": "..." }
```
