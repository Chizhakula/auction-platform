export type Category = 'Часы' | 'Фототехника' | 'Музыка' | 'Живопись' | 'Спорт' | 'Hi-Fi';

export interface Bid {
  id: string;
  bidder: string;
  amount: number;
  at: Date;
  isYou?: boolean;
}

export interface Lot {
  id: string;
  title: string;
  category: string;
  image: string;
  description: string;
  condition: string;
  seller: string;
  sellerRating: number;
  startPrice: number;
  currentBid: number;
  bidCount: number;
  minIncrement: number;
  endsInSec: number;
  bids: Bid[];
  watchers: number;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  at: Date;
  read: boolean;
  kind: 'outbid' | 'win' | 'system' | 'bid_accepted';
}

export interface FeedEvent {
  id: string;
  lotId: string;
  text: string;
  at: Date;
}

export const CATEGORIES: Array<'Все' | Category> = [
  'Все',
  'Часы',
  'Фототехника',
  'Музыка',
  'Живопись',
  'Спорт',
  'Hi-Fi',
];

const now = Date.now();
const min = 60;

export const INITIAL_LOTS: Lot[] = [
  {
    id: 'lot-01',
    title: 'Chronographe Automatic 42 mm, сталь',
    category: 'Часы',
    image: '/images/lot-watch.jpg',
    description:
      'Механический хронограф с автоподзаводом, сапфировое стекло, водозащита 100 м. Полная комплектация: коробка, документы, запасной ремешок. Обслуживание у мастера в 2025 году.',
    condition: 'Отличное',
    seller: 'Vladimir_Horologe',
    sellerRating: 4.9,
    startPrice: 45000,
    currentBid: 62400,
    bidCount: 14,
    minIncrement: 500,
    endsInSec: 42 * min,
    watchers: 38,
    bids: [
      { id: 'b1-5', bidder: ' koleso_den', amount: 62400, at: new Date(now - 4 * min) },
      { id: 'b1-4', bidder: 'anna_vl', amount: 61800, at: new Date(now - 11 * min) },
      { id: 'b1-3', bidder: 'mr.tokarev', amount: 59000, at: new Date(now - 26 * min) },
      { id: 'b1-2', bidder: 'anna_vl', amount: 52000, at: new Date(now - 60 * min) },
      { id: 'b1-1', bidder: 'serg_watches', amount: 45000, at: new Date(now - 130 * min) },
    ],
  },
  {
    id: 'lot-02',
    title: 'Плёночная камера 35 mm с объективом 50 mm f/1.4',
    category: 'Фототехника',
    image: '/images/lot-camera.jpg',
    description:
      'Классическая дальномерная плёночная камера. Затвор отрабатывает на всех выдержках, светосила объектива f/1.4. Лёгкие следы эксплуатации на корпусе, оптика чистая без гриба и царапин.',
    condition: 'Хорошее',
    seller: 'Krasnogorsk_Collect',
    sellerRating: 4.8,
    startPrice: 18000,
    currentBid: 24700,
    bidCount: 9,
    minIncrement: 300,
    endsInSec: 18 * min,
    watchers: 21,
    bids: [
      { id: 'b2-3', bidder: 'foto_marina', amount: 24700, at: new Date(now - 9 * min) },
      { id: 'b2-2', bidder: 'retrodad', amount: 23000, at: new Date(now - 45 * min) },
      { id: 'b2-1', bidder: 'foto_marina', amount: 18000, at: new Date(now - 100 * min) },
    ],
  },
  {
    id: 'lot-03',
    title: 'Электрогитара, санберст, кленовый гриф',
    category: 'Музыка',
    image: '/images/lot-guitar.jpg',
    description:
      'Электрогитара в классическом санберст-исполнении. Два хамбакера, звук без фона, лады не стёрты. Профессиональная настройка перед выставлением на торги.',
    condition: 'Отличное',
    seller: 'Sound_Depot_VL',
    sellerRating: 4.7,
    startPrice: 32000,
    currentBid: 38900,
    bidCount: 11,
    minIncrement: 400,
    endsInSec: 64 * min,
    watchers: 44,
    bids: [
      { id: 'b3-4', bidder: 'riff_maker', amount: 38900, at: new Date(now - 6 * min) },
      { id: 'b3-3', bidder: 'julia_studio', amount: 37400, at: new Date(now - 30 * min) },
      { id: 'b3-2', bidder: 'riff_maker', amount: 35000, at: new Date(now - 75 * min) },
      { id: 'b3-1', bidder: 'julia_studio', amount: 32000, at: new Date(now - 140 * min) },
    ],
  },
  {
    id: 'lot-04',
    title: '«Натюрморт с персиками», холст, масло, 60×45',
    category: 'Живопись',
    image: '/images/lot-painting.jpg',
    description:
      'Академический натюрморт современного художника. Холст на подрамнике, масляные краски, авторский лак. Работа из частной коллекции, один владелец.',
    condition: 'Отличное',
    seller: 'Galerie_Ost',
    sellerRating: 5.0,
    startPrice: 60000,
    currentBid: 91200,
    bidCount: 17,
    minIncrement: 1000,
    endsInSec: 95 * min,
    watchers: 67,
    bids: [
      { id: 'b4-5', bidder: 'art_patron_v', amount: 91200, at: new Date(now - 12 * min) },
      { id: 'b4-4', bidder: 'mikhail_s', amount: 88000, at: new Date(now - 40 * min) },
      { id: 'b4-3', bidder: 'art_patron_v', amount: 81000, at: new Date(now - 90 * min) },
      { id: 'b4-2', bidder: 'elena_gallery', amount: 72000, at: new Date(now - 150 * min) },
      { id: 'b4-1', bidder: 'mikhail_s', amount: 60000, at: new Date(now - 240 * min) },
    ],
  },
  {
    id: 'lot-05',
    title: 'Шоссейный велосипед, карбон, 8.1 кг',
    category: 'Спорт',
    image: '/images/lot-bike.jpg',
    description:
      'Легкий карбоновый шоссейник. Группа оборудования уровня Ultegra, карбоновые колёса 45 mm. Накат после сезона, трансмиссия обслужена, рама без трещин и падений.',
    condition: 'Отличное',
    seller: 'VeloPoint',
    sellerRating: 4.6,
    startPrice: 90000,
    currentBid: 118400,
    bidCount: 12,
    minIncrement: 1000,
    endsInSec: 130 * min,
    watchers: 29,
    bids: [
      { id: 'b5-4', bidder: 'iron_andrey', amount: 118400, at: new Date(now - 20 * min) },
      { id: 'b5-3', bidder: 'cyclone_dv', amount: 113000, at: new Date(now - 55 * min) },
      { id: 'b5-2', bidder: 'iron_andrey', amount: 102000, at: new Date(now - 120 * min) },
      { id: 'b5-1', bidder: 'cyclone_dv', amount: 90000, at: new Date(now - 200 * min) },
    ],
  },
  {
    id: 'lot-06',
    title: 'Виниловый проигрыватель, прямой привод',
    category: 'Hi-Fi',
    image: '/images/lot-turntable.jpg',
    description:
      'Проигрыватель виниловых пластинок с прямым приводом. Кварцевая стабилизация скорости 33⅓ и 45 об/мин, тонарм S-образный. Идеальное состояние, оригинальная упаковка.',
    condition: 'Отличное',
    seller: 'Analog_Shop',
    sellerRating: 4.9,
    startPrice: 28000,
    currentBid: 34200,
    bidCount: 8,
    minIncrement: 400,
    endsInSec: 8 * min,
    watchers: 19,
    bids: [
      { id: 'b6-3', bidder: 'vinyl_kolya', amount: 34200, at: new Date(now - 3 * min) },
      { id: 'b6-2', bidder: 'dima_audio', amount: 33000, at: new Date(now - 35 * min) },
      { id: 'b6-1', bidder: 'vinyl_kolya', amount: 28000, at: new Date(now - 90 * min) },
    ],
  },
];

export const INITIAL_FEED: FeedEvent[] = [
  { id: 'f1', lotId: 'lot-04', text: 'art_patron_v поднял ставку по «Натюрморт с персиками» до 91 200 ₽', at: new Date(now - 12 * min) },
  { id: 'f2', lotId: 'lot-01', text: 'koleso_den лидирует в торгах за Chronographe Automatic — 62 400 ₽', at: new Date(now - 4 * min) },
  { id: 'f3', lotId: 'lot-06', text: 'vinyl_kolya перебил ставку на виниловом проигрывателе — 34 200 ₽', at: new Date(now - 3 * min) },
  { id: 'f4', lotId: 'lot-03', text: 'riff_maker вернул лидерство по санберст-гитаре — 38 900 ₽', at: new Date(now - 6 * min) },
  { id: 'f5', lotId: 'lot-05', text: 'iron_andrey поднял ставку по карбоновому шоссейнику до 118 400 ₽', at: new Date(now - 20 * min) },
  { id: 'f6', lotId: 'lot-02', text: 'foto_marina делает ставку 24 700 ₽ на плёночную камеру', at: new Date(now - 9 * min) },
];

export const INITIAL_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'n1',
    title: 'Вашу ставку перебили',
    body: 'На лоте «Плёночная камера 35 mm» новая ставка 24 700 ₽ от foto_marina.',
    at: new Date(now - 9 * min),
    read: false,
    kind: 'outbid',
  },
  {
    id: 'n2',
    title: 'Торги завершаются',
    body: 'По лоту «Виниловый проигрыватель» осталось менее 10 минут — вы лидируете.',
    at: new Date(now - 25 * min),
    read: false,
    kind: 'system',
  },
  {
    id: 'n3',
    title: 'Ставка принята',
    body: 'Ваша ставка 21 000 ₽ по лоту «Плёночная камера 35 mm» принята.',
    at: new Date(now - 60 * min),
    read: true,
    kind: 'bid_accepted',
  },
];

export const API_ENDPOINTS: Array<{
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string;
  description: string;
  auth: boolean;
}> = [
  { method: 'POST', path: '/api/auth/register', description: 'Регистрация пользователя', auth: false },
  { method: 'POST', path: '/api/auth/login', description: 'Вход, выдача access/refresh токенов', auth: false },
  { method: 'POST', path: '/api/auth/refresh', description: 'Обновление пары токенов', auth: false },
  { method: 'GET', path: '/api/auctions?status=&categoryId=&search=', description: 'Список лотов с фильтрами и пагинацией', auth: false },
  { method: 'GET', path: '/api/auctions/:id', description: 'Карточка лота', auth: false },
  { method: 'POST', path: '/api/auctions', description: 'Создание лота (авторизованный пользователь)', auth: true },
  { method: 'POST', path: '/api/auctions/:id/bids', description: 'Размещение ставки с валидацией шага', auth: true },
  { method: 'GET', path: '/api/auctions/:id/bids', description: 'История ставок лота', auth: false },
  { method: 'GET', path: '/api/notifications', description: 'Уведомления пользователя', auth: true },
  { method: 'POST', path: '/api/notifications/read-all', description: 'Отметить все уведомления прочитанными', auth: true },
  { method: 'POST', path: '/api/watchlist/:auctionId', description: 'Добавить лот в избранное', auth: true },
  { method: 'DELETE', path: '/api/watchlist/:auctionId', description: 'Убрать лот из избранного', auth: true },
  { method: 'PATCH', path: '/api/admin/users/:id/status', description: 'Блокировка пользователя (администратор)', auth: true },
];

export function formatMoney(v: number): string {
  return v.toLocaleString('ru-RU') + ' ₽';
}

export function formatLeft(sec: number): string {
  if (sec <= 0) return 'торги завершены';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
