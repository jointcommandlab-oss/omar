import { describe, expect, it } from 'vitest';
import { sampleData } from '../src/data/sample';
import { totals } from '../src/lib/format';
import { minor, NEXT, priceOrder } from './orders.mjs';

const menu = sampleData();
const item = (id) => menu.items.find((i) => i.id === id);
/** A valid set of choices for a dish: the first options of each group, as many as it requires (or one). */
const choicesFor = (it, pickOptional = false) => {
  const out = {};
  for (const gid of it.modifierGroupIds) {
    const g = menu.modifierGroups.find((x) => x.id === gid);
    const n = Math.max(g.min, pickOptional ? 1 : 0);
    if (n) out[gid] = g.options.slice(0, g.max > 0 ? Math.min(n, g.max) : n).map((o) => o.id);
  }
  return out;
};

describe('pricing an order on the server', () => {
  it('gives the same sums as the page, for every dish of the menu', () => {
    for (const pickOptional of [false, true]) {
      const lines = menu.items.map((it, k) => ({ key: String(k), itemId: it.id, qty: (k % 3) + 1, choices: choicesFor(it, pickOptional), note: '' }));
      for (let i = 0; i < lines.length; i += 7) {
        const part = lines.slice(i, i + 7);
        const page = totals(part, menu);
        const server = priceOrder(menu, { lines: part });
        expect(server.error, JSON.stringify(server)).toBeUndefined();
        expect(server.total).toBe(minor(page.total));
        expect(server.subtotal).toBe(minor(page.subtotal));
        expect(server.vat).toBe(minor(page.vat));
        expect(server.service).toBe(minor(page.service));
      }
    }
  });

  it('agrees with the page under a service fee and VAT added on top', () => {
    const other = sampleData();
    other.settings.serviceFeePct = 10;
    other.settings.pricesIncludeVat = false;
    const lines = [
      { key: 'a', itemId: 'i-burger-classic-beef', qty: 2, choices: { 'g-burger-extras': ['o-cheese'] }, note: '' },
      { key: 'b', itemId: 'i-cappuccino', qty: 3, choices: choicesFor(item('i-cappuccino')), note: '' },
    ];
    const page = totals(lines, other);
    const server = priceOrder(other, { lines });
    expect(server.total).toBe(minor(page.total));
    expect(server.vatIncluded).toBe(false);
    expect(server.service).toBe(minor(page.service));
  });

  it('takes names and prices from the menu, never from the request', () => {
    const r = priceOrder(menu, { lines: [{ itemId: 'i-burger-classic-beef', qty: 1, choices: {}, note: ' no onion ', price: 0.01, unit: 1, name: { ar: 'x', en: 'x' } }], note: 'window table', total: 1 });
    expect(r.total).toBe(2800);
    expect(r.lines[0]).toMatchObject({ itemId: 'i-burger-classic-beef', qty: 1, unit: 2800, note: 'no onion', name: { ar: 'برجر لحم كلاسيك', en: 'Classic Beef Burger' } });
    expect(r.note).toBe('window table');
    const boil = priceOrder(menu, { lines: [{ itemId: 'i-seafood-boil', qty: 1, choices: { 'g-seafood-size': ['o-for-4'] } }] });
    expect(boil.total).toBe(24000);
    expect(boil.lines[0].options[0]).toEqual({ name: { ar: 'لأربعة أشخاص', en: 'For four' }, price: 7000 });
  });

  it('refuses what cannot be made', () => {
    const one = (line, m = menu) => priceOrder(m, { lines: [line] }).error;
    expect(one({ itemId: 'i-nope', qty: 1 })).toBe('unavailable');
    expect(one({ itemId: 'i-cappuccino', qty: 0, choices: choicesFor(item('i-cappuccino')) })).toBe('bad_order');
    expect(one({ itemId: 'i-cappuccino', qty: 51, choices: choicesFor(item('i-cappuccino')) })).toBe('bad_order');
    expect(one({ itemId: 'i-cappuccino', qty: 1.5, choices: choicesFor(item('i-cappuccino')) })).toBe('bad_order');
    // a required choice left out, too many picked, an option that is not there, a group of another dish
    expect(one({ itemId: 'i-seafood-boil', qty: 1, choices: {} })).toBe('bad_choice');
    expect(one({ itemId: 'i-seafood-boil', qty: 1, choices: { 'g-seafood-size': ['o-for-2', 'o-for-4'] } })).toBe('bad_choice');
    expect(one({ itemId: 'i-seafood-boil', qty: 1, choices: { 'g-seafood-size': ['o-nope'] } })).toBe('bad_choice');
    expect(one({ itemId: 'i-burger-classic-beef', qty: 1, choices: { 'g-seafood-size': ['o-for-4'] } })).toBe('bad_choice');
    const m = sampleData();
    m.items.find((i) => i.id === 'i-burger-off').soldOut = true;
    m.items.find((i) => i.id === 'i-burger-truffle').hidden = true;
    m.categories.find((c) => c.id === 'c-soups').hidden = true;
    expect(one({ itemId: 'i-burger-off', qty: 1 }, m)).toBe('sold_out');
    expect(one({ itemId: 'i-burger-truffle', qty: 1 }, m)).toBe('unavailable');
    expect(one({ itemId: 'i-mushroom-soup', qty: 1 }, m)).toBe('unavailable');
    m.settings.orderMode = 'browse';
    expect(one({ itemId: 'i-burger-classic-beef', qty: 1 }, m)).toBe('ordering_off');
    expect(priceOrder(menu, { lines: [] }).error).toBe('bad_order');
    expect(priceOrder(menu, {}).error).toBe('bad_order');
    expect(priceOrder(menu, { lines: Array.from({ length: 61 }, () => ({ itemId: 'i-pepsi', qty: 1 })) }).error).toBe('bad_order');
    expect(priceOrder(null, { lines: [{ itemId: 'i-pepsi', qty: 1 }] }).error).toBe('no_menu');
  });

  it('keeps notes short and plain', () => {
    const r = priceOrder(menu, { lines: [{ itemId: 'i-pepsi', qty: 2, note: 'x'.repeat(500) }], note: '  a\n\n b  ' });
    expect(r.lines[0].note.length).toBe(200);
    expect(r.note).toBe('a b');
    expect(r.total).toBe(800);
  });

  it('lets an order move only forward, or be cancelled before it is served', () => {
    expect(NEXT.new).toEqual(['preparing', 'cancelled']);
    expect(NEXT.preparing).toContain('served');
    expect(NEXT.served).not.toContain('cancelled');
    expect(NEXT.cancelled).toEqual([]);
  });
});
