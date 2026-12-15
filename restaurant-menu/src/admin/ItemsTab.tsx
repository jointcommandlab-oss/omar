import { useMemo, useState } from 'react';
import { Copy, EyeOff, Pencil, Plus, Search, Star } from 'lucide-react';
import type { Item } from '../types';
import { copy, useData } from '../lib/store';
import { useA, useLang } from '../lib/i18n';
import { money, norm, uid } from '../lib/format';
import { dishPhoto } from '../lib/image';
import { ALLERGENS, BADGES, FOOD_ICONS } from '../lib/icons';
import { Confirm, Photo } from '../components/ui';
import { btnGhost, btnPrimary, Card, DeleteButton, Field, ImageInput, inputCls, MoveButtons, NumberInput, Panel, TextPair, Toggle } from './fields';

function blankItem(categoryId: string): Item {
  return {
    id: uid('i'),
    categoryId,
    name: { ar: '', en: '' },
    description: { ar: '', en: '' },
    price: 0,
    allergens: [],
    badges: [],
    modifierGroupIds: [],
  };
}

function ItemForm({ initial, isNew, onClose }: { initial: Item; isNew: boolean; onClose: () => void }) {
  const { data, update } = useData();
  const a = useA();
  const { tl } = useLang();
  const [it, setIt] = useState<Item>(initial);
  const [ask, setAsk] = useState(false);
  const set = <K extends keyof Item>(k: K, v: Item[K]) => setIt((x) => ({ ...x, [k]: v }));
  const toggleIn = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const valid = (it.name.ar.trim() || it.name.en.trim()) && it.categoryId;

  const save = () => {
    if (!valid) return;
    update((d) => {
      const i = d.items.findIndex((x) => x.id === it.id);
      if (i >= 0) d.items[i] = it;
      else d.items.push(it);
    });
    onClose();
  };

  return (
    <Panel
      title={isNew ? a('صنف جديد', 'New dish') : a('تعديل الصنف', 'Edit dish')}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btnPrimary} onClick={save} disabled={!valid}>
            {a('حفظ', 'Save')}
          </button>
          <button type="button" className={btnGhost} onClick={onClose}>
            {a('إلغاء', 'Cancel')}
          </button>
          {!isNew && (
            <span className="ms-auto">
              <DeleteButton onClick={() => setAsk(true)} />
            </span>
          )}
        </>
      }
    >
      <Card>
        <ImageInput
          label={a('صورة الطبق', 'Dish photo')}
          value={it.image}
          onFile={async (f) => {
            const p = await dishPhoto(f);
            setIt((x) => ({ ...x, ...p }));
          }}
          onClear={() => setIt((x) => ({ ...x, image: undefined, thumb: undefined }))}
          hint={a('صورة أفقية واضحة تعطي أفضل شكل. تُصغَّر تلقائياً.', 'A clear landscape photo looks best. It is resized for you.')}
        />
        {!it.image && (
          <Field label={a('أيقونة بديلة حتى تضيف صورة', 'Icon until you add a photo')}>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(FOOD_ICONS).map(([name, Icon]) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => set('icon', name)}
                  aria-label={name}
                  aria-pressed={it.icon === name}
                  className={`grid h-11 w-11 place-items-center rounded-xl border ${it.icon === name ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-white'}`}
                >
                  <Icon size={20} strokeWidth={1.5} />
                </button>
              ))}
            </div>
          </Field>
        )}
      </Card>
      <Card>
        <TextPair label={a('اسم الطبق', 'Name')} value={it.name} onChange={(v) => set('name', v)} required />
        <TextPair label={a('الوصف', 'Description')} value={it.description} onChange={(v) => set('description', v)} multiline />
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={a('السعر', 'Price')}>
            <NumberInput value={it.price} onChange={(v) => set('price', v ?? 0)} step={0.5} suffix={tl(data.settings.currency)} />
          </Field>
          <Field label={a('القسم', 'Category')}>
            <select className={inputCls} value={it.categoryId} onChange={(e) => set('categoryId', e.target.value)}>
              {data.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {tl(c.name)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={a('السعرات الحرارية', 'Calories')}>
            <NumberInput value={it.calories} onChange={(v) => set('calories', v)} suffix="kcal" />
          </Field>
        </div>
      </Card>
      <Card title={a('الحالة', 'Status')}>
        <Toggle label={a('نفدت الكمية', 'Sold out')} hint={a('يظهر للزبائن لكن لا يمكن طلبه', 'Still shown, but cannot be ordered')} checked={!!it.soldOut} onChange={(v) => set('soldOut', v)} />
        <Toggle label={a('مخفي من المنيو', 'Hidden from the menu')} checked={!!it.hidden} onChange={(v) => set('hidden', v)} />
        <Toggle label={a('مميّز في الصفحة الرئيسية', 'Featured on the home screen')} checked={!!it.featured} onChange={(v) => set('featured', v)} />
      </Card>
      <Card title={a('شارات', 'Labels')}>
        <div className="flex flex-wrap gap-2">
          {BADGES.map((b) => {
            const on = it.badges.includes(b.id);
            return (
              <button
                key={b.id}
                type="button"
                aria-pressed={on}
                onClick={() => set('badges', toggleIn(it.badges, b.id))}
                className={`flex h-11 items-center gap-2 rounded-full border px-4 text-[15px] ${on ? 'border-brand bg-brand text-brand-ink' : 'border-line bg-white'}`}
              >
                <b.Icon size={16} />
                {tl(b.name)}
              </button>
            );
          })}
        </div>
      </Card>
      <Card title={a('مسببات الحساسية', 'Allergens')}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {ALLERGENS.map((al) => {
            const on = it.allergens.includes(al.id);
            return (
              <button
                key={al.id}
                type="button"
                aria-pressed={on}
                onClick={() => set('allergens', toggleIn(it.allergens, al.id))}
                className={`flex h-12 items-center gap-2 rounded-xl border px-3 text-[15px] ${on ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-white'}`}
              >
                <al.Icon size={17} />
                {tl(al.name)}
              </button>
            );
          })}
        </div>
      </Card>
      <Card title={a('الإضافات والخيارات', 'Add-ons & choices')}>
        {data.modifierGroups.length === 0 ? (
          <p className="text-muted">{a('أنشئ مجموعات الإضافات من تبويب "الإضافات" أولاً.', 'Create add-on groups in the "Add-ons" tab first.')}</p>
        ) : (
          <div className="space-y-2">
            {data.modifierGroups.map((g) => {
              const on = it.modifierGroupIds.includes(g.id);
              return (
                <label key={g.id} className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border border-line px-3">
                  <input type="checkbox" className="h-5 w-5 accent-[var(--brand)]" checked={on} onChange={() => set('modifierGroupIds', toggleIn(it.modifierGroupIds, g.id))} />
                  <span className="flex-1">
                    {tl(g.name)}
                    <span className="ms-2 text-[13px] text-muted">{g.options.map((o) => tl(o.name)).join('، ')}</span>
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </Card>
      {ask && (
        <Confirm
          text={a('حذف هذا الصنف نهائياً؟', 'Delete this dish?')}
          onNo={() => setAsk(false)}
          onYes={() => {
            update((d) => {
              d.items = d.items.filter((x) => x.id !== it.id);
            });
            onClose();
          }}
        />
      )}
    </Panel>
  );
}

export default function ItemsTab() {
  const { data, update } = useData();
  const a = useA();
  const { tl, lang } = useLang();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [edit, setEdit] = useState<{ item: Item; isNew: boolean } | null>(null);

  // Categories in menu order, then any that no menu uses.
  const orderedCats = useMemo(() => {
    const ids = [...new Set([...data.menus.flatMap((m) => m.categoryIds), ...data.categories.map((c) => c.id)])];
    return ids.map((id) => data.categories.find((c) => c.id === id)).filter((c) => !!c);
  }, [data.menus, data.categories]);

  const n = norm(q);
  const groups = orderedCats
    .filter((c) => !cat || c.id === cat)
    .map((c) => ({ cat: c, items: data.items.filter((i) => i.categoryId === c.id && (!n || norm(`${i.name.ar} ${i.name.en}`).includes(n))) }))
    .filter((g) => g.items.length > 0 || (!!cat && !n));

  const moveItem = (id: string, dir: -1 | 1) =>
    update((d) => {
      const it = d.items.find((x) => x.id === id);
      if (!it) return;
      const same = d.items.map((x, idx) => ({ x, idx })).filter((o) => o.x.categoryId === it.categoryId);
      const pos = same.findIndex((o) => o.x.id === id);
      const other = same[pos + dir];
      if (!other) return;
      const i = same[pos].idx;
      [d.items[i], d.items[other.idx]] = [d.items[other.idx], d.items[i]];
    });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex h-12 min-w-[200px] flex-1 items-center gap-2 rounded-full border border-line bg-white px-4 focus-within:border-brand">
          <Search size={18} className="text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={a('ابحث عن صنف', 'Find a dish')} className="h-full flex-1 bg-transparent outline-none" />
        </label>
        <select className="h-12 max-w-[50%] rounded-full border border-line bg-white px-4 text-[16px] outline-none focus:border-brand" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">{a('كل الأقسام', 'All categories')}</option>
          {orderedCats.map((c) => (
            <option key={c.id} value={c.id}>
              {tl(c.name)}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={`${btnPrimary} flex items-center gap-2`}
          disabled={data.categories.length === 0}
          onClick={() => setEdit({ item: blankItem(cat || orderedCats[0]?.id || ''), isNew: true })}
        >
          <Plus size={18} />
          {a('إضافة صنف', 'Add dish')}
        </button>
      </div>
      {data.categories.length === 0 && <p className="text-muted">{a('أضف قسماً أولاً من تبويب "الأقسام".', 'Add a category first in the "Categories" tab.')}</p>}

      {groups.map(({ cat: c, items }) => (
        <section key={c.id} className="overflow-hidden rounded-3xl border border-line bg-white shadow-card">
          <h2 className="flex items-center justify-between border-b border-line bg-[#faf9f6] px-5 py-3 text-[16px] font-semibold">
            {tl(c.name)}
            <span className="text-[13px] font-normal text-muted">{items.length}</span>
          </h2>
          <ul className="divide-y divide-line">
            {items.map((i, idx) => (
              <li key={i.id} className={`flex items-center gap-3 px-3 py-2.5 sm:px-4 ${i.hidden ? 'opacity-55' : ''}`}>
                <span className="h-14 w-14 shrink-0 overflow-hidden rounded-xl">
                  <Photo src={i.thumb || i.image} icon={i.icon} alt="" iconSize={22} />
                </span>
                <button type="button" onClick={() => setEdit({ item: i, isNew: false })} className="min-w-0 flex-1 text-start">
                  <span className="flex items-center gap-1.5 truncate text-[16px] font-medium">
                    {i.featured && <Star size={14} className="shrink-0 fill-current text-[#c8961a]" />}
                    {i.hidden && <EyeOff size={14} className="shrink-0" />}
                    <span className="truncate">{tl(i.name) || a('بدون اسم', 'Untitled')}</span>
                  </span>
                  <span className="block truncate text-[14px] text-muted tabular-nums">
                    {money(i.price, data.settings, lang)}
                    {i.soldOut && <span className="ms-2 rounded-full bg-[#fbe0dc] px-2 text-[12px] text-[#9b2a1c]">{a('نفد', 'Sold out')}</span>}
                  </span>
                </button>
                <label className="hidden items-center gap-2 text-[13px] text-muted sm:flex">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-[var(--brand)]"
                    checked={!i.soldOut}
                    onChange={(e) =>
                      update((d) => {
                        const x = d.items.find((y) => y.id === i.id);
                        if (x) x.soldOut = !e.target.checked;
                      })
                    }
                  />
                  {a('متوفر', 'Available')}
                </label>
                <MoveButtons first={idx === 0} last={idx === items.length - 1} onUp={() => moveItem(i.id, -1)} onDown={() => moveItem(i.id, 1)} />
                <button
                  type="button"
                  aria-label={a('نسخ', 'Duplicate')}
                  className="grid h-10 w-10 place-items-center rounded-full"
                  onClick={() =>
                    update((d) => {
                      const at = d.items.findIndex((x) => x.id === i.id);
                      const c2 = { ...copy(i), id: uid('i') };
                      c2.name = { ar: `${i.name.ar} (${a('نسخة', 'copy')})`, en: i.name.en ? `${i.name.en} (copy)` : '' };
                      d.items.splice(at + 1, 0, c2);
                    })
                  }
                >
                  <Copy size={17} />
                </button>
                <button type="button" aria-label={a('تعديل', 'Edit')} className="grid h-10 w-10 place-items-center rounded-full bg-brand-soft text-brand" onClick={() => setEdit({ item: i, isNew: false })}>
                  <Pencil size={17} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {groups.length === 0 && data.categories.length > 0 && <p className="py-10 text-center text-muted">{a('لا توجد أصناف', 'No dishes')}</p>}
      {edit && <ItemForm key={edit.item.id} initial={edit.item} isNew={edit.isNew} onClose={() => setEdit(null)} />}
    </div>
  );
}
