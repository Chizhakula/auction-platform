import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Toaster, toast } from 'sonner';
import {
  Gavel,
  Search,
  Heart,
  Clock3,
  TrendingUp,
  Users,
  Bell,
  CheckCheck,
  Copy,
  Check,
  ShieldCheck,
  Zap,
  ChevronRight,
  Timer,
  X,
  Radio,
  BookOpenText,
  Database,
} from 'lucide-react';
import {
  API_ENDPOINTS,
  INITIAL_FEED,
  INITIAL_LOTS,
  INITIAL_NOTIFICATIONS,
  formatLeft,
  formatMoney,
  type AppNotification,
  type Bid,
  type FeedEvent,
  type Lot,
} from './data/auctions';
import {
  api,
  ensureDemoUser,
  loadTokens,
  pingBackend,
  ApiError,
  type ApiAuction,
  type ApiBid,
  type ApiCategory,
  type ApiUser,
} from './api/client';

type Section = 'market' | 'bids' | 'notifications' | 'api';
type SortKey = 'ending' | 'price_desc' | 'price_asc' | 'bids';
type Mode = 'checking' | 'live' | 'demo';

const YOU = 'shabit';

const DEMO_CATEGORIES = ['Все', 'Часы', 'Фототехника', 'Музыка', 'Живопись', 'Спорт', 'Hi-Fi'];

const SORTS: Array<{ key: SortKey; label: string }> = [
  { key: 'ending', label: 'Скоро завершаются' },
  { key: 'price_desc', label: 'Дороже' },
  { key: 'price_asc', label: 'Дешевле' },
  { key: 'bids', label: 'Больше ставок' },
];

const CATEGORY_IMAGES: Record<string, string> = {
  Электроника: '/images/lot-turntable.jpg',
  'Коллекционные вещи': '/images/lot-watch.jpg',
  Искусство: '/images/lot-painting.jpg',
  'Спорт и отдых': '/images/lot-bike.jpg',
  'Дом и сад': '/images/lot-camera.jpg',
};

function toLot(a: ApiAuction, bids: ApiBid[], categoryName: string): Lot {
  const now = Date.now();
  const endsAt = a.endsAt ? new Date(a.endsAt).getTime() : now;
  const active = a.status === 'ACTIVE' && endsAt > now;
  const sorted = [...bids].sort(
    (x, y) => new Date(y.createdAt ?? 0).getTime() - new Date(x.createdAt ?? 0).getTime(),
  );
  return {
    id: a.id,
    title: a.title,
    category: categoryName,
    image: a.imageUrl || CATEGORY_IMAGES[categoryName] || '/images/lot-guitar.jpg',
    description: a.description,
    condition: a.status === 'FINISHED' ? 'Торги завершены' : 'Активные торги',
    seller: a.sellerName ?? 'продавец',
    sellerRating: 4.8,
    startPrice: Number(a.startPrice),
    currentBid: Number(a.currentPrice ?? a.startPrice),
    bidCount: bids.length,
    minIncrement: Number(a.minBidStep),
    endsInSec: active ? Math.max(0, Math.floor((endsAt - now) / 1000)) : 0,
    watchers: 0,
    bids: sorted.map((b) => ({
      id: b.id,
      bidder: b.bidderName,
      amount: Number(b.amount),
      at: new Date(b.createdAt ?? now),
      isYou: false,
    })),
  };
}

export default function App() {
  const [section, setSection] = useState<Section>('market');
  const [mode, setMode] = useState<Mode>('checking');
  const [user, setUser] = useState<ApiUser | null>(null);
  const [categories, setCategories] = useState<string[]>(DEMO_CATEGORIES);

  const [lots, setLots] = useState<Lot[]>(INITIAL_LOTS);
  const [feed, setFeed] = useState<FeedEvent[]>(INITIAL_FEED);
  const [notifications, setNotifications] = useState<AppNotification[]>(INITIAL_NOTIFICATIONS);
  const [apiBids, setApiBids] = useState<Record<string, ApiBid[]>>({});

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('Все');
  const [sort, setSort] = useState<SortKey>('ending');
  const [favorites, setFavorites] = useState<Set<string>>(new Set(['lot-01']));
  const [openLotId, setOpenLotId] = useState<string | null>(null);

  const loadLiveData = useCallback(async (currentUser: ApiUser) => {
    const [cats, auctions, watchlist, notifs] = await Promise.all([
      api.listCategories(),
      api.listAuctions({ status: 'ACTIVE' }),
      api.listWatchlist(),
      api.listNotifications(),
    ]);
    const catName = new Map<string, string>(cats.items.map((c: ApiCategory) => [c.id, c.name]));
    const bidsMap: Record<string, ApiBid[]> = {};
    await Promise.all(
      auctions.items.map(async (a: ApiAuction) => {
        try {
          const r = await api.listBids(a.id);
          bidsMap[a.id] = r.items;
        } catch {
          bidsMap[a.id] = [];
        }
      }),
    );
    setApiBids(bidsMap);
    setCategories(['Все', ...cats.items.map((c: ApiCategory) => c.name)]);
    setLots(auctions.items.map((a) => toLot(a, bidsMap[a.id] ?? [], catName.get(a.categoryId) ?? 'Прочее')));
    setFavorites(new Set(watchlist.items.map((a) => a.id)));
    setNotifications(
      notifs.items.map((n) => ({
        id: n.id,
        title: n.title,
        body: n.message,
        at: new Date(n.createdAt ?? Date.now()),
        read: n.isRead,
        kind: n.type === 'OUTBID' ? 'outbid' : n.type === 'AUCTION_FINISHED' ? 'win' : 'system',
      })),
    );
    setFeed(
      Object.entries(bidsMap)
        .flatMap(([auctionId, bids]) =>
          bids.map((b) => ({
            id: b.id,
            lotId: auctionId,
            text: `${b.bidderName} сделал ставку ${formatMoney(Number(b.amount))}`,
            at: new Date(b.createdAt ?? Date.now()),
          })),
        )
        .sort((x, y) => y.at.getTime() - x.at.getTime())
        .slice(0, 15),
    );
    setUser(currentUser);
  }, []);

  // Инициализация: пробуем подключиться к реальному backend, иначе — демо-режим
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (loadTokens() || (await pingBackend())) {
        try {
          const u = await ensureDemoUser();
          if (cancelled) return;
          await loadLiveData(u);
          if (cancelled) return;
          setMode('live');
          return;
        } catch {
          /* проваливаемся в демо-режим */
        }
      }
      if (!cancelled) setMode('demo');
    })();
    return () => {
      cancelled = true;
    };
  }, [loadLiveData]);

  // Тикающие таймеры всех лотов
  useEffect(() => {
    const t = setInterval(() => {
      setLots((prev) => prev.map((l) => ({ ...l, endsInSec: Math.max(0, l.endsInSec - 1) })));
    }, 1000);
    return () => clearInterval(t);
  }, []);

  // В live-режиме периодически обновляем данные с сервера
  useEffect(() => {
    if (mode !== 'live' || !user) return;
    const t = setInterval(() => {
      loadLiveData(user).catch(() => setMode('demo'));
    }, 30000);
    return () => clearInterval(t);
  }, [mode, user, loadLiveData]);

  const activeLots = lots.filter((l) => l.endsInSec > 0);

  const stats = useMemo(
    () => ({
      live: activeLots.length,
      bidsTotal: lots.reduce((s, l) => s + l.bidCount, 0),
      turnover: lots.reduce((s, l) => s + l.currentBid, 0),
      watchers: lots.reduce((s, l) => s + l.watchers, 0),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lots],
  );

  const unread = notifications.filter((n) => !n.read).length;

  const visibleLots = useMemo(() => {
    let list = lots.filter(
      (l) =>
        (category === 'Все' || l.category === category) &&
        (l.title + l.description).toLowerCase().includes(query.toLowerCase()),
    );
    list = [...list].sort((a, b) => {
      switch (sort) {
        case 'ending':
          return b.endsInSec - a.endsInSec !== 0 && a.endsInSec === 0
            ? 1
            : b.endsInSec === 0
              ? -1
              : a.endsInSec - b.endsInSec;
        case 'price_desc':
          return b.currentBid - a.currentBid;
        case 'price_asc':
          return a.currentBid - b.currentBid;
        case 'bids':
          return b.bidCount - a.bidCount;
      }
    });
    return list;
  }, [lots, category, query, sort]);

  const myBids = useMemo(() => {
    if (mode === 'live' && user) {
      const rows: Array<{ lot: Lot; bid: Bid }> = [];
      for (const lot of lots) {
        const mine = (apiBids[lot.id] ?? []).filter((b) => b.bidderId === user.id);
        for (const b of mine) {
          rows.push({
            lot,
            bid: {
              id: b.id,
              bidder: YOU,
              amount: Number(b.amount),
              at: new Date(b.createdAt ?? Date.now()),
              isYou: true,
            },
          });
        }
      }
      return rows.sort((a, b) => b.bid.at.getTime() - a.bid.at.getTime());
    }
    const rows: Array<{ lot: Lot; bid: Bid }> = [];
    for (const lot of lots)
      for (const bid of lot.bids.filter((b) => b.isYou)) rows.push({ lot, bid });
    return rows.sort((a, b) => b.bid.at.getTime() - a.bid.at.getTime());
  }, [mode, user, lots, apiBids]);

  async function placeBid(lot: Lot, amount: number) {
    if (mode === 'live') {
      try {
        await api.placeBid(lot.id, String(amount));
        toast.success(`Ставка ${formatMoney(amount)} принята сервером`, {
          description: lot.title,
        });
        if (user) await loadLiveData(user);
      } catch (e) {
        if (e instanceof ApiError) {
          toast.error('Ставка отклонена сервером', { description: e.message });
        } else {
          toast.error('Не удалось разместить ставку', { description: 'Проверьте связь с backend' });
        }
      }
      return;
    }
    // Демо-режим: локальное обновление состояния
    setLots((prev) =>
      prev.map((l) => {
        if (l.id !== lot.id || l.endsInSec <= 0) return l;
        const bid: Bid = { id: `you-${Date.now()}`, bidder: YOU, amount, at: new Date(), isYou: true };
        return { ...l, currentBid: amount, bidCount: l.bidCount + 1, bids: [bid, ...l.bids] };
      }),
    );
    setFeed((prev) => [
      {
        id: `f-${Date.now()}`,
        lotId: lot.id,
        text: `Вы сделали ставку ${formatMoney(amount)} по лоту «${lot.title}»`,
        at: new Date(),
      },
      ...prev.slice(0, 14),
    ]);
    setNotifications((prev) => [
      {
        id: `n-${Date.now()}`,
        title: 'Ставка принята',
        body: `Ваша ставка ${formatMoney(amount)} по лоту «${lot.title}» — теперь вы лидируете.`,
        at: new Date(),
        read: false,
        kind: 'bid_accepted',
      },
      ...prev,
    ]);
    toast.success(`Ставка ${formatMoney(amount)} принята`, {
      description: `Вы лидируете по лоту «${lot.title}»`,
    });
  }

  async function toggleFavorite(id: string) {
    if (mode === 'live') {
      const adding = !favorites.has(id);
      try {
        if (adding) await api.addToWatchlist(id);
        else await api.removeFromWatchlist(id);
        setFavorites((prev) => {
          const next = new Set(prev);
          if (adding) next.add(id);
          else next.delete(id);
          return next;
        });
      } catch {
        toast.error('Не удалось обновить избранное');
      }
      return;
    }
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function readAllNotifications() {
    if (mode === 'live') {
      try {
        await api.readAllNotifications();
        setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
        toast.info('Все уведомления отмечены прочитанными');
      } catch {
        toast.error('Не удалось обновить уведомления');
      }
      return;
    }
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    toast.info('Все уведомления отмечены прочитанными');
  }

  const openLot = lots.find((l) => l.id === openLotId) ?? null;

  if (mode === 'checking') {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <Database className="h-5 w-5 animate-pulse text-primary" />
          Подключаюсь к backend…
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen lg:pl-60">
      <Sidebar
        section={section}
        onNavigate={setSection}
        unread={unread}
        myBidsCount={myBids.length}
        userName={mode === 'live' ? (user?.fullName ?? YOU) : YOU}
      />

      <header className="lg:hidden sticky top-0 z-40 flex items-center gap-3 border-b bg-background/90 px-4 py-3 backdrop-blur">
        <Gavel className="h-5 w-5 text-primary" />
        <span className="font-display text-lg font-bold">Aurum</span>
        <div className="ml-auto flex gap-1">
          {(
            [
              ['market', <Radio key="m" className="h-4 w-4" />],
              ['bids', <Gavel key="b" className="h-4 w-4" />],
              ['notifications', <Bell key="n" className="h-4 w-4" />],
              ['api', <BookOpenText key="a" className="h-4 w-4" />],
            ] as Array<[Section, ReactNode]>
          ).map(([key, icon]) => (
            <button
              key={key}
              onClick={() => setSection(key)}
              className={`relative rounded-lg p-2 ${
                section === key ? 'bg-primary/15 text-primary' : 'text-muted-foreground'
              }`}
            >
              {icon}
              {key === 'notifications' && unread > 0 && (
                <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-primary" />
              )}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-24 pt-6 sm:px-6 lg:pt-10">
        <div className="mb-6 flex flex-wrap items-center gap-3">
          {mode === 'live' ? (
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <span className="live-dot h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Live · PostgreSQL
            </span>
          ) : (
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-primary">
              <span className="live-dot h-1.5 w-1.5 rounded-full bg-primary" />
              Демо-режим
            </span>
          )}
          <p className="text-xs text-muted-foreground">
            {mode === 'live'
              ? 'Данные загружаются из реального backend: Node.js + Express + PostgreSQL. Обновление каждые 30 секунд.'
              : 'Backend недоступен — интерфейс работает на локальных демо-данных. Запустите сервер: npm run dev в auction-platform-backend.'}
          </p>
        </div>

        {section === 'market' && (
          <MarketSection
            lots={visibleLots}
            allLots={lots}
            stats={stats}
            query={query}
            setQuery={setQuery}
            category={category}
            setCategory={setCategory}
            categories={categories}
            sort={sort}
            setSort={setSort}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
            onOpenLot={setOpenLotId}
            feed={feed}
            isYou={(lot) =>
              mode === 'live'
                ? (apiBids[lot.id]?.[0]?.bidderId ?? null) === user?.id
                : lot.bids[0]?.bidder === YOU
            }
          />
        )}

        {section === 'bids' && <BidsSection myBids={myBids} lots={lots} onOpenLot={setOpenLotId} isLive={mode === 'live'} />}

        {section === 'notifications' && (
          <NotificationsSection notifications={notifications} onReadAll={readAllNotifications} />
        )}

        {section === 'api' && <ApiSection live={mode === 'live'} />}
      </main>

      {openLot && (
        <LotDrawer
          lot={openLot}
          isFavorite={favorites.has(openLot.id)}
          onToggleFavorite={() => toggleFavorite(openLot.id)}
          onClose={() => setOpenLotId(null)}
          onPlaceBid={placeBid}
          isYouLeading={
            mode === 'live'
              ? (apiBids[openLot.id]?.[0]?.bidderId ?? null) === user?.id
              : openLot.bids[0]?.bidder === YOU
          }
          showWatchers={mode === 'demo'}
        />
      )}

      <Toaster theme="dark" position="bottom-right" richColors />
    </div>
  );
}

/* ---------------------------------- sidebar --------------------------------- */

function Sidebar({
  section,
  onNavigate,
  unread,
  myBidsCount,
  userName,
}: {
  section: Section;
  onNavigate: (s: Section) => void;
  unread: number;
  myBidsCount: number;
  userName: string;
}) {
  const items: Array<{ key: Section; label: string; icon: ReactNode; badge?: number }> = [
    { key: 'market', label: 'Торговая площадка', icon: <Radio className="h-4 w-4" /> },
    { key: 'bids', label: 'Мои ставки', icon: <Gavel className="h-4 w-4" />, badge: myBidsCount },
    { key: 'notifications', label: 'Уведомления', icon: <Bell className="h-4 w-4" />, badge: unread },
    { key: 'api', label: 'API', icon: <BookOpenText className="h-4 w-4" /> },
  ];
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r bg-sidebar-background lg:flex">
      <div className="flex items-center gap-2.5 px-5 pb-6 pt-7">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Gavel className="h-5 w-5" />
        </div>
        <div>
          <div className="font-display text-lg font-bold leading-none">Aurum Auction</div>
          <div className="mt-1 text-[11px] uppercase tracking-widest text-muted-foreground">
            онлайн-торги
          </div>
        </div>
      </div>
      <nav className="flex-1 space-y-1 px-3">
        {items.map((it) => (
          <button
            key={it.key}
            onClick={() => onNavigate(it.key)}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
              section === it.key
                ? 'bg-primary/15 text-primary'
                : 'text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground'
            }`}
          >
            {it.icon}
            {it.label}
            {it.badge != null && it.badge > 0 && (
              <span className="ml-auto rounded-full bg-primary/20 px-2 py-0.5 text-xs font-bold text-primary">
                {it.badge}
              </span>
            )}
          </button>
        ))}
      </nav>
      <div className="border-t p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary font-display text-sm font-bold text-primary">
            {userName.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{userName}</div>
            <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <ShieldCheck className="h-3 w-3 text-primary/80" /> верифицированный покупатель
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}

/* --------------------------------- market ----------------------------------- */

function MarketSection({
  lots,
  allLots,
  stats,
  query,
  setQuery,
  category,
  setCategory,
  categories,
  sort,
  setSort,
  favorites,
  onToggleFavorite,
  onOpenLot,
  feed,
  isYou,
}: {
  lots: Lot[];
  allLots: Lot[];
  stats: { live: number; bidsTotal: number; turnover: number; watchers: number };
  query: string;
  setQuery: (v: string) => void;
  category: string;
  setCategory: (v: string) => void;
  categories: string[];
  sort: SortKey;
  setSort: (v: SortKey) => void;
  favorites: Set<string>;
  onToggleFavorite: (id: string) => void;
  onOpenLot: (id: string) => void;
  feed: FeedEvent[];
  isYou: (lot: Lot) => boolean;
}) {
  return (
    <div className="space-y-8 rise-in">
      <div>
        <h1 className="font-display text-3xl font-bold sm:text-4xl">Торговая площадка</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Английский аукцион с пролонгацией: каждая ставка продлевает торги. Минимальный шаг задаёт
          продавец, валидация — на стороне backend.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={<Timer className="h-4 w-4" />} label="Активных лотов" value={String(stats.live)} />
        <StatCard icon={<Zap className="h-4 w-4" />} label="Ставок всего" value={String(stats.bidsTotal)} />
        <StatCard icon={<TrendingUp className="h-4 w-4" />} label="Сумма торгов" value={formatMoney(stats.turnover)} />
        <StatCard icon={<Users className="h-4 w-4" />} label="Наблюдают" value={String(stats.watchers)} />
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск по названию и описанию…"
            className="w-full rounded-lg border bg-card py-2.5 pl-9 pr-3 text-sm outline-none transition focus:border-primary/60 focus:ring-2 focus:ring-primary/20"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto scrollbar-thin pb-1">
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                category === c
                  ? 'border-primary/60 bg-primary/15 text-primary'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-6 lg:flex-row">
        <div className="flex-1">
          <div className="mb-4 flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              {lots.length} {plural(lots.length, 'лот', 'лота', 'лотов')}
            </p>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
              className="rounded-lg border bg-card px-3 py-1.5 text-xs font-medium outline-none focus:border-primary/60"
            >
              {SORTS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          {lots.length === 0 ? (
            <div className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">
              Ничего не найдено. Попробуйте изменить запрос или категорию.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {lots.map((lot) => (
                <LotCard
                  key={lot.id}
                  lot={lot}
                  leading={isYou(lot)}
                  isFavorite={favorites.has(lot.id)}
                  onToggleFavorite={() => onToggleFavorite(lot.id)}
                  onOpen={() => onOpenLot(lot.id)}
                />
              ))}
            </div>
          )}
        </div>

        <aside className="w-full shrink-0 space-y-4 lg:w-72">
          <div className="rounded-xl border bg-card/60 p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <span className="live-dot h-2 w-2 rounded-full bg-primary" />
              Лента торгов
            </div>
            <ul className="space-y-3">
              {feed.slice(0, 8).map((ev) => {
                const lot = allLots.find((l) => l.id === ev.lotId);
                return (
                  <li key={ev.id} className="text-xs leading-relaxed text-muted-foreground">
                    <span className="text-foreground/90">{ev.text}</span>
                    <div className="mt-0.5 flex items-center gap-1 text-[11px]">
                      <Clock3 className="h-3 w-3" />
                      {timeAgo(ev.at)}
                      {lot && (
                        <>
                          <ChevronRight className="h-3 w-3" />
                          <button
                            onClick={() => onOpenLot(lot.id)}
                            className="truncate text-primary/90 hover:underline"
                          >
                            открыть лот
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}

function StatCard({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl border bg-card/60 p-4">
      <div className="mb-2 flex items-center gap-2 text-muted-foreground">
        <span className="text-primary">{icon}</span>
        <span className="text-[11px] font-medium uppercase tracking-wider">{label}</span>
      </div>
      <div className="font-display text-xl font-bold tabular">{value}</div>
    </div>
  );
}

function LotCard({
  lot,
  leading,
  isFavorite,
  onToggleFavorite,
  onOpen,
}: {
  lot: Lot;
  leading: boolean;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onOpen: () => void;
}) {
  const ended = lot.endsInSec <= 0;
  return (
    <article
      className="group flex cursor-pointer flex-col overflow-hidden rounded-xl border bg-card transition hover:border-primary/40 hover:shadow-[0_8px_30px_rgba(0,0,0,0.35)]"
      onClick={onOpen}
    >
      <div className="relative aspect-[4/3] overflow-hidden">
        <img
          src={lot.image}
          alt={lot.title}
          loading="lazy"
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-3">
          <span className="rounded-md bg-background/75 px-2 py-1 text-[10px] font-bold uppercase tracking-wider backdrop-blur">
            {lot.category}
          </span>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite();
            }}
            className={`rounded-full p-2 backdrop-blur transition ${
              isFavorite ? 'bg-primary text-primary-foreground' : 'bg-background/70 text-foreground hover:bg-background/90'
            }`}
            aria-label="В избранное"
          >
            <Heart className={`h-4 w-4 ${isFavorite ? 'fill-current' : ''}`} />
          </button>
        </div>
        {!ended && (
          <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-md bg-background/80 px-2 py-1 text-[11px] font-bold tabular backdrop-blur">
            <span className="live-dot h-1.5 w-1.5 rounded-full bg-primary" />
            {formatLeft(lot.endsInSec)}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug">{lot.title}</h3>
        <p className="mt-1 text-[11px] text-muted-foreground">
          Продавец {lot.seller}
          {lot.sellerRating > 0 && <> · ★ {lot.sellerRating.toFixed(1)}</>}
        </p>
        <div className="mt-auto flex items-end justify-between pt-3">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
              {ended ? 'Итог торгов' : 'Текущая ставка'}
            </div>
            <div className="font-display text-lg font-bold text-primary tabular">
              {formatMoney(lot.currentBid)}
            </div>
          </div>
          <div className="text-right text-[11px] text-muted-foreground">
            <div className="flex items-center justify-end gap-1">
              <Gavel className="h-3 w-3" /> {lot.bidCount}
            </div>
            {leading && <div className="mt-0.5 font-semibold text-primary/90">вы лидируете</div>}
          </div>
        </div>
      </div>
    </article>
  );
}

/* --------------------------------- drawer ----------------------------------- */

function LotDrawer({
  lot,
  isFavorite,
  onToggleFavorite,
  onClose,
  onPlaceBid,
  isYouLeading,
  showWatchers,
}: {
  lot: Lot;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onClose: () => void;
  onPlaceBid: (lot: Lot, amount: number) => void;
  isYouLeading: boolean;
  showWatchers: boolean;
}) {
  const [amount, setAmount] = useState('');
  const minNext = lot.currentBid + lot.minIncrement;
  const ended = lot.endsInSec <= 0;
  const amountNum = Number(amount.replace(/\s/g, ''));
  const valid = !ended && Number.isFinite(amountNum) && amountNum >= minNext;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="rise-in relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border bg-card sm:rounded-2xl">
        <div className="relative shrink-0">
          <img src={lot.image} alt={lot.title} className="h-52 w-full object-cover sm:h-64" />
          <button
            onClick={onClose}
            className="absolute right-3 top-3 rounded-full bg-background/80 p-2 backdrop-blur hover:bg-background"
            aria-label="Закрыть"
          >
            <X className="h-4 w-4" />
          </button>
          <span className="absolute bottom-3 left-3 rounded-md bg-background/80 px-2.5 py-1 text-xs font-bold tabular backdrop-blur">
            {ended ? 'Торги завершены' : `до конца ${formatLeft(lot.endsInSec)}`}
          </span>
        </div>

        <div className="scrollbar-thin overflow-y-auto p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="mb-1 text-[11px] font-semibold uppercase tracking-widest text-primary">
                {lot.category} · {lot.condition}
              </div>
              <h2 className="font-display text-xl font-bold leading-tight sm:text-2xl">{lot.title}</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Продавец <span className="text-foreground/90">{lot.seller}</span>
                {lot.sellerRating > 0 && <> · рейтинг {lot.sellerRating.toFixed(1)}</>}
                {showWatchers && <> · наблюдают {lot.watchers}</>}
              </p>
            </div>
            <button
              onClick={onToggleFavorite}
              className={`shrink-0 rounded-full border p-2.5 transition ${
                isFavorite
                  ? 'border-primary/60 bg-primary/15 text-primary'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              aria-label="В избранное"
            >
              <Heart className={`h-4 w-4 ${isFavorite ? 'fill-current' : ''}`} />
            </button>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{lot.description}</p>

          <div className="mt-5 grid grid-cols-3 gap-3">
            <div className="rounded-lg border bg-background/50 p-3">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Ставка</div>
              <div className="font-display text-lg font-bold text-primary tabular">
                {formatMoney(lot.currentBid)}
              </div>
            </div>
            <div className="rounded-lg border bg-background/50 p-3">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Ставок</div>
              <div className="font-display text-lg font-bold tabular">{lot.bidCount}</div>
            </div>
            <div className="rounded-lg border bg-background/50 p-3">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Мин. шаг</div>
              <div className="font-display text-lg font-bold tabular">
                {formatMoney(lot.minIncrement)}
              </div>
            </div>
          </div>

          {isYouLeading && !ended && (
            <p className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-400">
              Сейчас вы лидируете — следующая минимальная ставка {formatMoney(minNext)}.
            </p>
          )}

          {!ended && (
            <form
              className="mt-5 flex flex-col gap-3 sm:flex-row"
              onSubmit={(e) => {
                e.preventDefault();
                if (valid) {
                  onPlaceBid(lot, amountNum);
                  setAmount('');
                }
              }}
            >
              <div className="relative flex-1">
                <input
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/[^\d\s]/g, ''))}
                  inputMode="numeric"
                  placeholder={`Не менее ${formatMoney(minNext)}`}
                  className={`w-full rounded-lg border bg-background/60 py-3 pl-4 pr-12 text-sm font-semibold tabular outline-none transition focus:ring-2 ${
                    amount && !valid
                      ? 'border-destructive/70 focus:ring-destructive/20'
                      : 'focus:border-primary/60 focus:ring-primary/20'
                  }`}
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                  ₽
                </span>
              </div>
              <button
                type="submit"
                disabled={!valid}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-bold text-primary-foreground transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Gavel className="h-4 w-4" />
                Сделать ставку
              </button>
            </form>
          )}
          {amount && !valid && !ended && (
            <p className="mt-2 text-xs text-destructive">
              Минимальная следующая ставка — {formatMoney(minNext)} (текущая + шаг{' '}
              {formatMoney(lot.minIncrement)}).
            </p>
          )}

          <div className="mt-6">
            <h3 className="mb-3 text-sm font-semibold">История ставок</h3>
            {lot.bids.length === 0 ? (
              <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
                Ставок пока нет — станьте первым.
              </p>
            ) : (
              <ul className="space-y-2">
                {lot.bids.map((b, i) => (
                  <li
                    key={b.id}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-sm ${
                      i === 0 ? 'glow-amber border-primary/40 bg-primary/5' : 'bg-background/40'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold ${
                          b.isYou ? 'bg-primary text-primary-foreground' : 'bg-secondary text-foreground/80'
                        }`}
                      >
                        {b.bidder.slice(0, 1).toUpperCase()}
                      </div>
                      <div>
                        <div className={`font-semibold ${b.isYou ? 'text-primary' : ''}`}>
                          {b.isYou ? 'вы' : b.bidder}
                          {i === 0 && (
                            <span className="ml-2 rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-primary">
                              лидер
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-muted-foreground">{timeAgo(b.at)}</div>
                      </div>
                    </div>
                    <div className="font-display font-bold tabular">{formatMoney(b.amount)}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------- bids ------------------------------------ */

function BidsSection({
  myBids,
  lots,
  onOpenLot,
  isLive,
}: {
  myBids: Array<{ lot: Lot; bid: Bid }>;
  lots: Lot[];
  onOpenLot: (id: string) => void;
  isLive: boolean;
}) {
  return (
    <div className="space-y-6 rise-in">
      <div>
        <h1 className="font-display text-3xl font-bold">Мои ставки</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {isLive
            ? 'Ваши ставки, загруженные из backend.'
            : 'История ваших ставок по всем лотам со статусом лидерства в реальном времени.'}
        </p>
      </div>
      {myBids.length === 0 ? (
        <div className="rounded-xl border border-dashed p-12 text-center">
          <Gavel className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            Вы ещё не делали ставок. Откройте торговую площадку и сделайте первую.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border">
          {myBids.map(({ lot, bid }) => {
            const leading =
              lot.endsInSec > 0 &&
              (bid.isYou
                ? lot.bids[0]?.bidder === YOU || lot.bids[0]?.id === bid.id
                : false);
            const won = lot.endsInSec <= 0 && lot.bids[0]?.id === bid.id;
            return (
              <button
                key={bid.id}
                onClick={() => onOpenLot(lot.id)}
                className="flex w-full items-center gap-4 border-b bg-card/50 px-4 py-3 text-left transition last:border-0 hover:bg-card"
              >
                <img src={lot.image} alt="" className="h-12 w-16 shrink-0 rounded-md object-cover" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{lot.title}</div>
                  <div className="text-[11px] text-muted-foreground">
                    ваша ставка {formatMoney(bid.amount)} · {timeAgo(bid.at)}
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    won
                      ? 'bg-primary text-primary-foreground'
                      : leading
                        ? 'bg-primary/15 text-primary'
                        : 'bg-secondary text-muted-foreground'
                  }`}
                >
                  {won ? 'вы выиграли' : leading ? 'вы лидируете' : 'перебита'}
                </span>
              </button>
            );
          })}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Всего активных лотов на площадке: {lots.filter((l) => l.endsInSec > 0).length}.
      </p>
    </div>
  );
}

/* ------------------------------ notifications -------------------------------- */

function NotificationsSection({
  notifications,
  onReadAll,
}: {
  notifications: AppNotification[];
  onReadAll: () => void;
}) {
  return (
    <div className="space-y-6 rise-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">Уведомления</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            События торгов: перебитые ставки, окончание торгов, системные сообщения.
          </p>
        </div>
        <button
          onClick={onReadAll}
          className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold transition hover:border-primary/50 hover:text-primary"
        >
          <CheckCheck className="h-4 w-4" />
          Прочитать все
        </button>
      </div>
      <ul className="space-y-2">
        {notifications.map((n) => (
          <li
            key={n.id}
            className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${
              n.read ? 'bg-card/40 opacity-70' : 'glow-amber bg-card/70'
            }`}
          >
            <span
              className={`mt-0.5 rounded-md p-1.5 ${
                n.kind === 'outbid'
                  ? 'bg-destructive/15 text-destructive'
                  : n.kind === 'win'
                    ? 'bg-primary/15 text-primary'
                    : 'bg-secondary text-foreground/80'
              }`}
            >
              {n.kind === 'outbid' ? <Zap className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold">{n.title}</span>
                {!n.read && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
                <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">
                  {timeAgo(n.at)}
                </span>
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{n.body}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ----------------------------------- api ------------------------------------- */

function ApiSection({ live }: { live: boolean }) {
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function copy(path: string) {
    try {
      await navigator.clipboard.writeText(path);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = path;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(path);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(null), 1500);
    toast.success('Эндпоинт скопирован', { description: path });
  }

  const colors: Record<string, string> = {
    GET: 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10',
    POST: 'text-amber-400 border-amber-500/40 bg-amber-500/10',
    PATCH: 'text-sky-400 border-sky-500/40 bg-sky-500/10',
    DELETE: 'text-red-400 border-red-500/40 bg-red-500/10',
  };

  return (
    <div className="space-y-6 rise-in">
      <div>
        <h1 className="font-display text-3xl font-bold">REST API backend</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Контракт, реализованный в backend-курсовой (Node.js, Express, TypeScript, PostgreSQL,
          JWT-аутентификация, роли USER/ADMIN, транзакционное размещение ставок).
          {live && (
            <span className="ml-2 inline-flex items-center gap-1 font-semibold text-emerald-400">
              <span className="live-dot h-1.5 w-1.5 rounded-full bg-emerald-400" /> сервер сейчас онлайн
            </span>
          )}
        </p>
      </div>
      <div className="overflow-hidden rounded-xl border">
        {API_ENDPOINTS.map((e) => (
          <div
            key={e.method + e.path}
            className="flex flex-col gap-2 border-b bg-card/50 px-4 py-3 last:border-0 sm:flex-row sm:items-center sm:gap-4"
          >
            <div className="flex items-center gap-3 sm:w-96 sm:shrink-0">
              <span
                className={`w-16 shrink-0 rounded border px-1.5 py-0.5 text-center text-[11px] font-bold ${colors[e.method]}`}
              >
                {e.method}
              </span>
              <code className="truncate text-xs text-foreground/90">{e.path}</code>
              <button
                onClick={() => copy(e.path)}
                className="ml-auto shrink-0 rounded p-1.5 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                aria-label="Копировать"
              >
                {copied === e.path ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
            <div className="flex items-center gap-3 text-xs text-muted-foreground sm:flex-1">
              <span className="flex-1">{e.description}</span>
              {e.auth && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-foreground/70">
                  <ShieldCheck className="h-3 w-3" /> JWT
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Полная спецификация — в <code>auction-platform-backend/docs/api-contract.md</code>, план
        отчёта — в <code>docs/report-outline.md</code>.
      </p>
    </div>
  );
}

/* --------------------------------- helpers ----------------------------------- */

function timeAgo(d: Date): string {
  const s = Math.max(1, Math.floor((Date.now() - d.getTime()) / 1000));
  if (s < 60) return `${s} с назад`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} мин назад`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} ч назад`;
  return `${Math.floor(h / 24)} дн назад`;
}

function plural(n: number, one: string, few: string, many: string): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 14) return many;
  switch (n % 10) {
    case 1:
      return one;
    case 2:
    case 3:
    case 4:
      return few;
    default:
      return many;
  }
}
