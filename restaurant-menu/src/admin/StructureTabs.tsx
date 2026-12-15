import { useMemo, useState } from 'react';
import { EyeOff, Pencil, Plus, X } from 'lucide-react';
import type { Category, MenuType } from '../types';
import { useData } from '../lib/store';
import { useA, useLang } from '../lib/i18n';
import { uid } from '../lib/format';
import { resizeImage } from '../lib/image';
import { FOOD_ICONS } from '../lib/icons';
import { Confirm, Photo } from '../components/ui';
import { btnGhost, btnPrimary, Card, DeleteButton, Field, ImageInput, inputCls, move, MoveButtons, Panel, TextPair, Toggle } from './fields';

function CategoryForm({ initial, isNew, onClose }: { initial: Category; isNew: boolean; onClose: () => void }) {
  const { data, update, savePhoto } = useData();
  const a = useA();
  const { tl } = useLang();
  const [c, setC] = useState(initial);
  const [inMenus, setInMenus] = useState<string[]>(() => data.menus.filter((m) => m.categoryIds.includes(initial.id)).map((m) => m.id));
  const [ask, setAsk] = useState(false);
  const itemCount = data.items.filter((i) => i.categoryId === c.id).length;
  const valid = c.name.ar.trim() || c.name.en.trim();

  const save = () => {
    update((d) => {
      const i = d.categories.findIndex((x) => x.id === c.id);
      if (i >= 0) d.categories[i] = c;
      else d.categories.push(c);
      for (const m of d.menus) {
        const has = m.categoryIds.includes(c.id);
        if (inMenus.includes(m.id) && !has) m.categoryIds.push(c.id);
        if (!inMenus.includes(m.id) && has) m.categoryIds = m.categoryIds.filter((x) => x !== c.id);
      }
    });
    onClose();
  };

  return (
    <Panel
      title={isNew ? a('قسم جديد', 'New category') : a('تعديل القسم', 'Edit category')}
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
        <TextPair label={a('اسم القسم', 'Name')} value={c.name} onChange={(v) => setC({ ...c, name: v })} required />
        <TextPair label={a('وصف قصير (اختياري)', 'Short description (optional)')} value={c.description} onChange={(v) => setC({ ...c, description: v })} />
        <Toggle label={a('مخفي', 'Hidden')} checked={!!c.hidden} onChange={(v) => setC({ ...c, hidden: v })} />
      </Card>
      <Card title={a('يظهر في القوائم', 'Shown in menus')}>
        {data.menus.map((m) => (
          <label key={m.id} className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border border-line px-3">
            <input
              type="checkbox"
              className="h-5 w-5 accent-[var(--brand)]"
              checked={inMenus.includes(m.id)}
              onChange={(e) => setInMenus((x) => (e.target.checked ? [...x, m.id] : x.filter((y) => y !== m.id)))}
            />
            {tl(m.name)}
          </label>
        ))}
      </Card>
      <Card>
        <ImageInput
          label={a('صورة القسم (اختياري)', 'Category photo (optional)')}
          hint={a('إذا تركتها فارغة نستخدم صورة أول طبق في القسم.', 'Leave empty to use the first dish photo in the category.')}
          value={c.image}
          onFile={async (f) => {
            const img = await savePhoto(await resizeImage(f, 1200));
            setC((x) => ({ ...x, image: img }));
          }}
          onClear={() => setC((x) => ({ ...x, image: undefined }))}
        />
        {!c.image && (
          <Field label={a('أيقونة', 'Icon')}>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(FOOD_ICONS).map(([name, Icon]) => (
                <button
                  key={name}
                  type="button"
                  aria-label={name}
                  aria-pressed={c.icon === name}
                  onClick={() => setC({ ...c, icon: name })}
                  className={`grid h-11 w-11 place-items-center rounded-xl border ${c.icon === name ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-white'}`}
                >
                  <Icon size={20} strokeWidth={1.5} />
                </button>
              ))}
            </div>
          </Field>
        )}
      </Card>
      {ask &&
        (itemCount > 0 ? (
          <Confirm
            danger={false}
            text={a(`في هذا القسم ${itemCount} صنف. انقلها لقسم آخر أو احذفها أولاً.`, `This category has ${itemCount} dishes. Move or delete them first.`)}
            yes={a('حسناً', 'OK')}
            onYes={() => setAsk(false)}
            onNo={() => setAsk(false)}
          />
        ) : (
          <Confirm
            text={a('حذف هذا القسم؟', 'Delete this category?')}
            onNo={() => setAsk(false)}
            onYes={() => {
              update((d) => {
                d.categories = d.categories.filter((x) => x.id !== c.id);
                d.menus.forEach((m) => (m.categoryIds = m.categoryIds.filter((x) => x !== c.id)));
              });
              onClose();
            }}
          />
        ))}
    </Panel>
  );
}

export function CategoriesTab() {
  const { data } = useData();
  const a = useA();
  const { tl, count } = useLang();
  const [edit, setEdit] = useState<{ c: Category; isNew: boolean } | null>(null);
  const ordered = useMemo(() => {
    const ids = [...new Set([...data.menus.flatMap((m) => m.categoryIds), ...data.categories.map((c) => c.id)])];
    return ids.map((id) => data.categories.find((c) => c.id === id)).filter((c): c is Category => !!c);
  }, [data.menus, data.categories]);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-muted">{a('الأقسام تجمع الأطباق (مثل: السلطات، المشاوي). رتّبها من تبويب "القوائم".', 'Categories group dishes (e.g. Salads, Grills). Order them in the "Menus" tab.')}</p>
        <button
          type="button"
          className={`${btnPrimary} flex shrink-0 items-center gap-2`}
          onClick={() => setEdit({ c: { id: uid('c'), name: { ar: '', en: '' }, description: { ar: '', en: '' }, icon: 'Utensils' }, isNew: true })}
        >
          <Plus size={18} />
          {a('إضافة قسم', 'Add category')}
        </button>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {ordered.map((c) => {
          const menus = data.menus.filter((m) => m.categoryIds.includes(c.id));
          const n = data.items.filter((i) => i.categoryId === c.id).length;
          return (
            <li key={c.id}>
              <button type="button" onClick={() => setEdit({ c, isNew: false })} className={`flex w-full items-center gap-3 rounded-2xl border border-line bg-white p-3 text-start shadow-card ${c.hidden ? 'opacity-55' : ''}`}>
                <span className="h-16 w-16 shrink-0 overflow-hidden rounded-xl">
                  <Photo src={c.image} icon={c.icon} alt="" iconSize={26} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-[16px] font-medium">
                    {c.hidden && <EyeOff size={14} />}
                    {tl(c.name)}
                  </span>
                  <span className="block text-[13px] text-muted">{count(n)}</span>
                  <span className="mt-1 flex flex-wrap gap-1">
                    {menus.length ? (
                      menus.map((m) => (
                        <span key={m.id} className="rounded-full bg-brand-soft px-2 py-0.5 text-[12px] text-brand">
                          {tl(m.name)}
                        </span>
                      ))
                    ) : (
                      <span className="rounded-full bg-[#fff3cd] px-2 py-0.5 text-[12px] text-[#7a5a00]">{a('غير مضاف لأي قائمة', 'Not in any menu')}</span>
                    )}
                  </span>
                </span>
                <Pencil size={17} className="shrink-0 text-muted" />
              </button>
            </li>
          );
        })}
      </ul>
      {edit && <CategoryForm key={edit.c.id} initial={edit.c} isNew={edit.isNew} onClose={() => setEdit(null)} />}
    </div>
  );
}

function MenuForm({ initial, isNew, onClose }: { initial: MenuType; isNew: boolean; onClose: () => void }) {
  const { data, update } = useData();
  const a = useA();
  const { tl } = useLang();
  const [m, setM] = useState(initial);
  const [ask, setAsk] = useState(false);
  const valid = m.name.ar.trim() || m.name.en.trim();
  const free = data.categories.filter((c) => !m.categoryIds.includes(c.id));

  return (
    <Panel
      title={isNew ? a('قائمة جديدة', 'New menu') : a('تعديل القائمة', 'Edit menu')}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className={btnPrimary}
            disabled={!valid}
            onClick={() => {
              update((d) => {
                const i = d.menus.findIndex((x) => x.id === m.id);
                if (i >= 0) d.menus[i] = m;
                else d.menus.push(m);
              });
              onClose();
            }}
          >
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
        <TextPair label={a('اسم القائمة', 'Menu name')} value={m.name} onChange={(v) => setM({ ...m, name: v })} required />
        <TextPair label={a('وصف أو أوقات التقديم', 'Description or serving hours')} value={m.description} onChange={(v) => setM({ ...m, description: v })} />
        <Toggle label={a('مخفية', 'Hidden')} checked={!!m.hidden} onChange={(v) => setM({ ...m, hidden: v })} />
      </Card>
      <Card title={a('الأقسام بالترتيب', 'Categories, in order')}>
        <ul className="divide-y divide-line rounded-2xl border border-line">
          {m.categoryIds.map((id, i) => {
            const c = data.categories.find((x) => x.id === id);
            if (!c) return null;
            return (
              <li key={id} className="flex items-center gap-2 px-3 py-1.5">
                <span className="flex-1 text-[15px]">{tl(c.name)}</span>
                <MoveButtons first={i === 0} last={i === m.categoryIds.length - 1} onUp={() => setM({ ...m, categoryIds: move(m.categoryIds, i, -1) })} onDown={() => setM({ ...m, categoryIds: move(m.categoryIds, i, 1) })} />
                <button type="button" aria-label={a('إزالة', 'Remove')} className="grid h-10 w-10 place-items-center rounded-full text-[#b3261e]" onClick={() => setM({ ...m, categoryIds: m.categoryIds.filter((x) => x !== id) })}>
                  <X size={17} />
                </button>
              </li>
            );
          })}
          {m.categoryIds.length === 0 && <li className="px-3 py-4 text-muted">{a('لا توجد أقسام بعد', 'No categories yet')}</li>}
        </ul>
        {free.length > 0 && (
          <Field label={a('إضافة قسم لهذه القائمة', 'Add a category to this menu')}>
            <select
              className={inputCls}
              value=""
              onChange={(e) => e.target.value && setM({ ...m, categoryIds: [...m.categoryIds, e.target.value] })}
            >
              <option value="">{a('اختر قسماً…', 'Choose…')}</option>
              {free.map((c) => (
                <option key={c.id} value={c.id}>
                  {tl(c.name)}
                </option>
              ))}
            </select>
          </Field>
        )}
      </Card>
      {ask && (
        <Confirm
          text={a('حذف هذه القائمة؟ الأقسام والأطباق تبقى محفوظة.', 'Delete this menu? Its categories and dishes are kept.')}
          onNo={() => setAsk(false)}
          onYes={() => {
            update((d) => {
              d.menus = d.menus.filter((x) => x.id !== m.id);
            });
            onClose();
          }}
        />
      )}
    </Panel>
  );
}

export function MenusTab() {
  const { data, update } = useData();
  const a = useA();
  const { tl } = useLang();
  const [edit, setEdit] = useState<{ m: MenuType; isNew: boolean } | null>(null);
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-muted">{a('القوائم تظهر كتبويبات أعلى المنيو (مثل: الفطور، الغداء، المشروبات).', 'Menus are the tabs at the top (e.g. Breakfast, Lunch, Drinks).')}</p>
        <button
          type="button"
          className={`${btnPrimary} flex shrink-0 items-center gap-2`}
          onClick={() => setEdit({ m: { id: uid('m'), name: { ar: '', en: '' }, description: { ar: '', en: '' }, categoryIds: [] }, isNew: true })}
        >
          <Plus size={18} />
          {a('إضافة قائمة', 'Add menu')}
        </button>
      </div>
      <ul className="space-y-3">
        {data.menus.map((m, i) => (
          <li key={m.id} className={`flex items-center gap-3 rounded-2xl border border-line bg-white p-4 shadow-card ${m.hidden ? 'opacity-55' : ''}`}>
            <button type="button" onClick={() => setEdit({ m, isNew: false })} className="min-w-0 flex-1 text-start">
              <span className="block text-[18px] font-medium">{tl(m.name)}</span>
              <span className="block truncate text-[14px] text-muted">
                {m.categoryIds.map((id) => tl(data.categories.find((c) => c.id === id)?.name)).filter(Boolean).join(' · ') || a('بدون أقسام', 'No categories')}
              </span>
            </button>
            <MoveButtons
              first={i === 0}
              last={i === data.menus.length - 1}
              onUp={() => update((d) => void (d.menus = move(d.menus, i, -1)))}
              onDown={() => update((d) => void (d.menus = move(d.menus, i, 1)))}
            />
            <button type="button" aria-label={a('تعديل', 'Edit')} onClick={() => setEdit({ m, isNew: false })} className="grid h-10 w-10 place-items-center rounded-full bg-brand-soft text-brand">
              <Pencil size={17} />
            </button>
          </li>
        ))}
      </ul>
      {edit && <MenuForm key={edit.m.id} initial={edit.m} isNew={edit.isNew} onClose={() => setEdit(null)} />}
    </div>
  );
}
