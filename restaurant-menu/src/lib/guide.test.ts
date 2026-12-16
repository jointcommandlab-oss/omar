import { describe, expect, it } from 'vitest';
import { sampleData } from '../data/sample';
import type { Item } from '../types';
import { freshMemory, guideReply } from './guide';

const d = sampleData();
const noon = new Date(2026, 11, 16, 14, 0);
const morning = new Date(2026, 11, 16, 8, 30);
/** The dishes an answer suggests, in order. */
const dishes = (text: string): Item[] => [...text.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => d.items.find((i) => i.id === m[1])!);
const ask = (q: string, now = noon) => guideReply(q, freshMemory(), d, 'ar', now);
const sectionsOf = (q: string) => dishes(ask(q).text).map((i) => i.categoryId);

describe('the built-in menu guide', () => {
  it('suggests from the right part of the menu, in Arabic and in English', () => {
    for (const [q, cat] of [
      ['اقترح لي ريوق', 'c-breakfast'],
      ['Suggest a breakfast', 'c-breakfast'],
      ['ابي برجر', 'c-burgers'],
      ['I want a burger', 'c-burgers'],
      ['شوربة', 'c-soups'],
      ['a salad please', 'c-salads'],
      ['باستا', 'c-pasta'],
      ['ماتشا', 'c-matcha'],
      ['عصير طازج', 'c-juices'],
      ['milkshake', 'c-shakes'],
      ['hot coffee', 'c-hot'],
      ['قهوة باردة', 'c-iced'],
      ['كيك', 'c-cakes'],
    ] as const) {
      const got = sectionsOf(q);
      expect(got.length, q).toBeGreaterThan(0);
      expect(got.every((c) => c === cat), `${q} -> ${got.join(',')}`).toBe(true);
    }
  });

  it('only ever suggests dishes that are on the menu, not hidden and not sold out', () => {
    const copy = sampleData();
    copy.items.find((i) => i.id === 'i-burger-off')!.soldOut = true;
    copy.items.find((i) => i.id === 'i-burger-classic-beef')!.hidden = true;
    for (const q of ['برجر', 'افضل برجر', 'برجر لحم', 'وش تنصحني', 'انا جوعان']) {
      const text = guideReply(q, freshMemory(), copy, 'ar', noon).text;
      const ids = [...text.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1]);
      expect(ids.length, q).toBeGreaterThan(0);
      for (const id of ids) {
        const item = copy.items.find((i) => i.id === id);
        expect(item, `${q}: ${id}`).toBeTruthy();
        expect(item!.soldOut || item!.hidden, `${q}: ${id}`).toBeFalsy();
      }
    }
  });

  it('keeps to the guest’s own words inside a kind of dish', () => {
    const chicken = dishes(ask('ابي برجر دجاج').text);
    expect(chicken.length).toBeGreaterThan(1);
    expect(chicken.every((i) => i.categoryId === 'c-burgers' && /دجاج/.test(i.name.ar))).toBe(true);
    expect(dishes(ask('سلطة سيزر').text)[0].id).toBe('i-caesar-salad');
    expect(dishes(ask('pasta with shrimp').text)[0].id).toBe('i-pasta-shrimp-rose');
    expect(dishes(ask('اندومي').text).every((i) => /إندومي/.test(i.name.ar))).toBe(true);
    expect(dishes(ask('ريد بل').text).map((i) => i.id).sort()).toEqual(['i-redbull-blue', 'i-redbull-strawberry']);
    expect(dishes(ask('تشيز كيك').text).every((i) => /تشيز كيك/.test(i.name.ar))).toBe(true);
    expect(dishes(ask('لاتيه').text)[0].id).toBe('i-caffe-latte');
  });

  it('understands Gulf wording and common spellings', () => {
    expect(sectionsOf('برقر').every((c) => c === 'c-burgers')).toBe(true);
    expect(dishes(ask('ربيان').text).every((i) => /روبيان/.test(i.name.ar))).toBe(true);
    expect(dishes(ask('برجر دياي').text).every((i) => /دجاج/.test(i.name.ar))).toBe(true);
    expect(sectionsOf('وعصير').every((c) => c === 'c-juices')).toBe(true);
    expect(sectionsOf('للريوق').every((c) => c === 'c-breakfast')).toBe(true);
  });

  it('leaves out what the guest must avoid, and says to confirm with staff', () => {
    const r = ask('عندي حساسية مكسرات وابي حلا');
    const got = dishes(r.text);
    expect(got.length).toBeGreaterThan(0);
    expect(got.every((i) => !i.allergens.includes('nuts'))).toBe(true);
    expect(r.text).toContain('تأكّد من الموظف');
    expect(dishes(ask('شي خفيف بدون حليب').text).every((i) => !i.allergens.includes('dairy'))).toBe(true);
    expect(dishes(guideReply('something without eggs', freshMemory(), d, 'en', noon).text).every((i) => !i.allergens.includes('eggs'))).toBe(true);
    // Nothing fits: it says so rather than suggesting a dish that breaks the rule.
    expect(ask('باستا بدون حليب').text).toContain('ما لقيت');
  });

  it('respects a budget and can sort by price', () => {
    const under = dishes(ask('حلا أقل من 25 درهم').text);
    expect(under.length).toBeGreaterThan(0);
    expect(under.every((i) => i.price <= 25 && ['c-cakes', 'c-crepes'].includes(i.categoryId))).toBe(true);
    expect(dishes(ask('something under 20').text).every((i) => i.price <= 20)).toBe(true);
    expect(dishes(ask('شي بـ١٥ درهم').text).every((i) => i.price <= 15)).toBe(true);
    const cheap = dishes(ask('ارخص قهوة').text).map((i) => i.price);
    expect(cheap).toEqual([...cheap].sort((a, b) => a - b));
    expect(cheap[0]).toBe(10);
  });

  it('handles moods: cold, sweet with coffee, vegetarian, spicy, sharing, kids, no caffeine', () => {
    const cold = dishes(ask('أبغى شي بارد ومنعش').text);
    expect(cold.every((i) => ['c-iced', 'c-matcha', 'c-shakes', 'c-juices', 'c-mojito', 'c-soft'].includes(i.categoryId))).toBe(true);
    expect(new Set(cold.map((i) => i.categoryId)).size).toBe(cold.length); // spread over sections
    expect(dishes(ask('شي حلو مع القهوة').text).every((i) => ['c-cakes', 'c-crepes'].includes(i.categoryId))).toBe(true);
    expect(dishes(ask('أطباق نباتية').text).every((i) => i.badges.includes('vegetarian') || i.badges.includes('vegan'))).toBe(true);
    expect(dishes(ask('شي حار').text).length).toBeGreaterThan(0);
    expect(dishes(ask('مشروب حار').text).every((i) => i.categoryId === 'c-hot')).toBe(true);
    expect(dishes(ask('شي للمشاركة مع الشباب').text).length).toBeGreaterThan(0);
    expect(dishes(ask('شي للأطفال').text).length).toBeGreaterThan(0);
    expect(dishes(ask('مشروب بدون كافيين').text).every((i) => !['c-hot', 'c-iced', 'c-matcha'].includes(i.categoryId))).toBe(true);
  });

  it('gives one of each when two kinds are asked for', () => {
    const got = sectionsOf('برجر وعصير');
    expect(got).toContain('c-burgers');
    expect(got).toContain('c-juices');
    const both = sectionsOf('coffee and cake');
    expect(both.some((c) => c === 'c-cakes') && both.some((c) => c === 'c-hot' || c === 'c-iced')).toBe(true);
  });

  it('answers about a dish by name: price, what is in it, what goes with it', () => {
    expect(ask('كم سعر برجر لحم كلاسيك').text).toMatch(/28/);
    expect(guideReply('how much is the Flat White?', freshMemory(), d, 'en', noon).text).toMatch(/AED 20/);
    const what = ask('وش فيه برجر تايجر لحم؟');
    expect(what.text).toContain('يحتوي على');
    expect(dishes(what.text).map((i) => i.id)).toEqual(['i-burger-tiger-beef']);
    // The question the dish page sends.
    const pair = ask('وش يناسب مع برجر لحم كلاسيك؟ وهل فيه شي لازم أعرفه عنه؟');
    expect(pair.text).toContain('ويناسب معه');
    expect(dishes(pair.text).every((i) => ['c-mojito', 'c-juices', 'c-soft'].includes(i.categoryId))).toBe(true);
    const sweet = guideReply('What goes well with the Pistachio Cheesecake? Anything I should know about it?', freshMemory(), d, 'en', noon);
    expect(sweet.text).toContain('Tree nuts');
    expect(dishes(sweet.text).every((i) => ['c-hot', 'c-iced'].includes(i.categoryId))).toBe(true);
    expect(dishes(ask('وش يناسب مع كابتشينو؟').text).every((i) => ['c-cakes', 'c-crepes'].includes(i.categoryId))).toBe(true);
  });

  it('carries the conversation on: more, cheaper, without', () => {
    let m = freshMemory();
    const seen = new Set<string>();
    for (const q of ['ابي حلا', 'غيرها', 'غيرها']) {
      const r = guideReply(q, m, d, 'ar', noon);
      m = r.memory;
      const got = dishes(r.text);
      expect(got.length, q).toBeGreaterThan(0);
      for (const i of got) {
        expect(seen.has(i.id), `${q}: ${i.id} again`).toBe(false);
        expect(['c-cakes', 'c-crepes']).toContain(i.categoryId);
        seen.add(i.id);
      }
    }
    const cheaper = guideReply('ارخص', m, d, 'ar', noon);
    const prices = dishes(cheaper.text).map((i) => i.price);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    const noNuts = guideReply('بدون مكسرات', cheaper.memory, d, 'ar', noon);
    expect(dishes(noNuts.text).every((i) => !i.allergens.includes('nuts') && ['c-cakes', 'c-crepes'].includes(i.categoryId))).toBe(true);
  });

  it('answers small talk, hours and things for the staff without inventing anything', () => {
    expect(dishes(ask('السلام عليكم').text)).toEqual([]);
    expect(ask('السلام عليكم').text).toContain('أوف كافيه');
    expect(ask('شكرا').text).toContain('بالعافية');
    expect(ask('ابي الحساب').text).toContain('الموظف');
    expect(ask('متى تسكرون؟').text).toMatch(/07:00/);
    expect(guideReply('what are your opening hours', freshMemory(), d, 'en', noon).text).toMatch(/open now/);
    expect(ask('وش عندكم').text).toContain('المشروبات');
    // Not on the menu: it says so, and offers favourites instead.
    const none = ask('بيتزا');
    expect(none.text).toContain('ما لقيت');
    expect(dishes(none.text).every((i) => i.featured || i.badges.includes('popular') || i.badges.includes('chef'))).toBe(true);
  });

  it('replies in the guest’s language whatever the screen is set to', () => {
    expect(guideReply('something sweet', freshMemory(), d, 'ar', noon).text).toMatch(/^For something sweet/);
    expect(guideReply('شي حلو', freshMemory(), d, 'en', noon).text).toMatch(/^للحلا/);
  });

  it('leans to breakfast in the morning when asked for a suggestion', () => {
    expect(dishes(ask('وش تنصحني؟', morning).text).some((i) => i.categoryId === 'c-breakfast')).toBe(true);
    const picks = dishes(ask('وش تنصحني؟').text);
    expect(picks.length).toBe(3);
    expect(picks.every((i) => i.featured || i.badges.includes('popular') || i.badges.includes('chef'))).toBe(true);
  });

  it('works on a menu it has never seen', () => {
    const other = sampleData();
    other.items = [
      { ...other.items[0], id: 'x1', categoryId: 'c-burgers', name: { ar: 'برجر الجبل', en: 'Mountain Burger' }, description: { ar: 'لحم وجبن', en: 'Beef and cheese' }, price: 40, allergens: [], badges: [], featured: false },
      { ...other.items[0], id: 'x2', categoryId: 'c-juices', name: { ar: 'عصير رمان', en: 'Pomegranate Juice' }, description: { ar: 'رمان طازج', en: 'Fresh pomegranate' }, price: 18, allergens: [], badges: [], featured: true },
    ];
    expect(dishes2(other, 'رمان')).toEqual(['x2']);
    expect(dishes2(other, 'burger')).toEqual(['x1']);
    expect(dishes2(other, 'وش تنصحني')).toEqual(['x2']);
  });
});

function dishes2(data: ReturnType<typeof sampleData>, q: string) {
  return [...guideReply(q, freshMemory(), data, 'ar', noon).text.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1]);
}
