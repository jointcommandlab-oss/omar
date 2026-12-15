import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { MenuData } from '../types';
import { sampleData } from '../data/sample';
import { idbGet, idbSet } from './db';

export type SaveState = 'saved' | 'saving' | 'error' | 'memory';
export type Source = 'local' | 'published' | 'sample';

interface Store {
  data: MenuData;
  ready: boolean;
  source: Source;
  saveState: SaveState;
  savedAt: number | null;
  /** The menu.json published beside the app, if any. */
  published: MenuData | null;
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
  return {
    schema: 1,
    updatedAt: Number(d.updatedAt) || 0,
    isSample: !!d.isSample,
    settings: { ...base.settings, ...(d.settings ?? {}) },
    menus: d.menus.map((m) => ({ ...m, name: L(m.name), description: L(m.description), categoryIds: Array.isArray(m.categoryIds) ? m.categoryIds : [] })),
    categories: d.categories.map((c) => ({ ...c, name: L(c.name), description: L(c.description) })),
    items: d.items.map((i) => ({
      ...i,
      name: L(i.name),
      description: L(i.description),
      price: Number(i.price) || 0,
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

const KEY = 'menu';

export function DataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<MenuData>(sampleData);
  const [ready, setReady] = useState(false);
  const [source, setSource] = useState<Source>('sample');
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [published, setPublished] = useState<MenuData | null>(null);
  const history = useRef<MenuData[]>([]);
  const lastKey = useRef<{ key: string; at: number } | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const dirty = useRef(false);

  useEffect(() => {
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
      setPublished(pub);
      if (local && (!pub || local.updatedAt >= pub.updatedAt)) {
        setData(local);
        setSource('local');
      } else if (pub) {
        setData(pub);
        setSource('published');
      }
      setReady(true);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const persist = useCallback((next: MenuData) => {
    dirty.current = true;
    setSaveState((s) => (s === 'memory' ? s : 'saving'));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      try {
        await idbSet(KEY, next);
        dirty.current = false;
        setSaveState('saved');
        setSavedAt(Date.now());
        navigator.storage?.persist?.().catch(() => {});
      } catch {
        setSaveState('error');
      }
    }, 400);
  }, []);

  // Never lose the last edit when the tab is hidden or closed.
  const latest = useRef(data);
  latest.current = data;
  useEffect(() => {
    const flush = () => {
      if (dirty.current) idbSet(KEY, latest.current).catch(() => {});
    };
    document.addEventListener('visibilitychange', flush);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', flush);
      window.removeEventListener('pagehide', flush);
    };
  }, []);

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
      setSource('local');
      persist(next);
    },
    [persist],
  );

  const update = useCallback<Store['update']>(
    (recipe, coalesceKey) => {
      const draft = copy(latest.current);
      recipe(draft);
      draft.updatedAt = Date.now();
      draft.isSample = false;
      commit(draft, coalesceKey);
    },
    [commit],
  );

  const replace = useCallback((next: MenuData) => commit(next), [commit]);

  const undo = useCallback(() => {
    const prev = history.current.pop();
    setCanUndo(history.current.length > 0);
    lastKey.current = null;
    if (prev) {
      latest.current = prev;
      setData(prev);
      persist(prev);
    }
  }, [persist]);

  const value = useMemo<Store>(
    () => ({ data, ready, source, saveState, savedAt, published, update, replace, undo, canUndo }),
    [data, ready, source, saveState, savedAt, published, update, replace, undo, canUndo],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useData() {
  const v = useContext(Ctx);
  if (!v) throw new Error('DataProvider missing');
  return v;
}
