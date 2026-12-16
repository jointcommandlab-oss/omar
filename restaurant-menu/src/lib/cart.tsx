import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { CartLine } from '../types';
import { session } from './db';
import { useData } from './store';

interface CartCtx {
  lines: CartLine[];
  add: (line: Omit<CartLine, 'key'>) => void;
  setQty: (key: string, qty: number) => void;
  clear: () => void;
  count: number;
  qtyOf: (itemId: string) => number;
  /** Table from the link (?table=12) — fixed, the guest cannot change it. */
  linkTable: string;
  table: string;
  setTable: (t: string) => void;
  note: string;
  setNote: (t: string) => void;
}

const Ctx = createContext<CartCtx | null>(null);

const lineKey = (l: Omit<CartLine, 'key'>) =>
  [l.itemId, Object.keys(l.choices).sort().map((g) => `${g}:${[...l.choices[g]].sort().join('+')}`).join('|'), l.note.trim()].join('#');

/**
 * Table number from the QR link: #table-12 (works everywhere), #table-12-k4m2xq (with the
 * table's code, on the owner's server) or ?table=12 (normal web hosts).
 */
export function tableFromLink(hash = location.hash, search = location.search): string {
  const h = /^#?(?:table|t)-([A-Za-z0-9]{1,12})(?:-[a-z0-9]{4,16})?$/.exec(hash);
  if (h) return h[1];
  try {
    const q = new URLSearchParams(search).get('table') || new URLSearchParams(search).get('t');
    return (q ?? '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 12);
  } catch {
    return '';
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { data } = useData();
  const [lines, setLines] = useState<CartLine[]>(() => session.get<CartLine[]>('cart', []));
  const [typedTable, setTypedTable] = useState(() => session.get('table', ''));
  const [note, setNote] = useState(() => session.get('note', ''));
  // Remembered for the visit, so moving around the menu (which changes the hash) keeps the table.
  const linkTable = useMemo(() => {
    const t = tableFromLink() || session.get('linkTable', '');
    session.set('linkTable', t);
    return t;
  }, []);

  useEffect(() => session.set('cart', lines), [lines]);
  useEffect(() => session.set('table', typedTable), [typedTable]);
  useEffect(() => session.set('note', note), [note]);

  // Drop lines whose dish was deleted from the menu.
  useEffect(() => {
    setLines((ls) => {
      const kept = ls.filter((l) => data.items.some((i) => i.id === l.itemId));
      return kept.length === ls.length ? ls : kept;
    });
  }, [data.items]);

  const add = useCallback((line: Omit<CartLine, 'key'>) => {
    const key = lineKey(line);
    setLines((ls) => {
      const hit = ls.find((l) => l.key === key);
      if (hit) return ls.map((l) => (l.key === key ? { ...l, qty: l.qty + line.qty } : l));
      return [...ls, { ...line, key }];
    });
  }, []);

  const setQty = useCallback((key: string, qty: number) => {
    setLines((ls) => (qty <= 0 ? ls.filter((l) => l.key !== key) : ls.map((l) => (l.key === key ? { ...l, qty } : l))));
  }, []);

  const clear = useCallback(() => {
    setLines([]);
    setNote('');
    if (!linkTable && !data.settings.table) setTypedTable('');
  }, [linkTable, data.settings.table]);

  const table = linkTable || data.settings.table || typedTable;

  const value = useMemo<CartCtx>(
    () => ({
      lines,
      add,
      setQty,
      clear,
      count: lines.reduce((n, l) => n + l.qty, 0),
      qtyOf: (id) => lines.filter((l) => l.itemId === id).reduce((n, l) => n + l.qty, 0),
      linkTable,
      table,
      setTable: setTypedTable,
      note,
      setNote,
    }),
    [lines, add, setQty, clear, linkTable, table, note],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const v = useContext(Ctx);
  if (!v) throw new Error('CartProvider missing');
  return v;
}
