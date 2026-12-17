// The site's own server (server/server.mjs): lets the owner publish from the admin panel and
// the cashier screen follow the tables' orders.
// The owner key is typed once on a device and kept there; it is never part of the menu.
import type { MenuData } from '../types';
import type { OrderStatus, TableOrder } from './table';

const KEY = 'offcafe.ownerKey';
const STAFF_KEY = 'offcafe.cashierCode';

/** A key as the server reads it: Arabic or Persian digits become 0-9, only letters, digits and dashes stay. */
export const cleanKey = (v: string) =>
  v
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');

/** While typing: a key of digits is set in fours (1234-5678-…); one with letters is left as typed. */
export function formatKey(v: string): string {
  const c = cleanKey(v);
  const digits = c.replace(/-/g, '');
  return /^\d*$/.test(digits) ? (digits.match(/.{1,4}/g) ?? []).join('-') : c;
}

const kept = (name: string) => ({
  get(): string {
    try {
      return localStorage.getItem(name) ?? '';
    } catch {
      return '';
    }
  },
  set(v: string) {
    try {
      localStorage.setItem(name, cleanKey(v));
    } catch {
      /* storage blocked: the key is asked for again next time */
    }
  },
  clear() {
    try {
      localStorage.removeItem(name);
    } catch {
      /* nothing kept */
    }
  },
});
export const ownerKey = kept(KEY);
/** The cashier screen's code, on the device at the till. */
export const cashierCode = kept(STAFF_KEY);
/**
 * What this device signs its changes to the menu with: the owner's key where there is one, else
 * the cashier's (which may change dishes and prices, not settings).
 */
export const editKey = () => ownerKey.get() || cashierCode.get();
/** Forget whichever of the two the server just refused. */
export const forgetEditKey = () => (ownerKey.get() ? ownerKey.clear() : cashierCode.clear());

/** What went wrong, for the panel to put into words. */
export type ServerError = 'key_needed' | 'key_wrong' | 'rate_limited' | 'too_large' | 'bad_menu' | 'not_allowed' | 'stale' | 'server';
const fail = (code: ServerError): never => {
  throw { code };
};
const codeOf = (status: number): ServerError =>
  status === 401 || status === 403
    ? 'key_wrong'
    : status === 429
      ? 'rate_limited'
      : status === 413
        ? 'too_large'
        : status === 422
          ? 'bad_menu'
          : status === 409
            ? 'not_allowed'
            : 'server';
const auth = (key: string) => ({ Authorization: `Bearer ${key}` });

/** True when this site is served by the menu server, so publishing is possible. */
export async function serverInfo(): Promise<boolean> {
  try {
    if (!/^https?:$/.test(location.protocol)) return false;
    const res = await fetch('./api/info', { cache: 'no-store' });
    if (!res.ok) return false;
    const info = (await res.json()) as { app?: string; publish?: boolean };
    return info.app === 'menu' && info.publish === true;
  } catch {
    return false;
  }
}

export type Role = 'owner' | 'staff';
/**
 * Whose key this is: the owner's, or the cashier screen's. With it comes a token for this
 * device to keep and use from then on (the server never holds a device with a token up, even
 * while someone else on the same network is being made to wait for trying wrong keys).
 */
export async function signIn(key: string): Promise<{ role: Role; token: string } | ServerError> {
  try {
    const res = await fetch('./api/login', { method: 'POST', headers: auth(cleanKey(key)) });
    if (!res.ok) return codeOf(res.status);
    const { role, token } = (await res.json().catch(() => ({}))) as { role?: string; token?: string };
    return { role: role === 'staff' ? 'staff' : 'owner', token: typeof token === 'string' && token ? token : cleanKey(key) };
  } catch {
    return 'server';
  }
}

/** What a device keeps after signing in, rather than the key that was typed. */
export const isToken = (v: string) => /^TK[0-9A-F]{40}$/.test(v);

/**
 * Ask the server whether a key is the owner's (the cashier's code is not: it cannot change the
 * menu). If it is, this device keeps the token that came back.
 */
export async function checkKey(key: string): Promise<'ok' | ServerError> {
  const r = await signIn(key);
  if (typeof r === 'string') return r;
  if (r.role !== 'owner') return 'key_wrong';
  ownerKey.set(r.token);
  return 'ok';
}

/** Store a picture on the server; the address to use for it comes back. */
export async function uploadPhoto(key: string, blob: Blob): Promise<string> {
  let res: Response;
  try {
    res = await fetch('./api/photo', { method: 'POST', headers: { ...auth(key), 'Content-Type': blob.type || 'application/octet-stream' }, body: blob });
  } catch {
    return fail('server');
  }
  if (!res.ok) return fail(codeOf(res.status));
  const { url } = (await res.json()) as { url?: string };
  return typeof url === 'string' && url ? url : fail('server');
}

/**
 * Whether the server's working copy is still the one with this tag (from draftTag). Asked every
 * few seconds by an open panel, so the answer "yes" is made small.
 */
let lastDraftTag = '';
export async function draftUnchanged(key: string): Promise<boolean> {
  if (!lastDraftTag) return false;
  try {
    const res = await fetch('./api/draft', { headers: { ...auth(key), 'If-None-Match': lastDraftTag }, cache: 'no-store' });
    if (res.status === 304) return true;
    if (res.status === 401 || res.status === 403) return fail('key_wrong');
    return false;
  } catch (e) {
    return (e as { code?: ServerError })?.code ? Promise.reject(e) : true; // offline: nothing to take now
  }
}

/** The working copy as the server holds it, or null when it has none yet. */
export async function getDraft(key: string): Promise<unknown | null> {
  let res: Response;
  try {
    res = await fetch('./api/draft', { headers: auth(key), cache: 'no-store' });
  } catch {
    return fail('server');
  }
  if (res.status === 204) return null;
  if (!res.ok) return fail(codeOf(res.status));
  lastDraftTag = res.headers.get('ETag') ?? '';
  return res.json();
}

/**
 * Save or publish a menu. `base` is the date of the server copy this one was made from: if the
 * server holds a newer one by now (another device saved), it refuses with 'stale' rather than
 * let this save undo that work.
 */
async function putMenuAt(path: string, key: string, menu: MenuData, base: number): Promise<void> {
  let res: Response;
  try {
    res = await fetch(path, { method: 'PUT', headers: { ...auth(key), 'Content-Type': 'application/json', 'X-Base-Updated': String(base) }, body: JSON.stringify(menu) });
  } catch {
    return fail('server');
  }
  if (!res.ok) fail(res.status === 409 ? 'stale' : codeOf(res.status));
}

/** Save the working copy on the server. Guests do not see it until it is published. */
export const putDraft = (key: string, menu: MenuData, base: number) => putMenuAt('./api/draft', key, menu, base);

/** Make this menu the one guests see. */
export const putMenu = (key: string, menu: MenuData, base: number) => putMenuAt('./api/menu', key, menu, base);

// ---------------------------------------------------------------- the cashier screen

/** Every order the cashier should see now: waiting, being prepared, on the tables, and just paid. */
export interface Board {
  version: number;
  /** Who is looking: the owner may strike bills and accepted orders off, the cashier may not. */
  role?: Role;
  /** The server's clock, to tell how long an order has waited whatever this device's clock says. */
  now: number;
  /** Guests can send orders from their tables right now. */
  ordering: boolean;
  /** The owner has published a menu; without one, orders cannot be priced. */
  published: boolean;
  pay: { online: boolean; test?: boolean };
  orders: TableOrder[];
  /**
   * Online payments the owner has to look at, from the last day. 'refund': that much (fils) was
   * paid beyond the bill, for an order cancelled or already paid, and is to be given back.
   * 'mismatch': a payment arrived for another amount than the bill (of `amount` fils), which stays open.
   */
  alerts?: { id: number; table: number; kind: 'refund' | 'mismatch'; amount: number; at: number }[];
}

/** The board, or null when nothing changed since the copy with this tag. */
export async function getBoard(key: string, tag: string): Promise<{ board: Board; tag: string } | null> {
  let res: Response;
  try {
    res = await fetch('./api/staff/orders', { headers: { ...auth(key), ...(tag ? { 'If-None-Match': tag } : {}) }, cache: 'no-store' });
  } catch {
    return fail('server');
  }
  if (res.status === 304) return null;
  if (!res.ok) return fail(codeOf(res.status));
  const board = (await res.json()) as Board;
  if (!Array.isArray(board?.orders)) return fail('server');
  return { board, tag: res.headers.get('ETag') ?? '' };
}

async function staffPost(key: string, path: string, body: unknown): Promise<void> {
  let res: Response;
  try {
    res = await fetch(path, { method: 'POST', headers: { ...auth(key), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    return fail('server');
  }
  if (!res.ok) fail(codeOf(res.status));
}

/** Move an order on: accepted (preparing), served, cancelled, or back to preparing. */
export const setOrderStatus = (key: string, id: number, status: OrderStatus) => staffPost(key, `./api/staff/orders/${id}`, { status });

/** Close a table's bill: paid at the till in cash or by card, or struck off. */
export const closeTable = (key: string, table: number, how: 'cash' | 'card' | 'void') =>
  staffPost(key, `./api/staff/tables/${table}/${how === 'void' ? 'void' : 'paid'}`, { by: how });

// ---------------------------------------------------------------- the tables' codes (the owner)

export interface TableCode {
  n: number;
  code: string;
}
const tablesFrom = async (res: Response): Promise<TableCode[]> => {
  if (!res.ok) return fail(codeOf(res.status));
  const { tables } = (await res.json()) as { tables?: TableCode[] };
  return Array.isArray(tables) ? tables : fail('server');
};

/**
 * Make sure tables 1..upTo have a code each, and give every table's code. `base` is the menu's
 * address the QR codes are made with: the server sends a guest who has paid back there.
 */
export async function tableCodes(key: string, upTo: number, base: string): Promise<TableCode[]> {
  try {
    return await tablesFrom(await fetch('./api/tables', { method: 'POST', headers: { ...auth(key), 'Content-Type': 'application/json' }, body: JSON.stringify({ upTo, base }) }));
  } catch (e) {
    return (e as { code?: ServerError })?.code ? Promise.reject(e) : fail('server');
  }
}

/** A new code for one table: its printed QR stops working, a new one must be printed. */
export async function renewTableCode(key: string, n: number): Promise<TableCode[]> {
  try {
    return await tablesFrom(await fetch(`./api/tables/${n}/code`, { method: 'POST', headers: { ...auth(key), 'Content-Type': 'application/json' }, body: '{}' }));
  } catch (e) {
    return (e as { code?: ServerError })?.code ? Promise.reject(e) : fail('server');
  }
}

/** Whether the server has a menu that guests see (and that orders are priced from). */
export async function hasPublished(): Promise<boolean | null> {
  try {
    const res = await fetch('./menu.json', { method: 'HEAD', cache: 'no-store' });
    return res.ok ? true : res.status === 404 ? false : null;
  } catch {
    return null;
  }
}
