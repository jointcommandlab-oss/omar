// A guest at a table, on the owner's own server: the code in the table's QR link lets this
// visit send orders to the cashier, follow them, and pay the table's bill.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { CartLine, L } from '../types';
import { session } from './db';

export type OrderStatus = 'new' | 'preparing' | 'served' | 'cancelled';
export interface OrderLine {
  itemId: string;
  name: L;
  qty: number;
  /** Price of one, with its options, in fils. */
  unit: number;
  options: { name: L; price: number }[];
  note: string;
}
export interface TableOrder {
  id: number;
  table: number;
  status: OrderStatus;
  lines: OrderLine[];
  note: string;
  subtotal: number;
  service: number;
  vat: number;
  vatIncluded: boolean;
  /** In fils. */
  total: number;
  currency: string;
  createdAt: number;
  updatedAt: number;
  paidAt: number | null;
  /** 'online', 'cash' or 'card' (at the till). */
  paidBy: string | null;
}
export interface TableState {
  table: number;
  now: number;
  /** The kitchen takes orders from tables right now. */
  ordering: boolean;
  orders: TableOrder[];
  /** Still to pay, in fils. */
  due: number;
  currency: string;
  pay: { online: boolean; least?: number; test?: boolean };
}

export type SendResult = { ok: true; id: number } | { ok: false; error: string; detail?: string };

interface TableCtx {
  /** The code from the table's QR link; '' without one. */
  code: string;
  /** What the server says about this table. Null: not asked yet, no server, or not a table's link. */
  state: TableState | null;
  /** Send the order to the cashier. */
  send: (lines: CartLine[], note: string) => Promise<SendResult>;
  /** Open the payment page for what the table owes. Gives an error code when it cannot. */
  pay: () => Promise<string | null>;
  /** Ask the server again; with `settle`, also ask the payment company about a payment just made. */
  refresh: (settle?: boolean) => Promise<TableState | null>;
}

const Ctx = createContext<TableCtx>({ code: '', state: null, send: async () => ({ ok: false, error: 'no_table' }), pay: async () => 'no_table', refresh: async () => null });

/**
 * On the way back from the payment page the address says so, in its fragment (#paid-k4m2xq) and,
 * in case that got lost on the way, in its query too (?paid=k4m2xq). 'paid': the guest paid;
 * 'open': they came back without paying. Also #bill and #paid on their own.
 */
export function billFromUrl(): { what: 'paid' | 'open'; code: string } | null {
  const h = /^#?(paid|bill)(?:-([a-z0-9]{4,16}))?$/.exec(location.hash);
  if (h) return { what: h[1] === 'paid' ? 'paid' : 'open', code: h[2] ?? '' };
  try {
    const q = new URLSearchParams(location.search);
    for (const k of ['paid', 'bill'] as const) {
      const v = q.get(k);
      if (v !== null) return { what: k === 'paid' ? 'paid' : 'open', code: /^[a-z0-9]{4,16}$/.test(v) ? v : '' };
    }
  } catch {
    /* an address that cannot be read: no bill asked for */
  }
  return null;
}
/** The address without what billFromUrl reads, for after it has been read. */
export function addressWithoutBill(): string {
  const q = new URLSearchParams(location.search);
  q.delete('paid');
  q.delete('bill');
  const rest = q.toString();
  return `${location.pathname}${rest ? `?${rest}` : ''}`;
}

const KEPT = 'offcafe.table';
/** The code in the link (#table-7-k4m2xq, or #paid-k4m2xq on the way back from paying), else the one this phone used in the last few hours. */
function codeFromLink(): string {
  const back = billFromUrl();
  const m = /^#?(?:table|t)-[A-Za-z0-9]{1,12}-([a-z0-9]{4,16})$/.exec(location.hash) ?? (back?.code ? ['', back.code] : null);
  if (m) {
    try {
      localStorage.setItem(KEPT, JSON.stringify({ code: m[1], at: Date.now() }));
    } catch {
      /* storage blocked: the code lasts for this visit */
    }
    session.set('tableCode', m[1]);
    return m[1];
  }
  const kept = session.get('tableCode', '');
  if (kept) return kept;
  try {
    const v = JSON.parse(localStorage.getItem(KEPT) || 'null') as { code?: string; at?: number } | null;
    if (v?.code && v.at && Date.now() - v.at < 12 * 3600 * 1000) return v.code;
  } catch {
    /* nothing kept */
  }
  return '';
}

function forget() {
  session.set('tableCode', '');
  try {
    localStorage.removeItem(KEPT);
  } catch {
    /* nothing kept */
  }
}

async function post(path: string, body: unknown): Promise<{ status: number; data: Record<string, unknown> }> {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, data: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

export function TableProvider({ children }: { children: ReactNode }) {
  const code = useMemo(codeFromLink, []);
  const [state, setState] = useState<TableState | null>(null);
  /** The server does not know this code (any more): stop asking. */
  const [gone, setGone] = useState(false);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const refresh = useCallback(
    async (settle = false) => {
      if (!code || !/^https?:$/.test(location.protocol)) return null;
      try {
        const res = settle
          ? await fetch('./api/pay/check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) })
          : await fetch(`./api/table?code=${encodeURIComponent(code)}`, { cache: 'no-store' });
        if (res.status === 404) {
          // The table has a new code since this one was printed, or the link was mistyped.
          forget();
          if (alive.current) setGone(true);
          return null;
        }
        if (!res.ok) return null;
        const next = (await res.json()) as TableState;
        if (typeof next?.table !== 'number' || !Array.isArray(next.orders)) return null;
        if (alive.current) setState(next);
        return next;
      } catch {
        return null;
      }
    },
    [code],
  );
  // Follow the table while something is on its way or still to pay; look in now and then otherwise.
  const busy = !!state && (state.due > 0 || state.orders.some((o) => o.status === 'new' || o.status === 'preparing'));
  useEffect(() => {
    if (!code || gone) return;
    refresh();
    const every = window.setInterval(() => document.visibilityState === 'visible' && refresh(), busy ? 8000 : 45000);
    const back = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', back);
    return () => {
      window.clearInterval(every);
      document.removeEventListener('visibilitychange', back);
    };
  }, [code, refresh, busy, gone]);

  const send = useCallback(
    async (lines: CartLine[], note: string): Promise<SendResult> => {
      try {
        const { status, data } = await post('./api/orders', { code, note, lines: lines.map((l) => ({ itemId: l.itemId, qty: l.qty, choices: l.choices, note: l.note })) });
        if (status === 201 && typeof data.id === 'number') {
          if (data.state && alive.current) setState(data.state as TableState);
          return { ok: true, id: data.id };
        }
        return { ok: false, error: String(data.error || (status === 429 ? 'slow_down' : 'failed')), detail: typeof data.detail === 'string' ? data.detail : undefined };
      } catch {
        return { ok: false, error: 'offline' };
      }
    },
    [code],
  );

  const pay = useCallback(async () => {
    try {
      const { status, data } = await post('./api/pay', { code });
      if (status === 200 && typeof data.url === 'string' && /^https:\/\//.test(data.url)) {
        location.href = data.url;
        return null;
      }
      return String(data.error || 'pay_failed');
    } catch {
      return 'offline';
    }
  }, [code]);

  const value = useMemo(() => ({ code, state, send, pay, refresh }), [code, state, send, pay, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useTable = () => useContext(Ctx);
