import type { CartLine, DayHours, Item, L, Lang, MenuData, ModifierGroup, Settings } from '../types';

export const tx = (text: L | undefined, lang: Lang) => (text ? (lang === 'en' ? text.en.trim() || text.ar : text.ar.trim() || text.en) : '');

export function money(n: number, s: Settings, lang: Lang): string {
  const num = new Intl.NumberFormat('en-US', { minimumFractionDigits: s.decimals, maximumFractionDigits: s.decimals }).format(n);
  const cur = tx(s.currency, lang);
  return lang === 'ar' ? `${num} ${cur}` : `${cur} ${num}`;
}

/** A price for display: whole amounts without ".00", the currency apart so it can be set smaller. */
export function priceParts(n: number, s: Settings, lang: Lang): { num: string; cur: string } {
  const whole = Number.isInteger(n);
  const num = new Intl.NumberFormat('en-US', { minimumFractionDigits: whole ? 0 : s.decimals, maximumFractionDigits: whole ? 0 : s.decimals }).format(n);
  return { num, cur: tx(s.currency, lang) };
}

/** A price in running text: whole amounts without ".00" (28 د.إ), others as money() writes them. Order totals keep money(). */
export function price(n: number, s: Settings, lang: Lang): string {
  const { num, cur } = priceParts(n, s, lang);
  return lang === 'ar' ? `${num} ${cur}` : `${cur} ${num}`;
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

export function chosenOptions(line: Pick<CartLine, 'choices'>, groups: ModifierGroup[]) {
  const out: { group: ModifierGroup; option: ModifierGroup['options'][number] }[] = [];
  for (const g of groups) {
    for (const id of line.choices[g.id] ?? []) {
      const o = g.options.find((x) => x.id === id);
      if (o) out.push({ group: g, option: o });
    }
  }
  return out;
}

export function unitPrice(item: Item, line: Pick<CartLine, 'choices'>, groups: ModifierGroup[]): number {
  return round2(item.price + chosenOptions(line, groups).reduce((sum, c) => sum + c.option.price, 0));
}

export interface Totals {
  subtotal: number;
  service: number;
  vat: number;
  vatIncluded: boolean;
  total: number;
  count: number;
}

export function totals(lines: CartLine[], data: MenuData): Totals {
  const s = data.settings;
  let subtotal = 0;
  let count = 0;
  for (const line of lines) {
    const item = data.items.find((i) => i.id === line.itemId);
    if (!item) continue;
    subtotal += unitPrice(item, line, data.modifierGroups) * line.qty;
    count += line.qty;
  }
  subtotal = round2(subtotal);
  const service = round2((subtotal * (s.serviceFeePct || 0)) / 100);
  const base = subtotal + service;
  const rate = (s.vatPct || 0) / 100;
  const vat = s.pricesIncludeVat ? round2(base - base / (1 + rate)) : round2(base * rate);
  const total = round2(s.pricesIncludeVat ? base : base + vat);
  return { subtotal, service, vat, vatIncluded: s.pricesIncludeVat, total, count };
}

/** Problems with a set of choices: required groups not picked, or too many picked. */
export function choiceErrors(item: Item, choices: Record<string, string[]>, groups: ModifierGroup[]): string[] {
  const bad: string[] = [];
  for (const id of item.modifierGroupIds) {
    const g = groups.find((x) => x.id === id);
    if (!g) continue;
    const n = (choices[g.id] ?? []).length;
    if (n < g.min || (g.max > 0 && n > g.max)) bad.push(g.id);
  }
  return bad;
}

const mins = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

export interface OpenState {
  open: boolean;
  /** "23:00" when open, next opening time when closed. */
  until?: string;
}

/** Open now? Handles closing after midnight ("08:00"–"02:00"). */
export function openState(hours: DayHours[], now = new Date()): OpenState {
  if (!hours?.length) return { open: true };
  const day = now.getDay();
  const t = now.getHours() * 60 + now.getMinutes();
  const today = hours[day];
  const yesterday = hours[(day + 6) % 7];
  if (yesterday && !yesterday.closed && mins(yesterday.close) <= mins(yesterday.open) && t < mins(yesterday.close)) {
    return { open: true, until: yesterday.close };
  }
  if (today && !today.closed) {
    const o = mins(today.open);
    const c = mins(today.close);
    const overnight = c <= o;
    if (t >= o && (overnight || t < c)) return { open: true, until: today.close };
    if (t < o) return { open: false, until: today.open };
  }
  for (let k = 1; k <= 7; k++) {
    const d = hours[(day + k) % 7];
    if (d && !d.closed) return { open: false, until: d.open };
  }
  return { open: false };
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  return Number.isNaN(n) ? [20, 89, 91] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function mix(hex: string, withHex: string, amount: number): string {
  const a = hexToRgb(hex);
  const b = hexToRgb(withHex);
  const c = a.map((v, i) => Math.round(v * (1 - amount) + b[i] * amount));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** Warm white or deep brown text, whichever reads better on the colour. */
export function inkOn(hex: string): string {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.45 ? '#2a1a1d' : '#fbf6ef';
}

/** Arabic-friendly search: no diacritics, one form of alef/yaa/taa marbuta. */
export function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/[ً-ْـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .trim();
}

export const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
