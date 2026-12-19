/* Одноразовый скрипт: демо-пользователь, лоты и стартовые ставки через публичный API. */
const BASE = 'http://localhost:3000/api';
const IMG = 'http://localhost:3000/images';

async function req(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${JSON.stringify(data)}`);
  return data;
}

// 1. Пользователь шабит: регистрация или вход
let user, token;
try {
  ({ user, tokens } = await req('/auth/register', {
    method: 'POST',
    body: { email: 'shabit@example.com', password: 'shabit123', fullName: 'шабит' },
  }));
  token = tokens.accessToken;
  console.log('Пользователь зарегистрирован:', user.email);
} catch {
  const r = await req('/auth/login', {
    method: 'POST',
    body: { email: 'shabit@example.com', password: 'shabit123' },
  });
  user = r.user;
  token = r.tokens.accessToken;
  console.log('Пользователь вошёл:', user.email);
}

// 2. Категории
const { items: cats } = await req('/categories');
const catId = Object.fromEntries(cats.map((c) => [c.name, c.id]));
const cat = (n) => catId[n];

const now = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const hours = 3600_000;

// 3. Лоты
const lots = [
  {
    title: 'Chronographe Automatic 42 mm, сталь',
    description:
      'Механический хронограф с автоподзаводом, сапфировое стекло, водозащита 100 м. Полная комплектация: коробка, документы, запасной ремешок. Обслуживание у мастера в 2025 году.',
    imageUrl: `${IMG}/lot-watch.jpg`,
    categoryId: cat('Коллекционные вещи'),
    startPrice: '45000',
    minBidStep: '500',
    startsAt: iso(now - 3 * hours),
    endsAt: iso(now + 42 * 60_000),
  },
  {
    title: 'Плёночная камера 35 mm с объективом 50 mm f/1.4',
    description:
      'Классическая дальномерная плёночная камера. Затвор отрабатывает на всех выдержках, оптика чистая без гриба и царапин. Лёгкие следы эксплуатации на корпусе.',
    imageUrl: `${IMG}/lot-camera.jpg`,
    categoryId: cat('Электроника'),
    startPrice: '18000',
    minBidStep: '300',
    startsAt: iso(now - 2 * hours),
    endsAt: iso(now + 18 * 60_000),
  },
  {
    title: 'Электрогитара, санберст, кленовый гриф',
    description:
      'Электрогитара в классическом санберст-исполнении. Два хамбакера, звук без фона, лады не стёрты. Профессиональная настройка перед выставлением на торги.',
    imageUrl: `${IMG}/lot-guitar.jpg`,
    categoryId: cat('Дом и сад'),
    startPrice: '32000',
    minBidStep: '400',
    startsAt: iso(now - 5 * hours),
    endsAt: iso(now + 64 * 60_000),
  },
  {
    title: '«Натюрморт с персиками», холст, масло, 60×45',
    description:
      'Академический натюрморт современного художника. Холст на подрамнике, масляные краски, авторский лак. Работа из частной коллекции, один владелец.',
    imageUrl: `${IMG}/lot-painting.jpg`,
    categoryId: cat('Искусство'),
    startPrice: '60000',
    minBidStep: '1000',
    startsAt: iso(now - 6 * hours),
    endsAt: iso(now + 95 * 60_000),
  },
  {
    title: 'Шоссейный велосипед, карбон, 8.1 кг',
    description:
      'Легкий карбоновый шоссейник. Группа оборудования уровня Ultegra, карбоновые колёса 45 mm. Трансмиссия обслужена, рама без трещин и падений.',
    imageUrl: `${IMG}/lot-bike.jpg`,
    categoryId: cat('Спорт и отдых'),
    startPrice: '90000',
    minBidStep: '1000',
    startsAt: iso(now - 4 * hours),
    endsAt: iso(now + 130 * 60_000),
  },
  {
    title: 'Виниловый проигрыватель, прямой привод',
    description:
      'Проигрыватель виниловых пластинок с прямым приводом. Кварцевая стабилизация скорости 33⅓ и 45 об/мин. Идеальное состояние, оригинальная упаковка.',
    imageUrl: `${IMG}/lot-turntable.jpg`,
    categoryId: cat('Электроника'),
    startPrice: '28000',
    minBidStep: '400',
    startsAt: iso(now - 1 * hours),
    endsAt: iso(now + 8 * 60_000),
  },
];

const created = [];
const existing = (await req('/auctions?limit=100')).items;
for (const lot of lots) {
  const found = existing.find((a) => a.title === lot.title);
  if (found) {
    created.push(found);
    console.log('Лот уже существует:', found.title);
    continue;
  }
  const { auction } = await req('/auctions', { method: 'POST', body: lot, token });
  await req(`/auctions/${auction.id}/publish`, { method: 'POST', token });
  created.push(auction);
  console.log('Лот опубликован:', auction.title);
}

// 4. Стартовые ставки от второго участника (регистрируем фиктивного)
let bidderToken;
try {
  const r = await req('/auth/register', {
    method: 'POST',
    body: { email: 'bidder@example.com', password: 'bidder123', fullName: 'anna_vl' },
  });
  bidderToken = r.tokens.accessToken;
} catch {
  const r = await req('/auth/login', {
    method: 'POST',
    body: { email: 'bidder@example.com', password: 'bidder123' },
  });
  bidderToken = r.tokens.accessToken;
}

const stakes = [0, 1, 2, 3, 4, 5];
let amounts = [62400, 24700, 38900, 91200, 118400, 34200];
for (const i of stakes) {
  try {
    await req(`/auctions/${created[i].id}/bids`, {
      method: 'POST',
      body: { amount: String(amounts[i]) },
      token: bidderToken,
    });
    console.log(`Ставка ${amounts[i]} на лот #${i + 1}`);
  } catch (e) {
    console.log(`Ставка на лот #${i + 1} не прошла: ${e.message}`);
  }
}

console.log('Демо-данные созданы');
