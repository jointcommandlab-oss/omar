// The site's own server (server/server.mjs): lets the owner publish from the admin panel.
// The owner key is typed once on a device and kept there; it is never part of the menu.
import type { MenuData } from '../types';

const KEY = 'offcafe.ownerKey';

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

export const ownerKey = {
  get(): string {
    try {
      return localStorage.getItem(KEY) ?? '';
    } catch {
      return '';
    }
  },
  set(v: string) {
    try {
      localStorage.setItem(KEY, cleanKey(v));
    } catch {
      /* storage blocked: the key is asked for again next time */
    }
  },
  clear() {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* nothing kept */
    }
  },
};

/** What went wrong, for the panel to put into words. */
export type ServerError = 'key_needed' | 'key_wrong' | 'rate_limited' | 'too_large' | 'bad_menu' | 'server';
const fail = (code: ServerError): never => {
  throw { code };
};
const codeOf = (status: number): ServerError => (status === 401 ? 'key_wrong' : status === 429 ? 'rate_limited' : status === 413 ? 'too_large' : status === 422 ? 'bad_menu' : 'server');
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

/** Ask the server whether a key is the owner's. */
export async function checkKey(key: string): Promise<'ok' | ServerError> {
  try {
    const res = await fetch('./api/login', { method: 'POST', headers: auth(cleanKey(key)) });
    return res.ok ? 'ok' : codeOf(res.status);
  } catch {
    return 'server';
  }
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

/** The owner's working copy as the server holds it, or null when it has none yet. */
export async function getDraft(key: string): Promise<unknown | null> {
  let res: Response;
  try {
    res = await fetch('./api/draft', { headers: auth(key), cache: 'no-store' });
  } catch {
    return fail('server');
  }
  if (res.status === 204) return null;
  if (!res.ok) return fail(codeOf(res.status));
  return res.json();
}

/** Save the owner's working copy on the server. Guests do not see it until it is published. */
export async function putDraft(key: string, menu: MenuData): Promise<void> {
  let res: Response;
  try {
    res = await fetch('./api/draft', { method: 'PUT', headers: { ...auth(key), 'Content-Type': 'application/json' }, body: JSON.stringify(menu) });
  } catch {
    return fail('server');
  }
  if (!res.ok) fail(codeOf(res.status));
}

/** Make this menu the one guests see. */
export async function putMenu(key: string, menu: MenuData): Promise<void> {
  let res: Response;
  try {
    res = await fetch('./api/menu', { method: 'PUT', headers: { ...auth(key), 'Content-Type': 'application/json' }, body: JSON.stringify(menu) });
  } catch {
    return fail('server');
  }
  if (!res.ok) fail(codeOf(res.status));
}
