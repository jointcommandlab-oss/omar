// AI features, through the Claude artifact's `sample` capability. Each call runs
// on the viewer's own Claude account. Where it is not available (a normal web
// host, a guest who is not signed in) the owner's AI tools stay hidden. The guests'
// assistant does not depend on it: it answers from the menu in the page (lib/guide),
// and uses Claude only where the owner has switched that on.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AllergenId, BadgeId, Item, L, Lang, MenuData } from '../types';
import { errCode, use, type SampleFn } from './claude';
import { FOOD_ICONS } from './icons';
import { norm, tx } from './format';

interface AICtx {
  /** Null when AI can't be used in this view. */
  sample: SampleFn | null;
  /** This view can send photos to Claude. */
  images: boolean;
  /** Hide AI for the rest of the visit (consent declined, AI off for the account). */
  disable: () => void;
  /** Find out whether photos can be sent (sets `images`). */
  askLimits: () => void;
}

const Ctx = createContext<AICtx>({ sample: null, images: false, disable: () => {}, askLimits: () => {} });

export function AIProvider({ children }: { children: ReactNode }) {
  const [sample, setSample] = useState<SampleFn | null>(null);
  const [images, setImages] = useState(false);
  useEffect(() => {
    let alive = true;
    (async () => {
      const s = await use<SampleFn>('sample');
      if (!alive || !s) return;
      setSample(() => s);
    })();
    return () => {
      alive = false;
    };
  }, []);
  const disable = useCallback(() => setSample(null), []);
  // Asked only where the owner's tools need it, so a guest's visit never calls Claude.
  const askLimits = useCallback(() => {
    sample
      ?.limits()
      .then((lim) => setImages(!!lim?.images))
      .catch(() => undefined);
  }, [sample]);
  const value = useMemo(() => ({ sample, images, disable, askLimits }), [sample, images, disable, askLimits]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAI = () => useContext(Ctx);

/** Codes after which AI should disappear for this visit. */
export const AI_GONE = new Set(['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed']);

export function aiErrorText(e: unknown, lang: Lang): string {
  const c = errCode(e);
  const ar = lang === 'ar';
  if (c === 'rate_limited') return ar ? 'طلبات كثيرة الآن. جرّب بعد قليل.' : 'Too many requests right now. Try again shortly.';
  if (c === 'session_expired') return ar ? 'انتهت الجلسة. سجّل الدخول من جديد.' : 'Your session ended. Please sign in again.';
  if (c === 'image_rejected') return ar ? 'تعذّر قراءة الصورة. جرّب صورة JPG أو PNG أوضح.' : 'That photo could not be read. Try a clearer JPG or PNG.';
  if (c === 'refused') return ar ? 'لم أستطع المساعدة في هذا الطلب.' : "I can't help with that one.";
  if (c === 'invalid_json') return ar ? 'لم يصل الرد كاملاً. جرّب مرة أخرى.' : 'The answer came back incomplete. Please try again.';
  if (c === 'prompt_too_large') return ar ? 'المحتوى كبير جداً. جرّب عدداً أقل من الصور.' : 'Too much at once. Try fewer photos.';
  if (AI_GONE.has(c)) return ar ? 'المساعد الذكي غير متاح الآن.' : 'The AI assistant is not available here.';
  return ar ? 'حدث خطأ في الاتصال. جرّب مرة أخرى.' : 'Something went wrong. Please try again.';
}

// ---------------------------------------------------------------- menu as text

const ALLERGEN_IDS: AllergenId[] = ['gluten', 'dairy', 'eggs', 'nuts', 'peanuts', 'fish', 'shellfish', 'soy', 'sesame', 'mustard', 'celery', 'sulphites'];
const FACT_BADGES: BadgeId[] = ['spicy', 'vegetarian', 'vegan', 'glutenFree'];
const ICON_IDS = Object.keys(FOOD_ICONS);

const clean = (s: string) => s.replace(/\s+/g, ' ').replace(/[|[\]]/g, ' ').trim();

/** One line per dish guests can see: what the assistant may recommend. */
export function menuText(d: MenuData): string {
  const lines: string[] = [];
  for (const m of d.menus.filter((x) => !x.hidden)) {
    lines.push(`## ${clean(m.name.ar)} / ${clean(m.name.en)}${m.description.ar ? ` — ${clean(m.description.ar)}` : ''}`);
    for (const cid of m.categoryIds) {
      const c = d.categories.find((x) => x.id === cid && !x.hidden);
      if (!c) continue;
      const items = d.items.filter((i) => i.categoryId === c.id && !i.hidden);
      if (!items.length) continue;
      lines.push(`### ${clean(c.name.ar)} / ${clean(c.name.en)}`);
      for (const i of items) {
        const extra = [
          i.allergens.length ? `allergens: ${i.allergens.join(',')}` : 'allergens: none listed',
          i.badges.length ? `tags: ${i.badges.join(',')}` : '',
          i.calories ? `${i.calories} kcal` : '',
          i.soldOut ? 'SOLD OUT' : '',
        ].filter(Boolean);
        lines.push(`[[${i.id}]] ${clean(i.name.ar)} / ${clean(i.name.en)} | ${i.price} | ${clean(i.description.ar || i.description.en).slice(0, 160)} | ${extra.join(' | ')}`);
      }
    }
  }
  return lines.join('\n');
}

const WEEKDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function baristaRules(d: MenuData, lang: Lang, now = new Date()): string {
  const s = d.settings;
  const name = `${s.name.ar} / ${s.name.en}`;
  const time = `${WEEKDAYS_EN[now.getDay()]} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return `You are the friendly in-café assistant of ${name}. A guest is reading the menu on an iPad or their phone and asks you for help choosing.

How to answer:
- Answer in ${lang === 'ar' ? 'Arabic — warm, simple and short, Gulf-friendly wording' : 'English — warm, simple and short'}; if the guest writes in the other language, answer in theirs.
- Keep it short: one to three sentences, then at most three suggestions.
- To suggest a dish, put its id in double square brackets on its own line, exactly as in the menu, e.g. [[i-12]]. The app shows it as a card with photo, price and an add button, so don't repeat its price or full description.
- Suggest only dishes from the MENU below. Never invent dishes, prices, ingredients or offers. Never suggest a dish marked SOLD OUT.
- Prices are in ${s.currency.en || s.currency.ar}${s.pricesIncludeVat ? ' and include VAT' : ''}.
- Allergies: rely only on the allergens listed for each dish, and always add that guests with a serious allergy should confirm with the staff.
- You can't take payment, change orders already sent, or promise waiting times or discounts. For anything about the bill or a complaint, ask them to call a staff member.
- If asked something unrelated to the café, answer in one line and bring it back to the menu.
- It is now ${time}. A menu's description may say when it is served.

MENU (id | Arabic / English | price | description | details):
${menuText(d)}`;
}

/** Text with [[item-id]] markers split into words and dish cards. */
export function splitReply(text: string, d: MenuData): ({ kind: 'text'; text: string } | { kind: 'item'; item: Item })[] {
  const out: ({ kind: 'text'; text: string } | { kind: 'item'; item: Item })[] = [];
  const re = /\[\[\s*([A-Za-z0-9_-]{1,40})\s*\]\]/g;
  let last = 0;
  const seen = new Set<string>();
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const before = text.slice(last, m.index);
    if (before.trim()) out.push({ kind: 'text', text: before.trim() });
    const item = d.items.find((i) => i.id === m![1] && !i.hidden);
    if (item && !seen.has(item.id)) {
      out.push({ kind: 'item', item });
      seen.add(item.id);
    }
    last = m.index + m[0].length;
  }
  // Hide a half-written marker while the answer streams in.
  const rest = text.slice(last).replace(/\[\[[^\]]*$/, '').trim();
  if (rest) out.push({ kind: 'text', text: rest });
  return out;
}

// ---------------------------------------------------------------- owner tools

export interface Proposal {
  key: string;
  /** Existing dish this would change; absent for a new dish. */
  itemId?: string;
  name: L;
  description: L;
  price: number;
  /** Existing category id, or "new:<key>" for one of `newCategories`. */
  categoryId: string;
  allergens: AllergenId[];
  badges: BadgeId[];
  icon?: string;
  include: boolean;
}

export interface NewCategory {
  key: string;
  name: L;
  /** Existing menu id, or "new:<key>". */
  menuId: string;
  icon?: string;
}
export interface NewMenu {
  key: string;
  name: L;
}

const STYLE = `Writing style for every name and description:
- Arabic: clear Modern Standard Arabic with café words familiar in the UAE and the Gulf (ريوق، كرك، شاي حليب, etc.). Neat and specific: "برجر لحم" or "برجر دجاج", never just "برجر"; "عصير برتقال طازج" rather than "برتقال".
- English: natural café English; descriptions in sentence case.
- Names: short (1–5 words), no prices, no emoji, no ALL CAPS.
- Descriptions: one sentence, 8–22 words, naming the main ingredients and how it is made or served. Appetising but honest: no claims that are not visible or standard for that dish (no "organic", "wagyu", "imported", "best in town").
- Keep Arabic and English saying the same thing.`;

const L_OK = (v: unknown): L => {
  const o = (v ?? {}) as { ar?: unknown; en?: unknown };
  return { ar: String(o.ar ?? '').trim().slice(0, 200), en: String(o.en ?? '').trim().slice(0, 200) };
};
const pick = <T extends string>(v: unknown, allowed: readonly T[]): T[] =>
  Array.isArray(v) ? [...new Set(v.map(String).filter((x): x is T => (allowed as readonly string[]).includes(x)))] : [];
const iconOk = (v: unknown) => (typeof v === 'string' && ICON_IDS.includes(v) ? v : undefined);

function structure(d: MenuData) {
  const menus = d.menus.map((m) => `- menu ${m.id}: ${m.name.ar} / ${m.name.en} → categories: ${m.categoryIds.join(', ')}`).join('\n');
  const cats = d.categories.map((c) => `- ${c.id}: ${c.name.ar} / ${c.name.en}`).join('\n');
  return `Menus:\n${menus}\nCategories:\n${cats}`;
}

/** Polish one dish: names, description, allergens, labels. */
export async function improveItem(sample: SampleFn, d: MenuData, item: Item, signal?: AbortSignal): Promise<Proposal> {
  const cat = d.categories.find((c) => c.id === item.categoryId);
  const prompt = `You help the owner of a café (${d.settings.name.en || d.settings.name.ar}) write their menu.
Rewrite this menu item so it reads beautifully in both Arabic and English, and list its likely allergens.

Item now:
- category: ${cat ? `${cat.name.ar} / ${cat.name.en}` : 'unknown'}
- name: ${item.name.ar || '-'} / ${item.name.en || '-'}
- description: ${item.description.ar || '-'} / ${item.description.en || '-'}
- price: ${item.price} ${d.settings.currency.en}
- allergens now: ${item.allergens.join(', ') || 'none'}
- labels now: ${item.badges.join(', ') || 'none'}

${STYLE}
- Keep the dish the same dish: improve wording, don't change what it is. If the owner's text mentions an ingredient, keep it.
- allergens: from ${ALLERGEN_IDS.join(', ')} — those this dish normally contains in a café recipe (bread → gluten; milk, cheese, butter, cream → dairy; mayonnaise → eggs; tahini → sesame; pesto → nuts).
- labels: only facts from ${FACT_BADGES.join(', ')} (e.g. vegetarian when there is no meat or fish). Leave out anything uncertain.
- icon: the closest of ${ICON_IDS.join(', ')}.

Reply with only JSON:
{"name":{"ar":"","en":""},"description":{"ar":"","en":""},"allergens":[],"badges":[],"icon":""}`;
  const r = await sample.json<Record<string, unknown>>(prompt, { modelTier: 'default', signal, cache: false });
  const name = L_OK(r?.name);
  const description = L_OK(r?.description);
  const keepBadges = item.badges.filter((b) => !FACT_BADGES.includes(b));
  return {
    key: item.id,
    itemId: item.id,
    name: { ar: name.ar || item.name.ar, en: name.en || item.name.en },
    description: { ar: description.ar || item.description.ar, en: description.en || item.description.en },
    price: item.price,
    categoryId: item.categoryId,
    allergens: pick(r?.allergens, ALLERGEN_IDS),
    badges: [...new Set([...keepBadges, ...pick(r?.badges, FACT_BADGES)])],
    icon: iconOk(r?.icon) ?? item.icon,
    include: true,
  };
}

/** Polish many dishes in one call (missing English, empty descriptions, rough names). */
export async function improveMany(sample: SampleFn, d: MenuData, items: Item[], signal?: AbortSignal): Promise<Proposal[]> {
  const list = items
    .map((i) => {
      const c = d.categories.find((x) => x.id === i.categoryId);
      return `- id ${i.id} | category: ${c?.name.ar ?? ''} / ${c?.name.en ?? ''} | name: ${i.name.ar || '-'} / ${i.name.en || '-'} | description: ${i.description.ar || '-'} / ${i.description.en || '-'} | allergens now: ${i.allergens.join(',') || 'none'}`;
    })
    .join('\n');
  const prompt = `You help the owner of a café (${d.settings.name.en || d.settings.name.ar}) polish their menu. For every item below, write a beautiful Arabic and English name and description, and list its likely allergens.

${STYLE}
- Keep each dish the same dish: improve wording only, and keep any ingredient the owner mentioned.
- allergens: from ${ALLERGEN_IDS.join(', ')}, those the dish normally contains in a café recipe.
- labels: only facts from ${FACT_BADGES.join(', ')}; leave out anything uncertain.
- icon: the closest of ${ICON_IDS.join(', ')}.

Items:
${list}

Reply with only a JSON array, one object per item, same ids:
[{"id":"","name":{"ar":"","en":""},"description":{"ar":"","en":""},"allergens":[],"badges":[],"icon":""}]`;
  const r = await sample.json<unknown>(prompt, { modelTier: 'default', signal, cache: false });
  const rows = Array.isArray(r) ? r : [];
  const out: Proposal[] = [];
  for (const row of rows as Record<string, unknown>[]) {
    const item = items.find((i) => i.id === String(row?.id));
    if (!item) continue;
    const name = L_OK(row.name);
    const description = L_OK(row.description);
    out.push({
      key: item.id,
      itemId: item.id,
      name: { ar: name.ar || item.name.ar, en: name.en || item.name.en },
      description: { ar: description.ar || item.description.ar, en: description.en || item.description.en },
      price: item.price,
      categoryId: item.categoryId,
      allergens: pick(row.allergens, ALLERGEN_IDS),
      badges: [...new Set([...item.badges.filter((b) => !FACT_BADGES.includes(b)), ...pick(row.badges, FACT_BADGES)])],
      icon: iconOk(row.icon) ?? item.icon,
      include: true,
    });
  }
  return out;
}

/** Read photos of a printed or handwritten menu into dishes, sorted into categories. */
export async function readMenuPhotos(
  sample: SampleFn,
  d: MenuData,
  photos: Blob[],
  signal?: AbortSignal,
  onText?: (t: string) => void,
): Promise<{ items: Proposal[]; newCategories: NewCategory[]; newMenus: NewMenu[]; unreadable: string[] }> {
  const prompt = `These ${photos.length} photo(s) show the current menu of a café in the UAE (${d.settings.name.en || d.settings.name.ar}), with prices in ${d.settings.currency.en}. Turn it into a clean digital menu.

1. Read EVERY item and its price. If an item has several sizes or prices, use the smallest as price and mention the other sizes with their prices at the end of the description (e.g. "كبير 22 د.إ" / "Large AED 22"). Skip headings, phone numbers and decorations.
2. Sort each item into the right category. Use the existing categories below when one fits. Typical sorting: egg dishes (شكشوكة، أومليت، بيض) → breakfast eggs; Emirati breakfast (بلاليط، رقاق، جباب، خمير، باجلا) → Emirati breakfast; sandwiches and wraps → sandwiches; burgers → burgers; hot coffee and iced coffee apart; karak and tea → tea; fresh juices → juices; mojitos → mojitos; milkshakes → milkshakes; cakes and sweets → desserts. When nothing fits, create a new category (and say which menu it belongs to; create a new menu only if none fits).
3. Write a neat name and a one-sentence description in Arabic and English for each item, even when the photo only shows a short name. Describe the usual recipe for that dish in a UAE café; don't invent special claims.
4. allergens from ${ALLERGEN_IDS.join(', ')}; labels only facts from ${FACT_BADGES.join(', ')}; icon the closest of ${ICON_IDS.join(', ')}.

${STYLE}

Existing structure:
${structure(d)}

Reply with only JSON:
{"items":[{"name":{"ar":"","en":""},"description":{"ar":"","en":""},"price":0,"category":"<existing category id, or new:<key>>","allergens":[],"badges":[],"icon":""}],
 "newCategories":[{"key":"","name":{"ar":"","en":""},"menu":"<existing menu id, or new:<key>>","icon":""}],
 "newMenus":[{"key":"","name":{"ar":"","en":""}}],
 "unreadable":["short note on anything you could not read"]}`;
  const r = await sample.json<Record<string, unknown>>(prompt, {
    modelTier: 'default',
    images: photos,
    signal,
    cache: false,
    onText: onText ? ({ text }) => onText(text) : undefined,
  });
  const catIds = new Set(d.categories.map((c) => c.id));
  const menuIds = new Set(d.menus.map((m) => m.id));
  const newMenus: NewMenu[] = (Array.isArray(r?.newMenus) ? r.newMenus : [])
    .map((m: Record<string, unknown>) => ({ key: String(m?.key ?? '').trim(), name: L_OK(m?.name) }))
    .filter((m: NewMenu) => m.key && (m.name.ar || m.name.en));
  const menuKeys = new Set(newMenus.map((m) => `new:${m.key}`));
  const newCategories: NewCategory[] = (Array.isArray(r?.newCategories) ? r.newCategories : [])
    .map((c: Record<string, unknown>) => {
      const menu = String(c?.menu ?? '');
      return {
        key: String(c?.key ?? '').trim(),
        name: L_OK(c?.name),
        menuId: menuIds.has(menu) || menuKeys.has(menu) ? menu : d.menus[0]?.id ?? '',
        icon: iconOk(c?.icon),
      };
    })
    .filter((c: NewCategory) => c.key && (c.name.ar || c.name.en));
  const catKeys = new Set(newCategories.map((c) => `new:${c.key}`));
  const fallbackCat = d.categories[0]?.id ?? '';
  const items: Proposal[] = (Array.isArray(r?.items) ? r.items : [])
    .map((x: Record<string, unknown>, n: number) => {
      const category = String(x?.category ?? '');
      return {
        key: `p${n}`,
        name: L_OK(x?.name),
        description: L_OK(x?.description),
        price: Math.max(0, Math.round((Number(x?.price) || 0) * 100) / 100),
        categoryId: catIds.has(category) || catKeys.has(category) ? category : fallbackCat,
        allergens: pick(x?.allergens, ALLERGEN_IDS),
        badges: pick(x?.badges, FACT_BADGES),
        icon: iconOk(x?.icon),
        include: true,
      };
    })
    .filter((p: Proposal) => p.name.ar || p.name.en);
  // A dish already on the menu (same name) is updated rather than added twice.
  const byName = new Map<string, string>();
  for (const i of d.items) {
    if (i.name.ar.trim()) byName.set(`ar:${norm(i.name.ar)}`, i.id);
    if (i.name.en.trim()) byName.set(`en:${norm(i.name.en)}`, i.id);
  }
  const matched = new Set<string>();
  for (const p of items) {
    const id = (p.name.ar && byName.get(`ar:${norm(p.name.ar)}`)) || (p.name.en && byName.get(`en:${norm(p.name.en)}`)) || undefined;
    if (id && !matched.has(id)) {
      p.itemId = id;
      matched.add(id);
    }
  }
  const unreadable = (Array.isArray(r?.unreadable) ? r.unreadable : []).map(String).filter(Boolean).slice(0, 10);
  return { items, newCategories, newMenus, unreadable };
}

/** Put accepted proposals into the menu. New categories and menus are created as needed. */
export function applyProposals(draft: MenuData, items: Proposal[], newCategories: NewCategory[] = [], newMenus: NewMenu[] = [], mkId: () => string): number {
  const used = items.filter((p) => p.include);
  const neededCats = new Set(used.map((p) => p.categoryId).filter((c) => c.startsWith('new:')));
  const catMap = new Map<string, string>();
  const menuMap = new Map<string, string>();
  for (const key of neededCats) {
    const nc = newCategories.find((c) => `new:${c.key}` === key);
    if (!nc) continue;
    let menuId = nc.menuId;
    if (menuId.startsWith('new:')) {
      if (!menuMap.has(menuId)) {
        const nm = newMenus.find((m) => `new:${m.key}` === menuId);
        const id = `m-${mkId()}`;
        draft.menus.push({ id, name: nm?.name ?? nc.name, description: { ar: '', en: '' }, categoryIds: [] });
        menuMap.set(menuId, id);
      }
      menuId = menuMap.get(menuId)!;
    }
    const id = `c-${mkId()}`;
    draft.categories.push({ id, name: nc.name, description: { ar: '', en: '' }, icon: nc.icon });
    const menu = draft.menus.find((m) => m.id === menuId) ?? draft.menus[0];
    menu?.categoryIds.push(id);
    catMap.set(key, id);
  }
  let n = 0;
  for (const p of used) {
    const categoryId = catMap.get(p.categoryId) ?? p.categoryId;
    if (!draft.categories.some((c) => c.id === categoryId)) continue;
    const existing = p.itemId ? draft.items.find((i) => i.id === p.itemId) : undefined;
    if (existing) {
      existing.name = p.name;
      existing.description = p.description;
      existing.price = p.price;
      existing.categoryId = categoryId;
      existing.allergens = p.allergens;
      existing.badges = p.badges;
      if (p.icon) existing.icon = p.icon;
    } else {
      draft.items.push({
        id: `i-${mkId()}`,
        categoryId,
        name: p.name,
        description: p.description,
        price: p.price,
        allergens: p.allergens,
        badges: p.badges,
        icon: p.icon,
        modifierGroupIds: [],
      });
    }
    n++;
  }
  return n;
}

export const label = (v: L, lang: Lang) => tx(v, lang);
