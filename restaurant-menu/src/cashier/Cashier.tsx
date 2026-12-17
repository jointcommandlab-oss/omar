// The screen at the till: orders arrive from the tables as guests confirm them, ring until
// someone accepts them, move on to "being prepared" and "served", and each table's bill is
// closed here when it is paid at the till, or by itself when the guest pays from their phone.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  Banknote,
  BellOff,
  BellRing,
  Check,
  ChefHat,
  ChevronDown,
  Clock3,
  CreditCard,
  Languages,
  Loader2,
  LogOut,
  ReceiptText,
  Smartphone,
  Store,
  Undo2,
  WifiOff,
  X,
} from 'lucide-react';
import { useData } from '../lib/store';
import { useA, useLang } from '../lib/i18n';
import { price, tx } from '../lib/format';
import type { OrderStatus, TableOrder } from '../lib/table';
import { cashierCode, closeTable, formatKey, getBoard, ownerKey, serverInfo, setOrderStatus, signIn, type Board, type ServerError } from '../lib/server';
import { Confirm } from '../components/ui';
import { Monogram } from '../components/art';
import { ring, soundReady, unlockSound } from './sound';

// The same panel the owner uses, without the café's settings: dishes, prices, what is sold out, the tables' codes.
const MenuPanel = lazy(() => import('../admin/Admin').then((m) => ({ default: m.Panel })));

const errCode = (e: unknown) => (e as { code?: ServerError })?.code ?? 'server';
const MUTE = 'offcafe.cashierMute';
const SEEN_ALERTS = 'offcafe.cashierSeenAlerts';
/** A bill paid in the last half hour stays in sight, so the cashier sees it was settled. */
const JUST_PAID = 30 * 60 * 1000;

// ---------------------------------------------------------------- following the board

function useBoard(key: string, onDenied: () => void) {
  const [board, setBoard] = useState<Board | null>(null);
  const [online, setOnline] = useState(true);
  /** The server's clock minus this device's. */
  const skew = useRef(0);
  const again = useRef<() => void>(() => undefined);

  useEffect(() => {
    if (!key) return;
    let dead = false;
    let timer = 0;
    let running = false;
    let queued = false;
    let tag = '';
    const ask = async () => {
      if (running) {
        queued = true;
        return;
      }
      running = true;
      window.clearTimeout(timer);
      let wait = 3000;
      let stop = false;
      try {
        const got = await getBoard(key, tag);
        if (!dead) {
          if (got) {
            tag = got.tag;
            skew.current = got.board.now - Date.now();
            setBoard(got.board);
          }
          setOnline(true);
        }
      } catch (e) {
        const code = errCode(e);
        if (code === 'key_wrong') stop = true;
        else {
          if (code === 'rate_limited') wait = 60_000;
          if (!dead) setOnline(false);
        }
      }
      running = false;
      if (dead) return;
      if (stop) return onDenied();
      if (queued) {
        queued = false;
        ask();
      } else timer = window.setTimeout(ask, wait);
    };
    again.current = () => {
      tag = '';
      ask();
    };
    ask();
    const seen = () => document.visibilityState === 'visible' && ask();
    document.addEventListener('visibilitychange', seen);
    return () => {
      dead = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', seen);
    };
  }, [key, onDenied]);

  const refresh = useCallback(() => again.current(), []);
  return { board, online, skew, refresh };
}

/** Keep the tablet's screen on while this screen is open. */
function useAwake() {
  useEffect(() => {
    let lock: { release(): Promise<void> } | null = null;
    let dead = false;
    const hold = async () => {
      try {
        const nav = navigator as Navigator & { wakeLock?: { request(kind: 'screen'): Promise<{ release(): Promise<void> }> } };
        if (!nav.wakeLock || document.visibilityState !== 'visible') return;
        const got = await nav.wakeLock.request('screen');
        if (dead) got.release().catch(() => undefined);
        else lock = got;
      } catch {
        /* low battery, or the browser says no: the screen sleeps as usual */
      }
    };
    hold();
    const back = () => document.visibilityState === 'visible' && hold();
    document.addEventListener('visibilitychange', back);
    return () => {
      dead = true;
      document.removeEventListener('visibilitychange', back);
      lock?.release().catch(() => undefined);
    };
  }, []);
}

// ---------------------------------------------------------------- the door

function Gate({ onIn, denied }: { onIn: (key: string) => void; denied: boolean }) {
  const { data } = useData();
  const a = useA();
  const [v, setV] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ServerError | ''>(denied ? 'key_wrong' : '');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!v.trim() || busy) return;
    // The tap that sends the code is also the one that lets the bell ring later.
    unlockSound();
    setBusy(true);
    setErr('');
    const r = await signIn(v);
    setBusy(false);
    // The device keeps the token it was given, not the code that was typed.
    if (typeof r === 'string') setErr(r);
    else onIn(r.token);
  };

  return (
    <div className="grid min-h-dvh place-items-center bg-brand p-5 text-brand-ink">
      <form onSubmit={submit} className="anim-rise w-full max-w-sm rounded-[28px] bg-white p-7 text-center text-ink shadow-pop" data-testid="cashier-gate">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-brand-soft text-brand">
          <Store size={28} strokeWidth={1.6} />
        </span>
        <h1 className="mt-4 font-display text-[28px] leading-tight">{a('شاشة الكاشير', 'Cashier screen')}</h1>
        <p className="mt-1 text-[15px] text-muted">{tx(data.settings.name, a('ar', 'en') as 'ar' | 'en')}</p>
        <label className="mt-6 block text-start text-[14px] font-medium" htmlFor="cashier-code">
          {a('رمز الكاشير', 'Cashier code')}
        </label>
        <input
          id="cashier-code"
          value={v}
          onChange={(e) => setV(formatKey(e.target.value).slice(0, 24))}
          inputMode="numeric"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          dir="ltr"
          placeholder="0000-0000"
          className="mt-2 h-14 w-full rounded-2xl border border-line bg-page px-4 text-center text-[24px] tracking-[0.12em] tabular-nums outline-none focus:border-brand"
        />
        {err && (
          <p role="alert" className="mt-3 text-[14px] text-[#b3261e]">
            {err === 'key_wrong'
              ? a('الرمز غير صحيح.', 'That code is not right.')
              : err === 'rate_limited'
                ? a('محاولات كثيرة. انتظر ربع ساعة ثم جرّب.', 'Too many tries. Wait fifteen minutes, then try again.')
                : a('تعذّر الاتصال بالسيرفر. جرّب مرة أخرى.', 'The server could not be reached. Try again.')}
          </p>
        )}
        <button type="submit" disabled={busy || !v.trim()} className="mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-brand text-[17px] font-medium text-brand-ink disabled:opacity-50">
          {busy && <Loader2 size={18} className="animate-spin" />}
          {a('دخول', 'Open')}
        </button>
        <p className="mt-4 text-[13px] leading-relaxed text-muted">
          {a('الرمز محفوظ على السيرفر، ويظهر بالأمر:', 'The code is kept on the server; this command shows it:')}{' '}
          <code dir="ltr" className="rounded bg-page px-1.5 py-0.5 text-[12px] text-ink">
            offcafe-menu cashier-code
          </code>
        </p>
        <a href="#" className="mt-3 inline-block text-[14px] text-brand underline-offset-4 hover:underline">
          {a('رجوع إلى المنيو', 'Back to the menu')}
        </a>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------- the board

type Ask =
  | { kind: 'cancel'; order: TableOrder }
  | { kind: 'cash' | 'card' | 'void'; table: number; due: number };

interface Note {
  id: number;
  text: string;
  tone: 'order' | 'paid' | 'plain' | 'bad';
  undo?: () => void;
}

export default function Cashier() {
  const a = useA();
  const [server, setServer] = useState<boolean | null>(null);
  const [key, setKey] = useState(() => cashierCode.get());
  const [denied, setDenied] = useState(false);
  useEffect(() => {
    let on = true;
    (async () => {
      const ok = await serverInfo();
      // The owner's own device is let in with the key it already holds.
      if (ok && !cashierCode.get() && ownerKey.get()) {
        const r = await signIn(ownerKey.get());
        if (on && typeof r !== 'string') {
          cashierCode.set(r.token);
          setKey(r.token);
        }
      }
      if (on) setServer(ok);
    })();
    return () => {
      on = false;
    };
  }, []);
  const onDenied = useCallback(() => {
    cashierCode.clear();
    setKey('');
    setDenied(true);
  }, []);

  if (server === null)
    return (
      <div className="grid min-h-dvh place-items-center bg-brand text-brand-ink">
        <Loader2 size={30} className="animate-spin opacity-80" />
      </div>
    );
  if (!server)
    return (
      <div className="grid min-h-dvh place-items-center bg-brand p-6 text-brand-ink">
        <div className="max-w-sm rounded-[28px] bg-white p-7 text-center text-ink shadow-pop">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-brand-soft text-brand">
            <Store size={28} strokeWidth={1.6} />
          </span>
          <h1 className="mt-4 font-display text-[26px]">{a('شاشة الكاشير', 'Cashier screen')}</h1>
          <p className="mt-2 leading-relaxed text-muted">
            {a('تعمل هذه الشاشة عندما يكون المنيو على سيرفر المطعم، فهو الذي يستقبل طلبات الطاولات.', 'This screen works when the menu runs on the restaurant’s own server, which is what receives the tables’ orders.')}
          </p>
          <a href="#" className="mt-5 inline-flex h-12 items-center rounded-full bg-brand px-6 text-brand-ink">
            {a('رجوع إلى المنيو', 'Back to the menu')}
          </a>
        </div>
      </div>
    );
  if (!key)
    return (
      <Gate
        denied={denied}
        onIn={(k) => {
          cashierCode.set(k);
          setDenied(false);
          setKey(cashierCode.get() || k);
        }}
      />
    );
  return (
    <BoardScreen
      keyValue={key}
      onDenied={onDenied}
      onLeave={() => {
        cashierCode.clear();
        setKey('');
      }}
    />
  );
}

function BoardScreen({ keyValue, onDenied, onLeave }: { keyValue: string; onDenied: () => void; onLeave: () => void }) {
  const { data } = useData();
  const { lang, toggle } = useLang();
  const a = useA();
  const s = data.settings;
  const { board, online, skew, refresh } = useBoard(keyValue, onDenied);
  useAwake();

  const money = useCallback((fils: number) => price(fils / 100, s, lang), [s, lang]);
  const [muted, setMuted] = useState(() => {
    try {
      return localStorage.getItem(MUTE) === '1';
    } catch {
      return false;
    }
  });
  const [sound, setSound] = useState(soundReady);
  const [rings, setRings] = useState(0);
  const [notes, setNotes] = useState<Note[]>([]);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [busy, setBusy] = useState<string>('');
  /** The orders, or the menu and the tables' codes. The orders go on arriving and ringing either way. */
  const [view, setView] = useState<'orders' | 'menu'>('orders');
  // Payments that need a look stay on the screen until someone here says they have seen them.
  const [seenAlerts, setSeenAlerts] = useState<number[]>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(SEEN_ALERTS) || '[]');
      return Array.isArray(v) ? v.filter((x) => typeof x === 'number') : [];
    } catch {
      return [];
    }
  });
  const alerts = (board?.alerts ?? []).filter((x) => !seenAlerts.includes(x.id));
  const dismissAlert = (id: number) => {
    const next = [...seenAlerts, id].slice(-200);
    setSeenAlerts(next);
    try {
      localStorage.setItem(SEEN_ALERTS, JSON.stringify(next));
    } catch {
      /* kept for this visit only */
    }
  };
  const [, setTick] = useState(0);

  // "3 min ago" keeps moving while nothing else changes.
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 20_000);
    return () => window.clearInterval(id);
  }, []);

  // The first tap anywhere lets the bell ring (a browser rule for sound).
  useEffect(() => {
    if (sound) return;
    let on = true;
    const tap = () => unlockSound().then((ok) => on && ok && setSound(true));
    tap();
    document.addEventListener('pointerdown', tap);
    document.addEventListener('keydown', tap);
    return () => {
      on = false;
      document.removeEventListener('pointerdown', tap);
      document.removeEventListener('keydown', tap);
    };
  }, [sound]);

  const say = useCallback((n: Omit<Note, 'id'>, ms = 6000) => {
    const id = Date.now() + Math.random();
    setNotes((list) => [...list.slice(-2), { ...n, id }]);
    window.setTimeout(() => setNotes((list) => list.filter((x) => x.id !== id)), ms);
  }, []);
  const bell = useCallback(
    (kind: 'order' | 'paid') => {
      setRings((n) => n + 1);
      if (!muted) ring(kind);
    },
    [muted],
  );

  const orders = useMemo(() => board?.orders ?? [], [board]);
  const fresh = useMemo(() => orders.filter((o) => o.status === 'new'), [orders]);
  const cooking = useMemo(() => orders.filter((o) => o.status === 'preparing'), [orders]);
  const now = Date.now() + skew.current;

  /** Unpaid, not cancelled: what each table owes. */
  const bills = useMemo(() => {
    const by = new Map<number, TableOrder[]>();
    for (const o of orders) if (!o.paidAt && o.status !== 'cancelled') by.set(o.table, [...(by.get(o.table) ?? []), o]);
    return [...by.entries()].sort((x, y) => x[0] - y[0]).map(([table, list]) => ({ table, list, due: list.reduce((sum, o) => sum + o.total, 0) }));
  }, [orders]);
  /** Bills closed a moment ago: one row per payment. */
  const paid = useMemo(() => {
    const by = new Map<string, { table: number; at: number; how: string; total: number }>();
    for (const o of orders) {
      if (!o.paidAt || now - o.paidAt > JUST_PAID) continue;
      const k = `${o.table}:${o.paidAt}`;
      const row = by.get(k) ?? { table: o.table, at: o.paidAt, how: o.paidBy ?? '', total: 0 };
      row.total += o.total;
      by.set(k, row);
    }
    return [...by.values()].sort((x, y) => y.at - x.at);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders, Math.floor(now / 60_000)]);

  // What is new since the last look: an order, or a bill paid from a phone.
  const known = useRef<{ ids: Set<number>; paid: Set<number> } | null>(null);
  useEffect(() => {
    if (!board) return;
    const ids = new Set(board.orders.map((o) => o.id));
    const online = new Set(board.orders.filter((o) => o.paidAt && o.paidBy === 'online').map((o) => o.id));
    const before = known.current;
    known.current = { ids, paid: online };
    if (!before) return;
    const came = board.orders.filter((o) => o.status === 'new' && !before.ids.has(o.id));
    const settled = board.orders.filter((o) => online.has(o.id) && !before.paid.has(o.id));
    if (came.length) {
      bell('order');
      const tables = [...new Set(came.map((o) => o.table))].join(a('، ', ', '));
      say({ tone: 'order', text: `${a('طلب جديد · طاولة', 'New order · Table')} ${tables}` });
    }
    if (settled.length) {
      if (!came.length) bell('paid');
      for (const table of new Set(settled.map((o) => o.table))) {
        const sum = settled.filter((o) => o.table === table).reduce((n, o) => n + o.total, 0);
        say({ tone: 'paid', text: `${a('طاولة', 'Table')} ${table} ${a('دفعت من الجوال', 'paid from the phone')} · ${money(sum)}` }, 12_000);
      }
    }
  }, [board, bell, say, a, money]);

  // An order nobody accepted yet keeps ringing.
  const waiting = fresh.length;
  useEffect(() => {
    if (!waiting) return;
    bell('order');
    const id = window.setInterval(() => bell('order'), 8000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting > 0, bell]);

  // The tab says so too, for a screen that shows something else.
  useEffect(() => {
    const was = document.title;
    document.title = waiting ? `(${waiting}) ${a('طلب جديد', 'New order')}` : a('الكاشير', 'Cashier');
    return () => {
      document.title = was;
    };
  }, [waiting, a]);

  const act = async (tag: string, run: () => Promise<void>, done?: () => void) => {
    if (busy) return;
    setBusy(tag);
    try {
      await run();
      done?.();
    } catch (e) {
      const code = errCode(e);
      if (code === 'key_wrong') return onDenied();
      say({ tone: 'bad', text: code === 'not_allowed' ? a('تغيّرت حالة الطلب. حُدّثت الشاشة.', 'That order has changed. The screen was refreshed.') : a('تعذّر تنفيذ العملية. جرّب مرة أخرى.', 'That did not go through. Try again.') });
    } finally {
      setBusy('');
      refresh();
    }
  };
  const move = (o: TableOrder, status: OrderStatus, done?: () => void) => act(`${o.id}:${status}`, () => setOrderStatus(keyValue, o.id, status), done);
  const serve = (o: TableOrder) =>
    move(o, 'served', () =>
      say(
        {
          tone: 'plain',
          text: `${a('قُدّم طلب طاولة', 'Served: table')} ${o.table}`,
          undo: () => move({ ...o, status: 'served' }, 'preparing'),
        },
        8000,
      ),
    );

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    try {
      localStorage.setItem(MUTE, next ? '1' : '0');
    } catch {
      /* kept for this visit only */
    }
    if (!next) unlockSound().then((ok) => ok && (setSound(true), ring('paid')));
  };

  const empty = !!board && !fresh.length && !cooking.length && !bills.length && !paid.length;
  /** Taking anything off a bill (an accepted order, a whole bill) is the owner's alone. */
  const owner = board?.role === 'owner';

  return (
    <div className="print-free flex h-dvh flex-col bg-page text-ink" data-testid="cashier" data-rings={rings} data-waiting={waiting} data-view={view} data-role={board?.role ?? ''}>
      <header className="no-print safe-t shrink-0 bg-brand text-brand-ink">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
          <Monogram s={s} size={40} />
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-[20px] leading-tight">{a('شاشة الكاشير', 'Cashier screen')}</h1>
            <p className="flex items-center gap-1.5 text-[12px] opacity-85" role="status">
              {online ? <span className="h-2 w-2 rounded-full bg-[#6fd49a]" /> : <WifiOff size={13} className="text-[#ffb4ab]" />}
              {online ? a('متصل · تصل الطلبات مباشرة', 'Connected · orders arrive live') : a('انقطع الاتصال… إعادة المحاولة', 'Connection lost… trying again')}
            </p>
          </div>
          <div className="order-last flex w-full rounded-full bg-white/10 p-1 sm:order-none sm:w-auto" role="tablist" aria-label={a('أقسام الشاشة', 'Parts of the screen')}>
            {(
              [
                ['orders', a('الطلبات', 'Orders')],
                ['menu', a('المنيو والرموز', 'Menu and codes')],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={view === id}
                onClick={() => setView(id)}
                className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-full px-4 text-[15px] sm:flex-none ${view === id ? 'bg-page font-semibold text-brand' : ''}`}
              >
                {label}
                {id === 'orders' && waiting > 0 && view !== 'orders' && <span className="grid h-6 min-w-6 animate-pulse place-items-center rounded-full bg-[#e0a100] px-1.5 text-[13px] font-semibold text-[#2a1a1d] tabular-nums">{waiting}</span>}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={toggleMute}
            aria-pressed={!muted}
            aria-label={muted ? a('تشغيل صوت التنبيه', 'Turn the bell on') : a('كتم صوت التنبيه', 'Mute the bell')}
            className={`grid h-11 w-11 place-items-center rounded-full ${muted ? 'bg-white/10 opacity-70' : 'bg-white/20'}`}
          >
            {muted ? <BellOff size={20} /> : <BellRing key={rings} size={20} className={rings ? 'anim-pop' : ''} />}
          </button>
          <button type="button" onClick={toggle} aria-label={a('English', 'العربية')} className="flex h-11 items-center gap-1.5 rounded-full bg-white/10 px-3.5 text-[14px]">
            <Languages size={18} />
            <span lang={lang === 'ar' ? 'en' : 'ar'}>{a('EN', 'ع')}</span>
          </button>
          <button type="button" onClick={onLeave} aria-label={a('قفل الشاشة', 'Lock the screen')} className="grid h-11 w-11 place-items-center rounded-full bg-white/10">
            <LogOut size={19} className="rtl:-scale-x-100" />
          </button>
        </div>
      </header>

      {!muted && !sound && (
        <button type="button" onClick={() => unlockSound().then((ok) => ok && (setSound(true), ring('paid')))} className="no-print flex shrink-0 items-center justify-center gap-2 bg-[#fff3cd] px-4 py-3 text-[15px] font-medium text-[#7a5a00]">
          <BellRing size={18} />
          {a('اضغط هنا مرة واحدة لتفعيل صوت التنبيه عند وصول الطلبات', 'Tap here once so the bell can ring when orders arrive')}
        </button>
      )}
      {board && !board.published && (
        <p className="no-print shrink-0 bg-[#fde7e4] px-4 py-3 text-center text-[15px] leading-relaxed text-[#8c1d18]" role="alert">
          {a('المنيو لم يُنشر على السيرفر بعد، فلا تُقبل طلبات الطاولات. يفتح المالك لوحة الإدارة ويضغط «نشر».', 'The menu is not published on the server yet, so tables cannot order. The owner opens the admin panel and presses Publish.')}
        </p>
      )}
      {board && board.published && !board.ordering && (
        <p className="no-print shrink-0 bg-[#fff3cd] px-4 py-3 text-center text-[15px] text-[#7a5a00]" role="status">
          {a('الطلب من الطاولات متوقف الآن (المنيو في وضع التصفح فقط من الإعدادات).', 'Ordering from tables is off right now (the menu is set to browsing only in Settings).')}
        </p>
      )}

      {alerts.map((x) => (
        <div key={x.id} data-testid="pay-alert" data-kind={x.kind} role="alert" className="no-print flex shrink-0 items-center gap-3 bg-[#fde7e4] px-4 py-3 text-[15px] leading-relaxed text-[#8c1d18]">
          <CreditCard size={20} className="shrink-0" />
          <p className="min-w-0 flex-1">
            {x.kind === 'refund'
              ? `${a('طاولة', 'Table')} ${x.table}${a(': دُفع من الجوال', ': the phone payment took')} ${money(x.amount)} ${a(
                  'زيادة عن الفاتورة (طلب أُلغي أو دُفع عند الكاشير أثناء الدفع). أرجِع هذا المبلغ للزبون من لوحة شركة الدفع.',
                  'more than the bill (an order was cancelled or paid at the till meanwhile). Give that amount back to the guest from the payment company’s dashboard.',
                )}`
              : `${a('طاولة', 'Table')} ${x.table}${a(': وصلت دفعة من الجوال بمبلغ لا يطابق الفاتورة', ': a phone payment arrived for another amount than the bill')} (${money(x.amount)})${a(
                  '، فبقيت الفاتورة مفتوحة. راجع لوحة شركة الدفع قبل إغلاقها.',
                  ', so the bill stays open. Check the payment company’s dashboard before closing it.',
                )}`}
          </p>
          <button type="button" onClick={() => dismissAlert(x.id)} className="h-10 shrink-0 rounded-full border border-[#8c1d18]/40 px-4 text-[14px] font-medium">
            {a('تم الاطلاع', 'Seen')}
          </button>
        </div>
      ))}

      {view === 'menu' ? (
        <div className="print-free min-h-0 flex-1 overflow-y-auto">
          <Suspense
            fallback={
              <div className="grid place-items-center py-24 text-muted">
                <Loader2 size={28} className="animate-spin" />
              </div>
            }
          >
            <MenuPanel staff onDenied={onDenied} />
          </Suspense>
        </div>
      ) : !board ? (
        <div className="grid flex-1 place-items-center text-muted">
          <Loader2 size={28} className="animate-spin" />
        </div>
      ) : empty ? (
        <div className="grid flex-1 place-items-center p-8 text-center">
          <div>
            <span className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-brand-soft text-brand">
              <ReceiptText size={40} strokeWidth={1.3} />
            </span>
            <p className="mt-5 font-display text-[26px]">{a('لا توجد طلبات الآن', 'No orders right now')}</p>
            <p className="mt-1 text-muted">{a('عندما يؤكد زبون طلبه من طاولته، يظهر هنا ويرنّ الجرس.', 'When a guest confirms an order at their table, it appears here and the bell rings.')}</p>
          </div>
        </div>
      ) : (
        <main className="grid min-h-0 flex-1 content-start gap-x-4 gap-y-6 overflow-y-auto p-4 lg:grid-cols-3 lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden">
          <Column title={a('طلبات جديدة', 'New orders')} count={fresh.length} tone={fresh.length ? 'hot' : 'calm'} testid="col-new">
            {fresh.length === 0 && <Empty text={a('لا طلبات بانتظار القبول', 'Nothing waiting to be accepted')} />}
            {fresh.map((o) => (
              <OrderCard key={o.id} order={o} now={now} money={money} hot>
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => move(o, 'preparing')}
                  className="flex h-14 flex-1 items-center justify-center gap-2 rounded-full bg-brand text-[17px] font-medium text-brand-ink disabled:opacity-60"
                >
                  {busy === `${o.id}:preparing` ? <Loader2 size={19} className="animate-spin" /> : <ChefHat size={20} />}
                  {a('قبول وبدء التحضير', 'Accept and prepare')}
                </button>
                {!o.paidAt && (
                  <button type="button" disabled={!!busy} onClick={() => setAsk({ kind: 'cancel', order: o })} className="h-14 rounded-full border border-line px-5 text-[15px] text-[#b3261e] disabled:opacity-60">
                    {a('رفض', 'Decline')}
                  </button>
                )}
              </OrderCard>
            ))}
          </Column>

          <Column title={a('قيد التحضير', 'Being prepared')} count={cooking.length} tone="calm" testid="col-preparing">
            {cooking.length === 0 && <Empty text={a('لا شيء في المطبخ الآن', 'Nothing in the kitchen right now')} />}
            {cooking.map((o) => (
              <OrderCard key={o.id} order={o} now={now} money={money}>
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => serve(o)}
                  className="flex h-14 flex-1 items-center justify-center gap-2 rounded-full bg-[#17603a] text-[17px] font-medium text-white disabled:opacity-60"
                >
                  {busy === `${o.id}:served` ? <Loader2 size={19} className="animate-spin" /> : <Check size={20} />}
                  {a('قُدّم على الطاولة', 'Served to the table')}
                </button>
                {!o.paidAt && owner && (
                  <button type="button" disabled={!!busy} onClick={() => setAsk({ kind: 'cancel', order: o })} aria-label={a('إلغاء الطلب', 'Cancel the order')} className="grid h-14 w-14 place-items-center rounded-full border border-line text-[#b3261e] disabled:opacity-60">
                    <X size={20} />
                  </button>
                )}
              </OrderCard>
            ))}
          </Column>

          <Column title={a('الحساب', 'Bills')} count={bills.length} tone="calm" testid="col-bills">
            {bills.length === 0 && <Empty text={a('لا فواتير مفتوحة', 'No open bills')} />}
            {bills.map((b) => (
              <BillCard key={b.table} table={b.table} list={b.list} due={b.due} money={money} busy={busy} payOnline={board.pay.online} canVoid={owner} onAsk={setAsk} />
            ))}
            {paid.length > 0 && (
              <section className="pt-2">
                <h3 className="px-1 pb-2 text-[13px] font-medium text-muted">{a('دُفعت قبل قليل', 'Paid a moment ago')}</h3>
                <ul className="space-y-2">
                  {paid.map((p) => (
                    <li key={`${p.table}:${p.at}`} data-testid="paid-row" data-how={p.how} className="flex items-center gap-3 rounded-2xl bg-[#e6f4ea] px-4 py-3 text-[#17603a]">
                      {p.how === 'online' ? <Smartphone size={18} className="shrink-0" /> : p.how === 'card' ? <CreditCard size={18} className="shrink-0" /> : <Banknote size={18} className="shrink-0" />}
                      <span className="min-w-0 flex-1 text-[15px] font-medium">
                        {a('طاولة', 'Table')} {p.table} · {p.how === 'online' ? a('دفع من الجوال', 'paid from the phone') : p.how === 'card' ? a('بطاقة عند الكاشير', 'card at the till') : a('نقداً', 'cash')}
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums">{money(p.total)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </Column>
        </main>
      )}

      {board && (
        <footer className="no-print safe-b flex shrink-0 flex-wrap items-center justify-center gap-x-4 gap-y-1 border-t border-line bg-white px-4 pt-2.5 text-[12px] text-muted">
          <span className="flex items-center gap-1.5">
            <Smartphone size={13} />
            {board.pay.online
              ? board.pay.test
                ? a('الدفع من الجوال: وضع تجريبي (لا تتحرك أموال حقيقية)', 'Paying from the phone: test mode (no real money moves)')
                : a('الدفع من الجوال مفعّل (Apple Pay وبطاقات)', 'Paying from the phone is on (Apple Pay and cards)')
              : a('الدفع من الجوال غير مفعّل: الحساب عند الكاشير', 'Paying from the phone is off: bills are settled at the till')}
          </span>
        </footer>
      )}

      {notes.length > 0 && (
        <div className="no-print pointer-events-none fixed inset-x-0 bottom-14 z-40 flex flex-col items-center gap-2 px-4" aria-live="assertive">
          {notes.map((n) => (
            <div
              key={n.id}
              data-testid={`note-${n.tone}`}
              className={`anim-rise pointer-events-auto flex max-w-full items-center gap-3 rounded-full px-5 py-3 text-[15px] font-medium shadow-pop ${
                n.tone === 'order' ? 'bg-[#e0a100] text-[#2a1a1d]' : n.tone === 'paid' ? 'bg-[#17603a] text-white' : n.tone === 'bad' ? 'bg-[#b3261e] text-white' : 'bg-ink text-white'
              }`}
            >
              {n.tone === 'order' ? <BellRing size={18} className="shrink-0" /> : n.tone === 'paid' ? <Smartphone size={18} className="shrink-0" /> : null}
              <span className="min-w-0">{n.text}</span>
              {n.undo && (
                <button
                  type="button"
                  onClick={() => {
                    n.undo?.();
                    setNotes((list) => list.filter((x) => x.id !== n.id));
                  }}
                  className="flex shrink-0 items-center gap-1 rounded-full bg-white/20 px-3 py-1 text-[14px]"
                >
                  <Undo2 size={15} />
                  {a('تراجع', 'Undo')}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {ask && (
        <Confirm
          danger={ask.kind === 'cancel' || ask.kind === 'void'}
          yes={ask.kind === 'cancel' ? a('إلغاء الطلب', 'Cancel the order') : ask.kind === 'void' ? a('إلغاء الفاتورة', 'Void the bill') : a('تم الاستلام', 'Received')}
          text={
            ask.kind === 'cancel'
              ? `${a('إلغاء طلب طاولة', 'Cancel the order of table')} ${ask.order.table} (${money(ask.order.total)})${a('؟', '?')}`
              : ask.kind === 'void'
                ? `${a('إلغاء فاتورة طاولة', 'Void the bill of table')} ${ask.table} (${money(ask.due)})${a('؟ تُلغى طلباتها غير المدفوعة.', '? Its unpaid orders are cancelled.')}`
                : `${a('استلمت', 'Received')} ${money(ask.due)} ${ask.kind === 'cash' ? a('نقداً', 'in cash') : a('بالبطاقة', 'by card')} ${a('من طاولة', 'from table')} ${ask.table}${a('؟', '?')}`
          }
          onNo={() => setAsk(null)}
          onYes={() => {
            const q = ask;
            setAsk(null);
            if (q.kind === 'cancel') move(q.order, 'cancelled');
            else
              act(`t${q.table}:${q.kind}`, () => closeTable(keyValue, q.table, q.kind), () => {
                if (q.kind !== 'void') say({ tone: 'plain', text: `${a('أُغلقت فاتورة طاولة', 'Closed the bill of table')} ${q.table}` });
              });
          }}
        />
      )}
    </div>
  );
}

function Column({ title, count, tone, testid, children }: { title: string; count: number; tone: 'hot' | 'calm'; testid: string; children: ReactNode }) {
  return (
    <section className="flex min-h-0 flex-col lg:overflow-hidden" data-testid={testid} aria-label={title}>
      <h2 className="flex shrink-0 items-center gap-2 px-1 pb-3">
        <span className="font-display text-[20px]">{title}</span>
        <span className={`grid h-7 min-w-7 place-items-center rounded-full px-2 text-[14px] font-semibold tabular-nums ${tone === 'hot' ? 'animate-pulse bg-[#e0a100] text-[#2a1a1d]' : 'bg-white text-muted'}`}>{count}</span>
      </h2>
      <div className="space-y-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pb-4 lg:pe-1">{children}</div>
    </section>
  );
}

const Empty = ({ text }: { text: string }) => <p className="rounded-3xl border border-dashed border-line px-4 py-8 text-center text-[14px] text-muted">{text}</p>;

/** "now", "4 min", "1:05 h": how long since. */
function since(ms: number, ar: boolean) {
  const min = Math.max(0, Math.floor(ms / 60_000));
  if (min < 1) return ar ? 'الآن' : 'now';
  if (min < 60) return ar ? `منذ ${min} د` : `${min} min`;
  return ar ? `منذ ${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')} س` : `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')} h`;
}

function TableBadge({ n }: { n: number }) {
  return <span className="grid h-12 min-w-12 shrink-0 place-items-center rounded-2xl bg-brand px-2 font-display text-[24px] font-bold leading-none text-brand-ink tabular-nums">{n}</span>;
}

function Lines({ order }: { order: TableOrder }) {
  const { lang } = useLang();
  const a = useA();
  return (
    <>
      <ul className="space-y-2">
        {order.lines.map((l, k) => (
          <li key={k} className="flex gap-2.5 text-[16px] leading-snug">
            <span className="mt-0.5 grid h-6 min-w-6 shrink-0 place-items-center rounded-md bg-page px-1 text-[14px] font-semibold tabular-nums">{l.qty}</span>
            <span className="min-w-0">
              <span className="font-medium">{tx(l.name, lang)}</span>
              {l.options.length > 0 && <span className="block text-[14px] text-muted">+ {l.options.map((o) => tx(o.name, lang)).join(a('، ', ', '))}</span>}
              {l.note && <span className="mt-0.5 block rounded-lg bg-[#fff3cd] px-2 py-1 text-[14px] text-[#7a5a00]">{l.note}</span>}
            </span>
          </li>
        ))}
      </ul>
      {order.note && (
        <p className="mt-3 rounded-xl bg-[#fff3cd] px-3 py-2 text-[14px] text-[#7a5a00]">
          <span className="font-medium">{a('ملاحظة الزبون: ', 'Guest’s note: ')}</span>
          {order.note}
        </p>
      )}
    </>
  );
}

function OrderCard({ order, now, money, hot = false, children }: { order: TableOrder; now: number; money: (fils: number) => string; hot?: boolean; children: ReactNode }) {
  const { lang } = useLang();
  const a = useA();
  const ar = lang === 'ar';
  const waited = now - (order.status === 'new' ? order.createdAt : order.updatedAt);
  const late = waited > (order.status === 'new' ? 4 : 20) * 60_000;
  return (
    <article data-testid="order" data-order={order.id} data-table={order.table} className={`rounded-3xl bg-white p-4 shadow-card ${hot ? 'border-2 border-[#e0a100]' : 'border border-line'}`}>
      <div className="flex items-center gap-3">
        <TableBadge n={order.table} />
        <div className="min-w-0 flex-1">
          <p className="text-[17px] font-semibold leading-tight">
            {a('طاولة', 'Table')} {order.table}
          </p>
          <p className={`flex items-center gap-1 text-[13px] ${late ? 'font-medium text-[#b3261e]' : 'text-muted'}`}>
            <Clock3 size={13} />
            <span dir="ltr">{new Date(order.createdAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
            <span>· {since(waited, ar)}</span>
            <span className="text-muted">· #{order.id}</span>
          </p>
        </div>
        {order.paidAt && <span className="shrink-0 rounded-full bg-[#e6f4ea] px-2.5 py-1 text-[12px] font-medium text-[#17603a]">{a('مدفوع', 'Paid')}</span>}
      </div>
      <div className="mt-3 border-t border-line pt-3">
        <Lines order={order} />
      </div>
      <div className="mt-3 flex items-baseline justify-between border-t border-line pt-3">
        <span className="text-[14px] text-muted">{a('الإجمالي', 'Total')}</span>
        <span className="text-[17px] font-semibold tabular-nums">{money(order.total)}</span>
      </div>
      <div className="mt-3 flex gap-2">{children}</div>
    </article>
  );
}

function BillCard({
  table,
  list,
  due,
  money,
  busy,
  payOnline,
  canVoid,
  onAsk,
}: {
  table: number;
  list: TableOrder[];
  due: number;
  money: (fils: number) => string;
  busy: string;
  payOnline: boolean;
  /** The owner alone strikes a bill off. */
  canVoid: boolean;
  onAsk: (q: Ask) => void;
}) {
  const a = useA();
  const [open, setOpen] = useState(false);
  const counts = { new: 0, preparing: 0, served: 0, cancelled: 0 } as Record<OrderStatus, number>;
  for (const o of list) counts[o.status]++;
  return (
    <article data-testid="bill" data-table={table} className="rounded-3xl border border-line bg-white p-4 shadow-card">
      <div className="flex items-center gap-3">
        <TableBadge n={table} />
        <div className="min-w-0 flex-1">
          <p className="text-[17px] font-semibold leading-tight">
            {a('طاولة', 'Table')} {table}
          </p>
          <p className="flex flex-wrap gap-x-2 text-[13px] text-muted">
            {counts.new > 0 && <span className="text-[#7a5a00]">{counts.new} {a('جديد', 'new')}</span>}
            {counts.preparing > 0 && <span>{counts.preparing} {a('قيد التحضير', 'being prepared')}</span>}
            {counts.served > 0 && <span className="text-[#17603a]">{counts.served} {a('قُدّم', 'served')}</span>}
          </p>
        </div>
        <span className="shrink-0 font-display text-[24px] font-bold leading-none text-brand tabular-nums" data-testid="bill-due">
          {money(due)}
        </span>
      </div>

      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="mt-2 flex h-10 w-full items-center justify-center gap-1 rounded-full text-[14px] text-muted">
        {open ? a('إخفاء التفاصيل', 'Hide the details') : a('تفاصيل الفاتورة', 'Bill details')}
        <ChevronDown size={16} className={`transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="space-y-3 border-t border-line pt-3">
          {list.map((o) => (
            <div key={o.id}>
              <Lines order={o} />
              <p className="mt-1 text-end text-[14px] text-muted tabular-nums">
                #{o.id} · {money(o.total)}
              </p>
            </div>
          ))}
        </div>
      )}

      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" disabled={!!busy} onClick={() => onAsk({ kind: 'cash', table, due })} className="flex h-12 items-center justify-center gap-2 rounded-full bg-ink text-[15px] font-medium text-white disabled:opacity-60">
          <Banknote size={18} />
          {a('دُفع نقداً', 'Paid in cash')}
        </button>
        <button type="button" disabled={!!busy} onClick={() => onAsk({ kind: 'card', table, due })} className="flex h-12 items-center justify-center gap-2 rounded-full border border-ink text-[15px] font-medium disabled:opacity-60">
          <CreditCard size={18} />
          {a('دُفع بالبطاقة', 'Paid by card')}
        </button>
      </div>
      <div className="mt-1 flex items-center justify-between gap-3">
        <span className="flex items-center gap-1 text-[12px] text-muted">
          {payOnline && (
            <>
              <Smartphone size={12} />
              {a('أو يدفع الزبون من جواله', 'or the guest pays from their phone')}
            </>
          )}
        </span>
        {canVoid ? (
          <button type="button" disabled={!!busy} onClick={() => onAsk({ kind: 'void', table, due })} className="h-10 px-2 text-[13px] text-[#b3261e] disabled:opacity-60">
            {a('إلغاء الفاتورة', 'Void the bill')}
          </button>
        ) : (
          <span className="h-10" />
        )}
      </div>
    </article>
  );
}
