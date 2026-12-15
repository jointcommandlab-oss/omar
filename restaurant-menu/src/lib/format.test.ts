import { describe, expect, it } from 'vitest';
import { sampleData } from '../data/sample';
import { choiceErrors, inkOn, money, norm, openState, price, priceParts, totals, unitPrice } from './format';
import { copy, normalize } from './store';
import type { DayHours } from '../types';

const data = sampleData();
const item = (en: string) => data.items.find((i) => i.name.en === en)!;

describe('prices', () => {
  it('adds paid add-ons to the dish price', () => {
    const burger = item('Classic Beef Burger');
    expect(unitPrice(burger, { choices: { 'g-burger-extras': ['o-cheese', 'o-onion-rings'] } }, data.modifierGroups)).toBe(33);
    expect(unitPrice(burger, { choices: {} }, data.modifierGroups)).toBe(28);
    // The bigger size of the seafood boil is the dearer price from the café's own list.
    expect(unitPrice(item('OFF Seafood Boil with Rice'), { choices: { 'g-seafood-size': ['o-for-4'] } }, data.modifierGroups)).toBe(240);
  });

  it('shows VAT inside prices when they include it', () => {
    const t = totals(
      [
        { key: 'a', itemId: item('Classic Beef Burger').id, qty: 1, choices: { 'g-burger-extras': ['o-onion-rings'] }, note: '' },
        { key: 'b', itemId: item('Iced Spanish Latte').id, qty: 1, choices: {}, note: '' },
      ],
      data,
    );
    expect(t.subtotal).toBe(56);
    expect(t.total).toBe(56);
    expect(t.vat).toBe(2.67);
    expect(t.count).toBe(2);
  });

  it('adds service fee and VAT on top when prices exclude VAT', () => {
    const d = copy(data);
    d.settings.pricesIncludeVat = false;
    d.settings.serviceFeePct = 10;
    const t = totals([{ key: 'a', itemId: item('Iced Spanish Latte').id, qty: 2, choices: {}, note: '' }], d);
    expect(t.subtotal).toBe(50);
    expect(t.service).toBe(5);
    expect(t.vat).toBe(2.75);
    expect(t.total).toBe(57.75);
  });

  it('formats money per language', () => {
    expect(money(46, data.settings, 'ar')).toBe('46.00 د.إ');
    expect(money(1250.5, data.settings, 'en')).toBe('AED 1,250.50');
    expect(money(46, { ...data.settings, decimals: 0 }, 'en')).toBe('AED 46');
  });

  it('writes a price in text without ".00" for whole amounts', () => {
    expect(price(38, data.settings, 'ar')).toBe('38 د.إ');
    expect(price(2, data.settings, 'en')).toBe('AED 2');
    expect(price(12.5, data.settings, 'ar')).toBe('12.50 د.إ');
  });

  it('sets card prices without ".00", the currency apart', () => {
    expect(priceParts(25, data.settings, 'ar')).toEqual({ num: '25', cur: 'د.إ' });
    expect(priceParts(1250, data.settings, 'en')).toEqual({ num: '1,250', cur: 'AED' });
    expect(priceParts(12.5, data.settings, 'en')).toEqual({ num: '12.50', cur: 'AED' });
  });
});

describe('required choices', () => {
  it('flags a required group until it is picked', () => {
    const dynamite = item('OFF Signature Dynamite');
    expect(choiceErrors(dynamite, {}, data.modifierGroups)).toEqual(['g-protein']);
    expect(choiceErrors(dynamite, { 'g-protein': ['o-shrimp'] }, data.modifierGroups)).toEqual([]);
    const boil = item('OFF Seafood Boil with Rice');
    expect(choiceErrors(boil, {}, data.modifierGroups)).toEqual(['g-seafood-size']);
    expect(choiceErrors(boil, { 'g-seafood-size': ['o-for-2'] }, data.modifierGroups)).toEqual([]);
  });

  it('flags picking more than the limit', () => {
    const espresso = item('Espresso');
    expect(choiceErrors(espresso, { 'g-shot-2': ['o-single', 'o-double'] }, data.modifierGroups)).toEqual(['g-shot-2']);
  });
});

describe('the OFF CAFE menu', () => {
  it('has every dish in a section that a menu shows, with a price, both names and a photo', () => {
    const shown = new Set(data.menus.flatMap((m) => m.categoryIds));
    expect(data.items).toHaveLength(129);
    for (const i of data.items) {
      expect(shown.has(i.categoryId), i.id).toBe(true);
      expect(i.price, i.id).toBeGreaterThan(0);
      expect(i.name.ar.trim(), i.id).not.toBe('');
      expect(i.name.en.trim(), i.id).not.toBe('');
      expect(i.description.ar.trim(), i.id).not.toBe('');
      expect(i.description.en.trim(), i.id).not.toBe('');
      expect(i.image, i.id).toBeTruthy();
      expect(i.thumb, i.id).toBeTruthy();
    }
  });

  it('has no repeated ids or names, and every section has dishes', () => {
    const uniq = (xs: string[]) => new Set(xs).size === xs.length;
    expect(uniq(data.items.map((i) => i.id))).toBe(true);
    expect(uniq(data.items.map((i) => i.name.en.toLowerCase()))).toBe(true);
    expect(uniq(data.items.map((i) => i.name.ar))).toBe(true);
    expect(uniq(data.items.map((i) => i.image!))).toBe(true);
    for (const c of data.categories) expect(data.items.some((i) => i.categoryId === c.id), c.id).toBe(true);
    expect(data.menus.flatMap((m) => m.categoryIds).sort()).toEqual(data.categories.map((c) => c.id).sort());
  });

  it('only uses add-on groups and options that exist', () => {
    const groups = new Set(data.modifierGroups.map((g) => g.id));
    for (const i of data.items) for (const g of i.modifierGroupIds) expect(groups.has(g), `${i.id} ${g}`).toBe(true);
    const options = data.modifierGroups.flatMap((g) => g.options.map((o) => o.id));
    expect(new Set(options).size).toBe(options.length);
  });

  it('greets the guest by name', () => {
    expect(data.settings.greeting.ar).toBe('مرحبا، نوّرت أوف كافيه');
    expect(data.settings.greeting.en).toContain('OFF CAFE');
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
