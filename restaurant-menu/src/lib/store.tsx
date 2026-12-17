import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { MenuData } from '../types';
import { MENU_STAMP, sampleData } from '../data/sample';
import { idbGet, idbSet, session } from './db';
import { errCode, inClaude, use, type ArtifactCap, type Assets, type Db, type DocSnap, type UserCap } from './claude';
import { buildPageHtml, hasInlinePhotos, publicCopy, readBaked } from './page';
import { dataUrlToBlob } from './image';
import { cashierCode, draftUnchanged, editKey, forgetEditKey, getDraft, hasPublished, ownerKey, putDraft, putMenu, serverInfo, signIn, uploadPhoto, type Role as ServerRole } from './server';

export type SaveState = 'saved' | 'saving' | 'error' | 'memory' | 'connecting' | 'offline' | 'readonly' | 'tooBig';
export type Source = 'local' | 'published' | 'sample' | 'cloud' | 'baked';
/** local: this device keeps the menu (normal web host). cloud: a Claude artifact, the menu lives in its database. */
export type Mode = 'local' | 'cloud';
/** owner: may edit. guest: may only look. unknown: still asking. */
export type Role = 'owner' | 'guest' | 'unknown';

interface Store {
  data: MenuData;
  ready: boolean;
  mode: Mode;
  role: Role;
  /** Local: the site runs on the menu server, so the owner can publish to guests from here. */
  server: boolean;
  /** Ask whether it does. The admin panel calls this; a guest's visit never does. */
  seekServer: () => void;
  /** On that server: the owner key is on this device and the server accepts it, so every edit is saved there. */
  serverSync: boolean;
  /** Call after the owner key was entered: brings the working copy from the server, or sends this device's. */
  syncServer: () => Promise<void>;
  /** On that server: whose key this device saves with. The cashier's changes dishes and prices, not settings. */
  serverRole: ServerRole | null;
  /** Take the server's working copy if it is newer and nothing here is waiting to be saved. An editor calls this when it opens, and now and then. */
  refreshServer: () => Promise<void>;
  /** When this device last had to drop a change because another device had saved meanwhile (0: never). */
  conflictAt: number;
  /** Cloud: the database answered, edits are safe to make. Local: always true. */
  synced: boolean;
  source: Source;
  saveState: SaveState;
  savedAt: number | null;
  /** The copy guests get without signing in: menu.json beside the app, or the menu baked into this page. */
  published: MenuData | null;
  /** Edits newer than what guests see. */
  unpublished: boolean;
  /** Cloud only: bake the current menu into a new version of the page. Resolves just before the page reloads. */
  publish: (() => Promise<void>) | null;
  /** Store a photo (data URL) where it belongs: cloud assets, or inline on this device. */
  savePhoto: (dataUrl: string) => Promise<string>;
  /** Change the menu. The recipe edits a copy; strings (photos) are shared, not copied. */
  update: (recipe: (draft: MenuData) => void, coalesceKey?: string) => void;
  replace: (next: MenuData) => void;
  undo: () => void;
  canUndo: boolean;
}

const Ctx = createContext<Store | null>(null);

/** Deep copy of objects and arrays only. Strings are immutable, so big photos are shared. */
export function copy<T>(v: T): T {
  if (Array.isArray(v)) return v.map(copy) as T;
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) out[k] = copy(x);
    return out as T;
  }
  return v;
}

/** Fill gaps so an older backup or a hand-edited file still opens. */
export function normalize(raw: unknown): MenuData | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Partial<MenuData>;
  if (!Array.isArray(d.items) || !Array.isArray(d.categories) || !Array.isArray(d.menus)) return null;
  const base = sampleData();
  const L = (v: unknown) => {
    const o = (v ?? {}) as { ar?: unknown; en?: unknown };
    return { ar: String(o.ar ?? ''), en: String(o.en ?? '') };
  };
  const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
  return {
    schema: 1,
    updatedAt: Number(d.updatedAt) || 0,
    settings: { ...base.settings, ...(d.settings ?? {}) },
    menus: d.menus.map((m) => ({ ...m, id: String(m.id), name: L(m.name), description: L(m.description), categoryIds: Array.isArray(m.categoryIds) ? m.categoryIds.map(String) : [] })),
    categories: d.categories.map((c) => ({ ...c, id: String(c.id), name: L(c.name), description: L(c.description), image: str(c.image) })),
    items: d.items.map((i) => ({
      ...i,
      id: String(i.id),
      categoryId: String(i.categoryId),
      name: L(i.name),
      description: L(i.description),
      price: Number(i.price) || 0,
      image: str(i.image),
      thumb: str(i.thumb),
      allergens: Array.isArray(i.allergens) ? i.allergens : [],
      badges: Array.isArray(i.badges) ? i.badges : [],
      modifierGroupIds: Array.isArray(i.modifierGroupIds) ? i.modifierGroupIds : [],
    })),
    modifierGroups: (Array.isArray(d.modifierGroups) ? d.modifierGroups : []).map((g) => ({
      ...g,
      name: L(g.name),
      min: Number(g.min) || 0,
      max: Number(g.max) || 0,
      options: (g.options ?? []).map((o) => ({ ...o, name: L(o.name), price: Number(o.price) || 0 })),
    })),
  };
}

const newest = (...xs: (MenuData | null)[]) => xs.reduce<MenuData | null>((a, b) => (b && (!a || b.updatedAt > a.updatedAt) ? b : a), null);

/** Cloud documents: the menu without its dishes, and the dishes (each well under the 256 KB document cap). */
export function splitDocs(d: MenuData) {
  const { items, ...core } = publicCopy(d);
  return { core: core as unknown as Record<string, unknown>, items: { updatedAt: d.updatedAt, items } as Record<string, unknown> };
}
export function joinDocs(core: Record<string, unknown> | undefined, items: Record<string, unknown> | undefined): MenuData | null {
  if (!core) return null;
  const n = normalize({ ...core, items: Array.isArray(items?.items) ? items!.items : [] });
  if (n) n.updatedAt = Math.max(Number(core.updatedAt) || 0, Number(items?.updatedAt) || 0);
  return n;
}

const MAX_DOC = 240_000;
const KEY = 'menu';

export function DataProvider({ children }: { children: ReactNode }) {
  const cloud = inClaude();
  const baked = useMemo(() => normalize(readBaked()), []);
  const [data, setData] = useState<MenuData>(() => (baked && baked.updatedAt >= MENU_STAMP ? baked : sampleData()));
  const [ready, setReady] = useState(cloud);
  const [role, setRole] = useState<Role>(cloud ? 'unknown' : 'owner');
  const [synced, setSynced] = useState(!cloud);
  const [source, setSource] = useState<Source>(baked && baked.updatedAt >= MENU_STAMP ? 'baked' : 'sample');
  const [saveState, setSaveState] = useState<SaveState>(cloud ? 'connecting' : 'saved');
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [published, setPublished] = useState<MenuData | null>(baked);
  const history = useRef<MenuData[]>([]);
  const lastKey = useRef<{ key: string; at: number } | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const dirty = useRef(false);
  const latest = useRef(data);
  latest.current = data;

  const caps = useRef<{ db: Db | null; assets: Assets | null; artifact: ArtifactCap | null }>({ db: null, assets: null, artifact: null });
  const [canPublish, setCanPublish] = useState(false);
  const [server, setServer] = useState(false);
  const written = useRef<{ core: string; items: string }>({ core: '', items: '' });
  const queue = useRef<Promise<void>>(Promise.resolve());
  const uploaded = useRef(new Map<string, string>());

  // ---------- Local mode: IndexedDB on this device + menu.json beside the app ----------
  useEffect(() => {
    if (cloud) return;
    let alive = true;
    (async () => {
      let local: MenuData | null = null;
      let pub: MenuData | null = null;
      try {
        local = normalize(await idbGet(KEY));
      } catch {
        setSaveState('memory');
      }
      try {
        const res = await fetch('./menu.json', { cache: 'no-store' });
        if (res.ok) pub = normalize(JSON.parse(await res.text()));
      } catch {
        /* no published menu: fine */
      }
      if (!alive) return;
      const guestCopy = newest(pub, baked);
      setPublished(guestCopy);
      // The menu built into this version of the app wins over a copy saved before it was made.
      const best = newest(local, guestCopy);
      if (best && best.updatedAt >= MENU_STAMP) {
        setData(best);
        setSource(best === local ? 'local' : best === pub ? 'published' : 'baked');
      }
      setReady(true);
    })();
    return () => {
      alive = false;
    };
  }, [cloud, baked]);

  // A screen left open (the café's iPad, a guest's phone) picks up a newly published menu by itself.
  useEffect(() => {
    if (cloud) return;
    let alive = true;
    const look = async () => {
      if (document.visibilityState !== 'visible' || dirty.current) return;
      try {
        const res = await fetch('./menu.json', { cache: 'no-store' });
        if (!res.ok) return;
        const pub = normalize(JSON.parse(await res.text()));
        if (!alive || !pub || pub.updatedAt < MENU_STAMP || pub.updatedAt <= latest.current.updatedAt) return;
        latest.current = pub;
        setData(pub);
        setPublished(pub);
        setSource('published');
      } catch {
        /* offline: keep what is shown */
      }
    };
    const every = window.setInterval(look, 120_000);
    document.addEventListener('visibilitychange', look);
    return () => {
      alive = false;
      window.clearInterval(every);
      document.removeEventListener('visibilitychange', look);
    };
  }, [cloud]);

  // ---------- Cloud mode: the artifact's database, live ----------
  useEffect(() => {
    if (!cloud) return;
    let alive = true;
    const unsubs: (() => void)[] = [];
    (async () => {
      const [db, user, assets, artifact] = await Promise.all([use<Db>('db'), use<UserCap>('user'), use<Assets>('assets'), use<ArtifactCap>('artifact')]);
      if (!alive) return;
      let owner = false;
      try {
        owner = !!(await user?.isOwner());
      } catch {
        owner = false;
      }
      if (!alive) return;
      caps.current = { db, assets, artifact };
      setRole(owner ? 'owner' : 'guest');
      setCanPublish(owner && !!artifact);
      if (!db) {
        // Signed-out guests: the menu baked into the page is all there is.
        setSaveState(owner ? 'offline' : 'readonly');
        return;
      }
      const snaps: { core?: DocSnap; items?: DocSnap } = {};
      let answered = { core: false, items: false };
      const slow = window.setTimeout(() => alive && setSaveState((s) => (s === 'connecting' ? 'offline' : s)), 10_000);
      const apply = () => {
        if (!snaps.core || !snaps.items) return;
        if (answered.core && answered.items) {
          window.clearTimeout(slow);
          setSynced(true);
          setSaveState((s) => (s === 'connecting' || s === 'offline' ? (owner ? 'saved' : 'readonly') : s));
        }
        if (dirty.current || snaps.core.metadata.hasPendingWrites || snaps.items.metadata.hasPendingWrites) return;
        const remote = joinDocs(snaps.core.exists ? snaps.core.data() : undefined, snaps.items.exists ? snaps.items.data() : undefined);
        if (!remote) return;
        const cur = latest.current;
        if (remote.updatedAt < cur.updatedAt) return;
        const r = splitDocs(remote);
        const c = splitDocs(cur);
        const rc = JSON.stringify(r.core);
        const ri = JSON.stringify(r.items);
        written.current = { core: rc, items: ri };
        if (rc === JSON.stringify(c.core) && ri === JSON.stringify(c.items)) return;
        latest.current = remote;
        setData(remote);
        setSource('cloud');
      };
      const watch = (key: 'core' | 'items') =>
        db.doc(`menu/${key}`).onSnapshot(
          (s) => {
            snaps[key] = s;
            if (!s.metadata.fromCache) answered = { ...answered, [key]: true };
            apply();
          },
          (e) => {
            window.clearTimeout(slow);
            setSaveState(e.code === 'revoked' ? 'readonly' : 'offline');
          },
        );
      try {
        unsubs.push(watch('core'), watch('items'));
      } catch {
        setSaveState('offline');
      }
    })();
    return () => {
      alive = false;
      unsubs.forEach((u) => u());
    };
  }, [cloud]);

  /** Cloud: move any photo still embedded in the menu into assets, so documents and the page stay small. */
  const migratePhotos = useCallback(async (d: MenuData): Promise<MenuData> => {
    const assets = caps.current.assets;
    if (!assets || !hasInlinePhotos(d)) return d;
    const out = copy(d);
    const up = async (v?: string) => {
      if (!v || !v.startsWith('data:')) return v;
      const hit = uploaded.current.get(v);
      if (hit) return hit;
      const { url } = await assets.upload(dataUrlToBlob(v));
      uploaded.current.set(v, url);
      return url;
    };
    out.settings.logo = await up(out.settings.logo);
    out.settings.cover = await up(out.settings.cover);
    for (const c of out.categories) c.image = await up(c.image);
    for (const i of out.items) {
      i.image = await up(i.image);
      i.thumb = await up(i.thumb);
    }
    return out;
  }, []);

  /** Write what changed; resolves the menu stamp now stored, or -1 when nothing could be stored. */
  const writeCloud = useCallback(async (): Promise<number> => {
    const db = caps.current.db;
    if (!db) return -1;
    let d = latest.current;
    if (hasInlinePhotos(d)) {
      d = await migratePhotos(d);
      if (latest.current.updatedAt === d.updatedAt) {
        latest.current = d;
        setData(d);
      }
    }
    const { core, items } = splitDocs(d);
    const c = JSON.stringify(core);
    const i = JSON.stringify(items);
    if (c.length > MAX_DOC || i.length > MAX_DOC) {
      setSaveState('tooBig');
      return -1;
    }
    if (c !== written.current.core) {
      await db.doc('menu/core').set(core);
      written.current.core = c;
    }
    if (i !== written.current.items) {
      await db.doc('menu/items').set(items);
      written.current.items = i;
    }
    return d.updatedAt;
  }, [migratePhotos]);

  const flushCloud = useCallback(() => {
    queue.current = queue.current
      .then(writeCloud)
      .then((stamp) => {
        if (stamp < 0) return;
        if (latest.current.updatedAt <= stamp) dirty.current = false;
        setSaveState('saved');
        setSavedAt(Date.now());
      })
      .catch((e) => {
        const code = errCode(e);
        setSaveState(code === 'invalid_argument' && role !== 'owner' ? 'readonly' : 'error');
      });
    return queue.current;
  }, [writeCloud, role]);

  // ---------- The owner's own server: the working copy lives in its database ----------
  const [serverSync, setServerSync] = useState(false);
  const [serverRole, setServerRole] = useState<ServerRole | null>(null);
  const [conflictAt, setConflictAt] = useState(0);
  const syncOn = useRef(false);
  const pushTimer = useRef<number | undefined>(undefined);
  const pushing = useRef<Promise<void>>(Promise.resolve());
  const pushedAt = useRef(0);

  /** Move pictures still held inside the menu to the server, so the menu itself stays small. */
  const uploadInline = useCallback(async (d: MenuData, key: string): Promise<MenuData> => {
    if (!hasInlinePhotos(d)) return d;
    const out = copy(d);
    const up = async (v?: string) => {
      if (!v || !v.startsWith('data:')) return v;
      const hit = uploaded.current.get(v);
      if (hit) return hit;
      const url = await uploadPhoto(key, dataUrlToBlob(v));
      uploaded.current.set(v, url);
      return url;
    };
    out.settings.logo = await up(out.settings.logo);
    out.settings.cover = await up(out.settings.cover);
    for (const c of out.categories) c.image = await up(c.image);
    for (const i of out.items) {
      i.image = await up(i.image);
      i.thumb = await up(i.thumb);
    }
    return out;
  }, []);

  /** Put the server's working copy in place of this device's, and look again at what guests see. */
  const takeServerCopy = useCallback(async (key: string): Promise<boolean> => {
    const remote = normalize(await getDraft(key));
    if (!remote) return false;
    pushedAt.current = remote.updatedAt;
    window.clearTimeout(timer.current);
    window.clearTimeout(pushTimer.current);
    latest.current = remote;
    history.current = [];
    setCanUndo(false);
    setData(remote);
    setSource('local');
    dirty.current = false;
    setSaveState('saved');
    idbSet(KEY, remote).catch(() => {});
    try {
      const res = await fetch('./menu.json', { cache: 'no-store' });
      if (res.ok) {
        const pub = normalize(JSON.parse(await res.text()));
        if (pub) setPublished(pub);
      }
    } catch {
      /* what guests see is looked at again later */
    }
    return true;
  }, []);

  /** Send this device's working copy to the server, one save at a time. */
  const pushDraft = useCallback(() => {
    pushing.current = pushing.current.then(async () => {
      const key = editKey();
      if (!syncOn.current || !key) {
        // The key was removed from this device: edits stay here until it is entered again.
        syncOn.current = false;
        setServerSync(false);
        dirty.current = false;
        setSaveState('saved');
        return;
      }
      if (latest.current.updatedAt <= pushedAt.current) {
        setSaveState('saved');
        return;
      }
      setSaveState('saving');
      try {
        let d = latest.current;
        const clean = await uploadInline(d, key);
        if (clean !== d && latest.current.updatedAt === d.updatedAt) {
          latest.current = clean;
          setData(clean);
          idbSet(KEY, clean).catch(() => {});
        }
        d = clean;
        await putDraft(key, publicCopy(d), pushedAt.current);
        pushedAt.current = d.updatedAt;
        if (latest.current.updatedAt <= pushedAt.current) {
          dirty.current = false;
          setSaveState('saved');
          setSavedAt(Date.now());
        }
      } catch (e) {
        const code = errCode(e);
        if (code === 'stale') {
          // Another device saved first. Its copy is taken, and the change made here on the old
          // copy is dropped rather than allowed to undo theirs; the panel says so.
          const took = await takeServerCopy(key).catch(() => false);
          if (took) setConflictAt(Date.now());
          else setSaveState('offline');
          return;
        }
        if (code === 'key_wrong') {
          forgetEditKey();
          syncOn.current = false;
          setServerSync(false);
          setServerRole(null);
        }
        setSaveState(code === 'too_large' || code === 'bad_menu' ? 'tooBig' : 'offline');
      }
    });
    return pushing.current;
  }, [uploadInline, takeServerCopy]);

  const publishNow = useRef<() => Promise<void>>(async () => undefined);
  /** After the key is known: take the server's working copy if it is newer, else send this device's. */
  const syncServer = useCallback(async () => {
    if (cloud) return;
    const off = () => {
      syncOn.current = false;
      setServerSync(false);
      setServerRole(null);
    };
    if (!editKey()) return off();
    // The server says whose key it is, and gives the token this device keeps in place of the key.
    const who = await signIn(editKey());
    if (typeof who === 'string') {
      if (who === 'key_wrong') forgetEditKey();
      return off();
    }
    if (ownerKey.get()) {
      if (who.role === 'owner') ownerKey.set(who.token);
    } else cashierCode.set(who.token);
    const key = editKey();
    try {
      const remote = normalize(await getDraft(key));
      syncOn.current = true;
      setServerSync(true);
      setServerRole(who.role);
      if (remote && remote.updatedAt >= MENU_STAMP && remote.updatedAt > latest.current.updatedAt) {
        pushedAt.current = remote.updatedAt;
        latest.current = remote;
        setData(remote);
        setSource('local');
        idbSet(KEY, remote).catch(() => {});
      } else {
        pushedAt.current = remote?.updatedAt ?? 0;
        await pushDraft();
      }
      // Tables' orders are priced from the published menu. A server that has none yet gets the
      // menu as it stands, unless the owner has edits of their own waiting to be published.
      if (latest.current.updatedAt <= MENU_STAMP && (await hasPublished()) === false) await publishNow.current().catch(() => undefined);
    } catch (e) {
      if (errCode(e) === 'key_wrong') forgetEditKey();
      off();
    }
  }, [cloud, pushDraft]);

  /** Another device may have saved since: take its copy, unless something here is still waiting to be saved. */
  const refreshServer = useCallback(async () => {
    if (cloud) return;
    // A device that was given its key after the page opened (the cashier screen) starts saving now.
    if (!syncOn.current) return editKey() ? syncServer() : undefined;
    if (dirty.current || latest.current.updatedAt > pushedAt.current) return;
    await pushing.current;
    if (dirty.current || latest.current.updatedAt > pushedAt.current) return;
    try {
      if (await draftUnchanged(editKey())) return;
      const remote = normalize(await getDraft(editKey()));
      if (remote && remote.updatedAt > pushedAt.current && !dirty.current && latest.current.updatedAt <= pushedAt.current) await takeServerCopy(editKey());
    } catch (e) {
      if (errCode(e) === 'key_wrong') {
        forgetEditKey();
        syncOn.current = false;
        setServerSync(false);
        setServerRole(null);
      }
    }
  }, [cloud, syncServer, takeServerCopy]);

  const sought = useRef(false);
  const seekServer = useCallback(() => {
    if (cloud || sought.current) return;
    sought.current = true;
    serverInfo().then((yes) => {
      if (!yes) return;
      setServer(true);
      syncServer();
    });
  }, [cloud, syncServer]);

  // A device that comes back online, or back to the front, sends what it still holds.
  useEffect(() => {
    if (cloud) return;
    const again = () => {
      if (!syncOn.current || document.visibilityState !== 'visible') return;
      if (latest.current.updatedAt > pushedAt.current) pushDraft();
      else refreshServer();
    };
    window.addEventListener('online', again);
    document.addEventListener('visibilitychange', again);
    return () => {
      window.removeEventListener('online', again);
      document.removeEventListener('visibilitychange', again);
    };
  }, [cloud, pushDraft, refreshServer]);

  const persist = useCallback(
    (next: MenuData) => {
      dirty.current = true;
      setSaveState((s) => (s === 'memory' ? s : 'saving'));
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(
        async () => {
          if (cloud) {
            flushCloud();
            return;
          }
          try {
            await idbSet(KEY, next);
            navigator.storage?.persist?.().catch(() => {});
            if (syncOn.current) {
              // Kept on this device; now to the server's database (it says "saved" when that is done).
              window.clearTimeout(pushTimer.current);
              pushTimer.current = window.setTimeout(pushDraft, 700);
              return;
            }
            dirty.current = false;
            setSaveState('saved');
            setSavedAt(Date.now());
          } catch {
            setSaveState('error');
          }
        },
        cloud ? 800 : 400,
      );
    },
    [cloud, flushCloud, pushDraft],
  );

  // Never lose the last edit when the tab is hidden or closed.
  useEffect(() => {
    const flush = () => {
      if (!dirty.current) return;
      window.clearTimeout(timer.current);
      if (cloud) flushCloud();
      else {
        idbSet(KEY, latest.current).catch(() => {});
        if (syncOn.current) pushDraft();
      }
    };
    document.addEventListener('visibilitychange', flush);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', flush);
      window.removeEventListener('pagehide', flush);
    };
  }, [cloud, flushCloud, pushDraft]);

  // Edits read the latest menu from a ref, so each one is applied exactly once.
  const commit = useCallback(
    (next: MenuData, coalesceKey?: string) => {
      const prev = latest.current;
      const now = Date.now();
      const same = coalesceKey && lastKey.current?.key === coalesceKey && now - lastKey.current.at < 1500;
      if (!same) {
        history.current = [...history.current.slice(-29), prev];
        setCanUndo(true);
      }
      lastKey.current = coalesceKey ? { key: coalesceKey, at: now } : null;
      latest.current = next;
      setData(next);
      setSource(cloud ? 'cloud' : 'local');
      persist(next);
    },
    [persist, cloud],
  );

  const update = useCallback<Store['update']>(
    (recipe, coalesceKey) => {
      const draft = copy(latest.current);
      recipe(draft);
      draft.updatedAt = Math.max(Date.now(), latest.current.updatedAt + 1);
      commit(draft, coalesceKey);
    },
    [commit],
  );

  const replace = useCallback(
    (next: MenuData) => commit({ ...next, updatedAt: Math.max(next.updatedAt, latest.current.updatedAt + 1) }),
    [commit],
  );

  const undo = useCallback(() => {
    const prev = history.current.pop();
    setCanUndo(history.current.length > 0);
    lastKey.current = null;
    if (prev) {
      const back = { ...prev, updatedAt: Math.max(Date.now(), latest.current.updatedAt + 1) };
      latest.current = back;
      setData(back);
      persist(back);
    }
  }, [persist]);

  const savePhoto = useCallback(
    async (dataUrl: string) => {
      if (!cloud) {
        // On the owner's server a new picture goes straight up, so the menu holds only its address.
        const key = editKey();
        if (!syncOn.current || !key) return dataUrl;
        try {
          const url = await uploadPhoto(key, dataUrlToBlob(dataUrl));
          uploaded.current.set(dataUrl, url);
          return url;
        } catch {
          return dataUrl; // kept inside the menu for now; it goes up with the next save
        }
      }
      const assets = caps.current.assets;
      if (!assets) return dataUrl;
      const { url } = await assets.upload(dataUrlToBlob(dataUrl));
      uploaded.current.set(dataUrl, url);
      return url;
    },
    [cloud],
  );

  // On the owner's own server: pictures go up first, then the menu guests download.
  const publishServer = useCallback(async () => {
    const key = editKey();
    if (!key) throw { code: 'key_needed' };
    window.clearTimeout(timer.current);
    window.clearTimeout(pushTimer.current);
    await pushing.current;
    let d = latest.current;
    const clean = await uploadInline(d, key);
    // Keep the uploaded addresses on this device too, unless the owner has edited meanwhile.
    if (clean !== d && latest.current.updatedAt === d.updatedAt) {
      latest.current = clean;
      setData(clean);
    }
    d = clean;
    try {
      await putMenu(key, publicCopy(d), pushedAt.current);
    } catch (e) {
      if (errCode(e) === 'stale') {
        // Another device saved first: its copy is taken, and nothing is published until it has been looked at.
        if (await takeServerCopy(key).catch(() => false)) setConflictAt(Date.now());
      }
      throw e;
    }
    setPublished(d);
    pushedAt.current = Math.max(pushedAt.current, d.updatedAt);
    if (latest.current.updatedAt === d.updatedAt) {
      await idbSet(KEY, d).catch(() => {});
      dirty.current = false;
      setSaveState('saved');
      setSavedAt(Date.now());
    }
  }, [uploadInline, takeServerCopy]);
  publishNow.current = publishServer;

  const publish = useCallback(async () => {
    const artifact = caps.current.artifact;
    if (!artifact) throw { code: 'not_granted' };
    window.clearTimeout(timer.current);
    if (dirty.current) await flushCloud();
    let d = latest.current;
    if (hasInlinePhotos(d)) d = await migratePhotos(d);
    const html = buildPageHtml(d);
    session.set('justPublished', Date.now());
    try {
      await artifact.publish(html);
    } catch (e) {
      session.set('justPublished', 0);
      throw e;
    }
  }, [flushCloud, migratePhotos]);

  // With nothing published yet, guests see the built-in menu.
  const publishedAt = Math.max(published?.updatedAt ?? 0, MENU_STAMP);
  const unpublished = data.updatedAt > publishedAt;

  const value = useMemo<Store>(
    () => ({
      data,
      ready,
      mode: cloud ? 'cloud' : 'local',
      role,
      synced,
      source,
      saveState,
      savedAt,
      published,
      unpublished,
      server,
      seekServer,
      serverSync,
      syncServer,
      serverRole,
      refreshServer,
      conflictAt,
      publish: cloud ? (canPublish ? publish : null) : server ? publishServer : null,
      savePhoto,
      update,
      replace,
      undo,
      canUndo,
    }),
    [data, ready, cloud, role, synced, source, saveState, savedAt, published, unpublished, canPublish, publish, publishServer, server, seekServer, serverSync, syncServer, serverRole, refreshServer, conflictAt, savePhoto, update, replace, undo, canUndo],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useData() {
  const v = useContext(Ctx);
  if (!v) throw new Error('DataProvider missing');
  return v;
}
