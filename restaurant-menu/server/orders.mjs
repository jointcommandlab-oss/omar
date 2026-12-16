// Pricing and checking a guest's order. No files, no network: the server calls these, and
// the tests compare them with the page's own sums.

/** Money as whole fils (1 dirham = 100): sums of whole numbers never drift. */
export const minor = (n) => Math.round(Number(n) * 100);

const text = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const name = (l) => ({ ar: text(l?.ar, 120), en: text(l?.en, 120) });

/**
 * Price an order from the published menu. The guest's page sends dish ids, quantities and
 * choices; names and prices are taken from the menu here, never from the request.
 * Returns { lines, note, subtotal, service, vat, vatIncluded, total } in fils, or { error, detail }.
 */
export function priceOrder(menu, input) {
  const bad = (error, detail) => ({ error, detail });
  if (!menu || !Array.isArray(menu.items)) return bad('no_menu');
  if (menu.settings?.orderMode === 'browse') return bad('ordering_off');
  if (!input || typeof input !== 'object' || !Array.isArray(input.lines)) return bad('bad_order');
  if (input.lines.length < 1 || input.lines.length > 60) return bad('bad_order', 'lines');

  const hiddenCats = new Set((menu.categories ?? []).filter((c) => c.hidden).map((c) => c.id));
  const groups = new Map((menu.modifierGroups ?? []).map((g) => [g.id, g]));
  const lines = [];
  let subtotal = 0;
  for (const raw of input.lines) {
    if (!raw || typeof raw !== 'object') return bad('bad_order', 'line');
    const item = menu.items.find((i) => i.id === raw.itemId);
    if (!item || item.hidden || hiddenCats.has(item.categoryId)) return bad('unavailable', String(raw.itemId ?? ''));
    if (item.soldOut) return bad('sold_out', item.id);
    const qty = Number(raw.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 50) return bad('bad_order', 'qty');

    const chosen = raw.choices && typeof raw.choices === 'object' && !Array.isArray(raw.choices) ? raw.choices : {};
    for (const gid of Object.keys(chosen)) if (!item.modifierGroupIds?.includes(gid)) return bad('bad_choice', gid);
    const options = [];
    let unit = minor(item.price);
    for (const gid of item.modifierGroupIds ?? []) {
      const g = groups.get(gid);
      if (!g) continue;
      const picked = Array.isArray(chosen[gid]) ? [...new Set(chosen[gid].map(String))] : [];
      // The same rule the dish page applies: enough picked, not too many.
      if (picked.length < (g.min || 0) || (g.max > 0 && picked.length > g.max)) return bad('bad_choice', gid);
      for (const oid of picked) {
        const o = g.options?.find((x) => x.id === oid);
        if (!o) return bad('bad_choice', oid);
        if (o.soldOut) return bad('sold_out', oid);
        unit += minor(o.price);
        options.push({ name: name(o.name), price: minor(o.price) });
      }
    }
    if (unit < 0) return bad('bad_order', 'price');
    subtotal += unit * qty;
    lines.push({ itemId: item.id, name: name(item.name), qty, unit, options, note: text(raw.note, 200) });
  }

  const s = menu.settings ?? {};
  const service = Math.round((subtotal * (Number(s.serviceFeePct) || 0)) / 100);
  const base = subtotal + service;
  const rate = (Number(s.vatPct) || 0) / 100;
  const vatIncluded = !!s.pricesIncludeVat;
  const vat = vatIncluded ? Math.round(base - base / (1 + rate)) : Math.round(base * rate);
  const total = vatIncluded ? base : base + vat;
  return { lines, note: text(input.note, 300), subtotal, service, vat, vatIncluded, total };
}

/** What an order may become next. Paid is not a step here: an order is paid when its table's bill is. */
export const NEXT = {
  new: ['preparing', 'cancelled'],
  preparing: ['served', 'cancelled'],
  served: ['preparing'],
  cancelled: [],
};
