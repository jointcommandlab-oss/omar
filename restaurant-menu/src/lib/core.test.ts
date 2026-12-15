import { describe, expect, it } from 'vitest';
import { sampleData } from '../data/sample';
import { applyProposals, menuText, readMenuPhotos, splitReply, type NewCategory, type NewMenu, type Proposal } from './ai';
import type { SampleFn } from './claude';
import { tableFromLink } from './cart';
import { buildPageHtml, hasInlinePhotos, publicCopy } from './page';
import { copy, joinDocs, normalize, splitDocs } from './store';
import { palette, THEMES } from './themes';

const data = sampleData();

describe('cloud documents', () => {
  it('splits the menu in two documents and joins them back unchanged', () => {
    const d = copy(data);
    d.updatedAt = 1234;
    const { core, items } = splitDocs(d);
    expect(core.items).toBeUndefined();
    expect((items.items as unknown[]).length).toBe(d.items.length);
    const back = joinDocs(JSON.parse(JSON.stringify(core)), JSON.parse(JSON.stringify(items)))!;
    expect(back.items).toEqual(normalize(d)!.items);
    expect(back.categories).toEqual(d.categories);
    expect(back.updatedAt).toBe(1234);
  });

  it('takes the newer stamp of the two documents', () => {
    const { core, items } = splitDocs({ ...data, updatedAt: 10 });
    expect(joinDocs({ ...core, updatedAt: 10 }, { ...items, updatedAt: 25 })!.updatedAt).toBe(25);
  });

  it('needs the core document', () => {
    expect(joinDocs(undefined, { items: [] })).toBeNull();
  });

  it('never stores the device PIN', () => {
    const d = copy(data);
    d.settings.adminPin = '9999';
    expect(JSON.stringify(splitDocs(d))).not.toContain('9999');
    expect(publicCopy(d).settings.adminPin).toBeUndefined();
    expect(d.settings.adminPin).toBe('9999');
  });

  it('stays well under the 256 KiB document limit', () => {
    const { core, items } = splitDocs(data);
    expect(JSON.stringify(core).length).toBeLessThan(60_000);
    expect(JSON.stringify(items).length).toBeLessThan(120_000);
  });

  it('coerces ids and drops empty photos', () => {
    const d = normalize({ menus: [{ id: 1, categoryIds: [2] }], categories: [{ id: 2, image: '' }], items: [{ id: 3, categoryId: 2, image: 5 }] })!;
    expect(d.menus[0].id).toBe('1');
    expect(d.menus[0].categoryIds).toEqual(['2']);
    expect(d.categories[0].image).toBeUndefined();
    expect(d.items[0].id).toBe('3');
    expect(d.items[0].image).toBeUndefined();
  });

  it('spots photos that still need uploading', () => {
    const d = copy(data);
    expect(hasInlinePhotos(d)).toBe(false);
    d.items[0].thumb = 'data:image/jpeg;base64,AAAA';
    expect(hasInlinePhotos(d)).toBe(true);
  });
});

describe('table links', () => {
  it('reads the table from the hash or the query', () => {
    expect(tableFromLink('#table-7', '')).toBe('7');
    expect(tableFromLink('#t-12', '')).toBe('12');
    expect(tableFromLink('', '?table=4')).toBe('4');
    expect(tableFromLink('', '?t=A3')).toBe('A3');
  });
  it('ignores anything else', () => {
    expect(tableFromLink('#menu', '')).toBe('');
    expect(tableFromLink('#admin', '?x=1')).toBe('');
    expect(tableFromLink('', '?table=<script>')).toBe('script');
  });
});

describe('AI barista replies', () => {
  const latte = data.items.find((i) => i.name.en === 'Spanish latte')!;
  const karak = data.items.find((i) => i.name.en === 'Saffron karak')!;

  it('turns [[id]] markers into dish cards', () => {
    const parts = splitReply(`جرّب [[${latte.id}]] أو [[${karak.id}]] مع لقيمات.`, data);
    expect(parts.map((p) => p.kind)).toEqual(['text', 'item', 'text', 'item', 'text']);
    expect(parts[1]).toEqual({ kind: 'item', item: latte });
  });

  it('drops unknown ids, hidden dishes and repeats', () => {
    const d = copy(data);
    d.items.find((i) => i.id === karak.id)!.hidden = true;
    const parts = splitReply(`[[nope]] [[${karak.id}]] [[${latte.id}]] [[${latte.id}]]`, d);
    expect(parts.filter((p) => p.kind === 'item')).toHaveLength(1);
  });

  it('hides a marker that is still streaming in', () => {
    expect(splitReply('أنصحك بـ [[i-3', data)).toEqual([{ kind: 'text', text: 'أنصحك بـ' }]);
  });

  it('lists the menu for the model with ids, prices and sold-out dishes', () => {
    const d = copy(data);
    d.items[0].soldOut = true;
    const txt = menuText(d);
    expect(txt).toContain(`[[${latte.id}]]`);
    expect(txt).toContain('SOLD OUT');
    expect(txt).toContain('20');
  });
});

describe('menu from photos', () => {
  const prop = (over: Partial<Proposal>): Proposal => ({
    key: 'k',
    name: { ar: 'برجر لحم', en: 'Beef burger' },
    description: { ar: '', en: '' },
    price: 35,
    categoryId: 'c-burgers',
    allergens: [],
    badges: [],
    include: true,
    ...over,
  });

  it('adds new dishes, new sections and new menus', () => {
    const d = copy(data);
    let n = 0;
    const mkId = () => `x${++n}`;
    const cats: NewCategory[] = [{ key: 'pizza', name: { ar: 'بيتزا', en: 'Pizza' }, menuId: 'new:late' }];
    const menus: NewMenu[] = [{ key: 'late', name: { ar: 'العشاء', en: 'Dinner' } }];
    const count = applyProposals(
      d,
      [prop({ key: 'a' }), prop({ key: 'b', categoryId: 'new:pizza', name: { ar: 'بيتزا مارغريتا', en: 'Margherita pizza' } }), prop({ key: 'c', include: false })],
      cats,
      menus,
      mkId,
    );
    expect(count).toBe(2);
    expect(d.items).toHaveLength(data.items.length + 2);
    const pizzaCat = d.categories.find((c) => c.name.en === 'Pizza')!;
    expect(d.items.find((i) => i.name.en === 'Margherita pizza')!.categoryId).toBe(pizzaCat.id);
    const dinner = d.menus.find((m) => m.name.en === 'Dinner')!;
    expect(dinner.categoryIds).toEqual([pizzaCat.id]);
  });

  it('updates an existing dish in place, keeping its photo and add-ons', () => {
    const d = copy(data);
    const target = d.items.find((i) => i.modifierGroupIds.length > 0)!;
    target.image = '/_blob/photo';
    applyProposals(d, [prop({ itemId: target.id, categoryId: target.categoryId, price: 31, name: { ar: 'اسم جديد', en: 'New name' } })], [], [], () => 'z');
    expect(d.items).toHaveLength(data.items.length);
    const after = d.items.find((i) => i.id === target.id)!;
    expect(after.name.en).toBe('New name');
    expect(after.price).toBe(31);
    expect(after.image).toBe('/_blob/photo');
    expect(after.modifierGroupIds).toEqual(target.modifierGroupIds);
  });

  it('skips dishes whose section does not exist', () => {
    const d = copy(data);
    expect(applyProposals(d, [prop({ categoryId: 'c-missing' })], [], [], () => 'z')).toBe(0);
  });
});

describe('published page', () => {
  const fakeDoc = (js: string, css: string) =>
    ({ getElementById: (id: string) => (id === 'app-js' ? { textContent: js } : id === 'app-css' ? { textContent: css } : null) }) as unknown as Document;

  it('bakes the menu in safely', () => {
    const d = copy(data);
    d.items[0].name.en = '</script><img src=x onerror=alert(1)>';
    d.settings.name.en = 'OFF "CAFE" <b>';
    d.settings.adminPin = '4321';
    const html = buildPageHtml(d, fakeDoc('console.log(1)', 'body{}'));
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(html).toContain('<meta name="claude:search"');
    expect(html).not.toContain('</script><img');
    expect(html).not.toContain('<b>');
    expect(html).not.toContain('4321');
    const json = html.slice(html.indexOf('id="menu-data">') + 15, html.lastIndexOf('</script>'));
    expect(JSON.parse(json).items[0].name.en).toBe(d.items[0].name.en);
    expect(html.match(/<script/g)).toHaveLength(2);
  });

  it('refuses to build without the app source', () => {
    expect(() => buildPageHtml(data, fakeDoc('', ''))).toThrow('source-missing');
  });
});

describe('colours', () => {
  it('derives every colour as hex and rgb channels', () => {
    for (const t of THEMES) {
      const p = palette(t.brand, t.page);
      expect(p['--brand']).toBe(t.brand);
      expect(p['--brand-rgb']).toMatch(/^\d+ \d+ \d+$/);
      expect(p['--sand']).toMatch(/^#[0-9a-f]{6}$/i);
      expect(['#fbf6ef', '#2a1a1d']).toContain(p['--brand-ink']);
    }
  });
});

describe('reading menu photos', () => {
  const fakeSample = (reply: unknown) => {
    const fn = (async () => ({ text: '', truncated: false })) as unknown as SampleFn;
    fn.json = (async () => reply) as SampleFn['json'];
    fn.limits = async () => ({});
    return fn;
  };

  it('cleans the reply, sorts unknown sections and matches dishes already on the menu', async () => {
    const r = await readMenuPhotos(
      fakeSample({
        items: [
          { name: { ar: 'سبانش لاتيه', en: 'Spanish Latte' }, description: { ar: 'لاتيه', en: 'Latte' }, price: '21.5', category: 'c-hot-coffee', allergens: ['dairy', 'plutonium'], badges: ['spicy', 'bestEver'], icon: 'nope' },
          { name: { ar: 'بيتزا', en: 'Pizza' }, price: 30, category: 'new:pizza' },
          { name: { ar: 'شي غريب', en: '' }, price: -5, category: 'c-unknown' },
          { name: { ar: '', en: '' }, price: 3 },
        ],
        newCategories: [{ key: 'pizza', name: { ar: 'بيتزا', en: 'Pizza' }, menu: 'm-nowhere' }],
        newMenus: 'oops',
        unreadable: ['corner torn'],
      }),
      data,
      [],
    );
    expect(r.items).toHaveLength(3);
    const [latte, pizza, odd] = r.items;
    expect(latte.itemId).toBe(data.items.find((i) => i.name.en === 'Spanish latte')!.id);
    expect(latte.price).toBe(21.5);
    expect(latte.allergens).toEqual(['dairy']);
    expect(latte.badges).toEqual(['spicy']);
    expect(latte.icon).toBeUndefined();
    expect(pizza.categoryId).toBe('new:pizza');
    expect(pizza.itemId).toBeUndefined();
    expect(odd.price).toBe(0);
    expect(odd.categoryId).toBe(data.categories[0].id);
    expect(r.newCategories[0].menuId).toBe(data.menus[0].id);
    expect(r.newMenus).toEqual([]);
    expect(r.unreadable).toEqual(['corner torn']);
  });
});
