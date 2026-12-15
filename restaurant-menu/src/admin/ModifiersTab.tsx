import { useState } from 'react';
import { Pencil, Plus, X } from 'lucide-react';
import type { ModifierGroup } from '../types';
import { useData } from '../lib/store';
import { useA, useLang } from '../lib/i18n';
import { price, uid } from '../lib/format';
import { Confirm } from '../components/ui';
import { btnGhost, btnPrimary, Card, DeleteButton, Field, inputCls, move, MoveButtons, NumberInput, Panel, TextPair, Toggle } from './fields';

function GroupForm({ initial, isNew, onClose }: { initial: ModifierGroup; isNew: boolean; onClose: () => void }) {
  const { data, update } = useData();
  const a = useA();
  const { tl } = useLang();
  const [g, setG] = useState(initial);
  const [ask, setAsk] = useState(false);
  const used = data.items.filter((i) => i.modifierGroupIds.includes(g.id));
  const valid = (g.name.ar.trim() || g.name.en.trim()) && g.options.length > 0 && g.options.every((o) => o.name.ar.trim() || o.name.en.trim());
  const mode = g.max === 1 ? 'one' : g.max === 0 ? 'any' : 'upto';
  const setOpt = (i: number, patch: Partial<ModifierGroup['options'][number]>) => setG({ ...g, options: g.options.map((o, k) => (k === i ? { ...o, ...patch } : o)) });

  return (
    <Panel
      title={isNew ? a('مجموعة إضافات جديدة', 'New add-on group') : a('تعديل مجموعة الإضافات', 'Edit add-on group')}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className={btnPrimary}
            disabled={!valid}
            onClick={() => {
              update((d) => {
                const i = d.modifierGroups.findIndex((x) => x.id === g.id);
                if (i >= 0) d.modifierGroups[i] = g;
                else d.modifierGroups.push(g);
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
        <TextPair label={a('اسم المجموعة', 'Group name')} value={g.name} onChange={(v) => setG({ ...g, name: v })} required />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={a('طريقة الاختيار', 'How guests choose')}>
            <select
              className={inputCls}
              value={mode}
              onChange={(e) => {
                const v = e.target.value;
                setG({ ...g, max: v === 'one' ? 1 : v === 'any' ? 0 : Math.max(2, g.max || 2), min: v === 'one' ? Math.min(g.min, 1) : g.min });
              }}
            >
              <option value="one">{a('خيار واحد فقط', 'One choice')}</option>
              <option value="upto">{a('عدة خيارات بحد أقصى', 'Several, up to a limit')}</option>
              <option value="any">{a('عدة خيارات بلا حد', 'Several, no limit')}</option>
            </select>
          </Field>
          {mode === 'upto' && (
            <Field label={a('الحد الأقصى', 'Maximum')}>
              <NumberInput value={g.max} min={2} onChange={(v) => setG({ ...g, max: Math.max(2, v ?? 2) })} />
            </Field>
          )}
        </div>
        <Toggle
          label={a('إلزامي', 'Required')}
          hint={a('لا يمكن إضافة الطبق للطلب قبل الاختيار', 'The dish cannot be added until the guest chooses')}
          checked={g.min > 0}
          onChange={(v) => setG({ ...g, min: v ? 1 : 0 })}
        />
      </Card>
      <Card title={a('الخيارات', 'Choices')}>
        <ul className="space-y-3">
          {g.options.map((o, i) => (
            <li key={o.id} className="rounded-2xl border border-line p-3">
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_120px]">
                <input dir="rtl" className={inputCls} placeholder={a('بالعربية', 'Arabic')} value={o.name.ar} onChange={(e) => setOpt(i, { name: { ...o.name, ar: e.target.value } })} />
                <input dir="ltr" className={inputCls} placeholder={a('بالإنجليزية', 'English')} value={o.name.en} onChange={(e) => setOpt(i, { name: { ...o.name, en: e.target.value } })} />
                <NumberInput value={o.price} step={0.5} onChange={(v) => setOpt(i, { price: v ?? 0 })} suffix="+" />
              </div>
              <div className="mt-2 flex items-center gap-2">
                <label className="flex flex-1 items-center gap-2 text-[14px]">
                  <input type="checkbox" className="h-5 w-5 accent-[var(--brand)]" checked={!!o.soldOut} onChange={(e) => setOpt(i, { soldOut: e.target.checked })} />
                  {a('نفد', 'Sold out')}
                </label>
                <MoveButtons first={i === 0} last={i === g.options.length - 1} onUp={() => setG({ ...g, options: move(g.options, i, -1) })} onDown={() => setG({ ...g, options: move(g.options, i, 1) })} />
                <button type="button" aria-label={a('حذف الخيار', 'Remove choice')} className="grid h-10 w-10 place-items-center rounded-full text-[#b3261e]" onClick={() => setG({ ...g, options: g.options.filter((_, k) => k !== i) })}>
                  <X size={17} />
                </button>
              </div>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className={`${btnGhost} flex items-center gap-2`}
          onClick={() => setG({ ...g, options: [...g.options, { id: uid('o'), name: { ar: '', en: '' }, price: 0 }] })}
        >
          <Plus size={17} />
          {a('إضافة خيار', 'Add choice')}
        </button>
      </Card>
      {used.length > 0 && (
        <Card title={a('مستخدمة في', 'Used by')}>
          <p className="text-[15px] text-muted">{used.map((i) => tl(i.name)).join('، ')}</p>
        </Card>
      )}
      {ask && (
        <Confirm
          text={a('حذف هذه المجموعة؟ ستُزال من كل الأطباق.', 'Delete this group? It is removed from every dish.')}
          onNo={() => setAsk(false)}
          onYes={() => {
            update((d) => {
              d.modifierGroups = d.modifierGroups.filter((x) => x.id !== g.id);
              d.items.forEach((i) => (i.modifierGroupIds = i.modifierGroupIds.filter((x) => x !== g.id)));
            });
            onClose();
          }}
        />
      )}
    </Panel>
  );
}

export default function ModifiersTab() {
  const { data } = useData();
  const a = useA();
  const { tl, lang } = useLang();
  const [edit, setEdit] = useState<{ g: ModifierGroup; isNew: boolean } | null>(null);
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-muted">{a('مثل: الحجم، درجة الاستواء، إضافات البرغر. اربطها بالأطباق من شاشة تعديل الطبق.', 'e.g. Size, Cooking, Burger extras. Attach them to dishes from the dish editor.')}</p>
        <button
          type="button"
          className={`${btnPrimary} flex shrink-0 items-center gap-2`}
          onClick={() => setEdit({ g: { id: uid('g'), name: { ar: '', en: '' }, min: 0, max: 1, options: [{ id: uid('o'), name: { ar: '', en: '' }, price: 0 }] }, isNew: true })}
        >
          <Plus size={18} />
          {a('إضافة مجموعة', 'Add group')}
        </button>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {data.modifierGroups.map((g) => (
          <li key={g.id}>
            <button type="button" onClick={() => setEdit({ g, isNew: false })} className="flex w-full items-start gap-3 rounded-2xl border border-line bg-white p-4 text-start shadow-card">
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 text-[16px] font-medium">
                  {tl(g.name)}
                  <span className={`rounded-full px-2 py-0.5 text-[12px] ${g.min > 0 ? 'bg-ink text-white' : 'bg-[#efeee9] text-muted'}`}>
                    {g.min > 0 ? a('إلزامي', 'Required') : a('اختياري', 'Optional')}
                  </span>
                </span>
                <span className="mt-1 block text-[14px] text-muted">
                  {g.options.map((o) => `${tl(o.name)}${o.price ? ` (+${price(o.price, data.settings, lang)})` : ''}`).join('، ')}
                </span>
                <span className="mt-1 block text-[12px] text-muted">
                  {a('مستخدمة في', 'Used by')} {data.items.filter((i) => i.modifierGroupIds.includes(g.id)).length}
                </span>
              </span>
              <Pencil size={17} className="mt-1 shrink-0 text-muted" />
            </button>
          </li>
        ))}
      </ul>
      {edit && <GroupForm key={edit.g.id} initial={edit.g} isNew={edit.isNew} onClose={() => setEdit(null)} />}
    </div>
  );
}
