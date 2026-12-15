import { describe, expect, it } from 'vitest';
import { sampleData } from '../data/sample';
import { choiceErrors, inkOn, money, norm, openState, totals, unitPrice } from './format';
import { copy, normalize } from './store';
import type { DayHours } from '../types';

const data = sampleData();
const item = (en: string) => data.items.find((i) => i.name.en === en)!;

describe('prices', () => {
  it('adds paid add-ons to the dish price', () => {
    const burger = item('Classic beef burger');
    expect(unitPrice(burger, { choices: { 'g-burger-side': ['o-sweet-fries'], 'g-burger-extras': ['o-patty'] } }, data.modifierGroups)).toBe(57);
    expect(unitPrice(burger, { choices: { 'g-burger-side': ['o-fries'] } }, data.modifierGroups)).toBe(39);
  });

  it('shows VAT inside prices when they include it', () => {
    const t = totals(
      [
        { key: 'a', itemId: item('Classic beef burger').id, qty: 1, choices: { 'g-burger-side': ['o-sweet-fries'] }, note: '' },
        { key: 'b', itemId: item('Spanish latte').id, qty: 1, choices: {}, note: '' },
      ],
      data,
    );
    expect(t.subtotal).toBe(63);
    expect(t.total).toBe(63);
    expect(t.vat).toBe(3);
    expect(t.count).toBe(2);
  });

  it('adds service fee and VAT on top when prices exclude VAT', () => {
    const d = copy(data);
    d.settings.pricesIncludeVat = false;
    d.settings.serviceFeePct = 10;
    const t = totals([{ key: 'a', itemId: item('Spanish latte').id, qty: 2, choices: {}, note: '' }], d);
    expect(t.subtotal).toBe(40);
    expect(t.service).toBe(4);
    expect(t.vat).toBe(2.2);
    expect(t.total).toBe(46.2);
  });

  it('formats money per language', () => {
    expect(money(46, data.settings, 'ar')).toBe('46.00 د.إ');
    expect(money(1250.5, data.settings, 'en')).toBe('AED 1,250.50');
    expect(money(46, { ...data.settings, decimals: 0 }, 'en')).toBe('AED 46');
  });
});

describe('required choices', () => {
  it('flags a required group until it is picked', () => {
    const eggs = item('Eggs your way');
    expect(choiceErrors(eggs, {}, data.modifierGroups)).toEqual(['g-egg-style', 'g-bread']);
    expect(choiceErrors(eggs, { 'g-egg-style': ['o-poached'], 'g-bread': ['o-sourdough'] }, data.modifierGroups)).toEqual([]);
  });

  it('flags picking more than the limit', () => {
    const burger = item('Classic beef burger');
    expect(choiceErrors(burger, { 'g-burger-side': ['o-fries'], 'g-burger-extras': ['o-cheddar', 'o-jalapeno', 'o-bun-egg', 'o-patty'] }, data.modifierGroups)).toEqual(['g-burger-extras']);
  });
});

describe('opening hours', () => {
  const week = (open: string, close: string): DayHours[] => Array.from({ length: 7 }, () => ({ closed: false, open, close }));
  // 2026-12-15 is a Tuesday.
  const at = (h: number, m = 0) => new Date(2026, 11, 15, h, m);

  it('is open inside the hours and closed outside', () => {
    expect(openState(week('08:00', '23:00'), at(12))).toEqual({ open: true, until: '23:00' });
    expect(openState(week('08:00', '23:00'), at(7, 30))).toEqual({ open: false, until: '08:00' });
  });

  it('handles closing after midnight', () => {
    expect(openState(week('16:00', '02:00'), at(1, 30))).toEqual({ open: true, until: '02:00' });
    expect(openState(week('16:00', '02:00'), at(2, 30))).toEqual({ open: false, until: '16:00' });
    expect(openState(week('16:00', '02:00'), at(23))).toEqual({ open: true, until: '02:00' });
  });

  it('finds the next open day', () => {
    const h = week('09:00', '17:00');
    h[2].closed = true; // Tuesday
    expect(openState(h, at(12))).toEqual({ open: false, until: '09:00' });
  });
});

describe('search and colours', () => {
  it('matches Arabic regardless of hamza and taa marbuta', () => {
    expect(norm('شكشوكة')).toBe(norm('شكشوكه'));
    expect(norm('أومليت')).toBe(norm('اومليت'));
  });
  it('picks readable text on the brand colour', () => {
    expect(inkOn('#6e1a2c')).toBe('#fbf6ef');
    expect(inkOn('#f3e2b3')).toBe('#2a1a1d');
  });
});

describe('importing a backup', () => {
  it('rejects files that are not a menu', () => {
    expect(normalize({ hello: 1 })).toBeNull();
    expect(normalize(null)).toBeNull();
  });
  it('fills missing fields from defaults', () => {
    const d = normalize({ menus: [], categories: [], items: [{ id: 'x', categoryId: 'c', name: { ar: 'تجربة' }, price: '12' }] })!;
    expect(d.items[0].price).toBe(12);
    expect(d.items[0].name.en).toBe('');
    expect(d.items[0].allergens).toEqual([]);
    expect(d.settings.currency.en).toBe('AED');
  });
  it('copies structure but shares photo strings', () => {
    const d = copy(data);
    expect(d).toEqual(data);
    expect(d.items).not.toBe(data.items);
  });
});
