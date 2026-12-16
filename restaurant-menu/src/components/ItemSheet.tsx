import { useMemo, useState } from 'react';
import { Check, Flame, Maximize2, Sparkles } from 'lucide-react';
import type { Item, ModifierGroup } from '../types';
import { useData } from '../lib/store';
import { useLang } from '../lib/i18n';
import { useCart } from '../lib/cart';
import { choiceErrors, price, round2 } from '../lib/format';
import { ALLERGENS, BADGES, toneClass } from '../lib/icons';
import { CloseButton, Photo, Price, Sheet, Stepper, useOverlay } from './ui';

function Viewer({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  useOverlay(onClose);
  return (
    <div className="anim-fade fixed inset-0 z-[60] grid place-items-center bg-black/90 p-4" role="dialog" aria-modal="true" aria-label={alt} onClick={onClose}>
      <img src={src} alt={alt} className="max-h-full max-w-full rounded-2xl object-contain" />
      <CloseButton onClick={onClose} className="absolute end-4 top-4" />
    </div>
  );
}

function groupHint(g: ModifierGroup, t: (k: 'required' | 'optional' | 'chooseOne' | 'chooseUpTo' | 'chooseAtLeast') => string) {
  const parts: string[] = [g.min > 0 ? t('required') : t('optional')];
  if (g.max === 1) parts.push(t('chooseOne'));
  else if (g.max > 1) parts.push(`${t('chooseUpTo')} ${g.max}`);
  else if (g.min > 1) parts.push(`${t('chooseAtLeast')} ${g.min}`);
  return parts.join(' · ');
}

export default function ItemSheet({ item, onClose, onAdded, onAsk }: { item: Item; onClose: () => void; onAdded: () => void; onAsk?: (question: string) => void }) {
  const { data } = useData();
  const { t, tl, lang } = useLang();
  const cart = useCart();
  const s = data.settings;
  const groups = useMemo(
    () => item.modifierGroupIds.map((id) => data.modifierGroups.find((g) => g.id === id)).filter((g): g is ModifierGroup => !!g && g.options.length > 0),
    [item, data.modifierGroups],
  );
  const [choices, setChoices] = useState<Record<string, string[]>>({});
  const [note, setNote] = useState('');
  const [qty, setQty] = useState(1);
  const [zoom, setZoom] = useState(false);
  const [tried, setTried] = useState(false);

  const errors = choiceErrors(item, choices, groups);
  const extra = groups.reduce((sum, g) => sum + (choices[g.id] ?? []).reduce((a, id) => a + (g.options.find((o) => o.id === id)?.price ?? 0), 0), 0);
  const lineTotal = round2((item.price + extra) * qty);
  const ordering = s.orderMode === 'order';
  const allergens = ALLERGENS.filter((a) => item.allergens.includes(a.id));
  const badges = BADGES.filter((b) => item.badges.includes(b.id));
  const name = tl(item.name);

  const toggle = (g: ModifierGroup, id: string) => {
    setChoices((c) => {
      const cur = c[g.id] ?? [];
      if (g.max === 1) return { ...c, [g.id]: cur[0] === id && g.min === 0 ? [] : [id] };
      if (cur.includes(id)) return { ...c, [g.id]: cur.filter((x) => x !== id) };
      if (g.max > 0 && cur.length >= g.max) return c;
      return { ...c, [g.id]: [...cur, id] };
    });
  };

  const add = () => {
    if (errors.length) {
      setTried(true);
      document.getElementById(`grp-${errors[0]}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    cart.add({ itemId: item.id, qty, choices, note: note.trim() });
    onAdded();
  };

  return (
    <Sheet onClose={onClose} label={name} size="item">
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      {/* Wide screens: the whole photo stays beside the text. */}
      <div className="relative hidden shrink-0 overflow-hidden bg-sand lg:block lg:w-[calc(var(--sheet-h)*0.8)]">
        {item.image && item.thumb && <img src={item.thumb} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-125 object-cover opacity-70 blur-2xl" />}
        <Photo src={item.image || item.thumb} icon={item.icon} alt={name} iconSize={96} eager fit="contain" className="relative" />
        {item.image && (
          <button type="button" onClick={() => setZoom(true)} aria-label={t('expand')} className="absolute bottom-4 end-4 grid h-11 w-11 place-items-center rounded-full bg-white/90 shadow-sm">
            <Maximize2 size={18} />
          </button>
        )}
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col">
      <CloseButton onClick={onClose} className="absolute end-4 top-4 z-10 shadow-md" />
      <div className="flex-1 overflow-y-auto overscroll-contain">
        <div className="relative min-h-[200px] w-full overflow-hidden bg-sand lg:hidden">
          {item.image || item.thumb ? (
            <img src={item.image || item.thumb} alt={name} decoding="async" className="block max-h-[62dvh] w-full object-cover" draggable={false} />
          ) : (
            <div className="aspect-[16/10] w-full">
              <Photo icon={item.icon} alt={name} iconSize={88} />
            </div>
          )}
          {item.image && (
            <button
              type="button"
              onClick={() => setZoom(true)}
              aria-label={t('expand')}
              className="absolute bottom-4 end-4 grid h-11 w-11 place-items-center rounded-full bg-white/90 shadow-sm"
            >
              <Maximize2 size={18} />
            </button>
          )}
        </div>
        <div className="px-5 pb-6 pt-5 sm:px-7 lg:pt-16">
          {badges.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {badges.map((b) => (
                <span key={b.id} className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[13px] font-medium ${toneClass[b.tone]}`}>
                  <b.Icon size={14} />
                  {tl(b.name)}
                </span>
              ))}
            </div>
          )}
          <h2 className="font-display text-[30px] font-semibold leading-[1.15] sm:text-[36px]">{name}</h2>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
            <Price value={item.price} size="lg" />
            {item.calories != null && item.calories > 0 && (
              <span className="flex items-center gap-1 rounded-full bg-[#fff3cd] px-2.5 py-0.5 text-[13px] text-[#7a5a00]">
                <Flame size={13} />
                {item.calories} {t('calories')}
              </span>
            )}
          </div>
          {tl(item.description) && <p className="mt-3 max-w-prose text-[16px] leading-relaxed text-muted">{tl(item.description)}</p>}
          {onAsk && (
            <button
              type="button"
              onClick={() => onAsk(lang === 'ar' ? `وش يناسب مع ${name}؟ وهل فيه شي لازم أعرفه عنه؟` : `What goes well with the ${name}? Anything I should know about it?`)}
              className="mt-4 inline-flex h-10 items-center gap-2 rounded-full bg-brand-soft px-4 text-[14px] font-medium text-brand"
            >
              <Sparkles size={15} />
              {lang === 'ar' ? 'اسأل المساعد: وش يناسب معه؟' : 'Ask the assistant: what goes with it?'}
            </button>
          )}

          {allergens.length > 0 && (
            <section className="mt-5">
              <h3 className="text-[15px] font-medium">{t('contains')}</h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {allergens.map((a) => (
                  <span key={a.id} className="flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1.5 text-[14px] text-brand">
                    <a.Icon size={15} />
                    {tl(a.name)}
                  </span>
                ))}
              </div>
            </section>
          )}

          {item.soldOut && <p className="mt-5 rounded-2xl bg-[#fbe0dc] px-4 py-3 text-[15px] text-[#9b2a1c]">{t('unavailable')}</p>}

          {ordering && !item.soldOut && (
            <>
              {groups.map((g) => {
                const sel = choices[g.id] ?? [];
                const bad = tried && errors.includes(g.id);
                return (
                  <fieldset key={g.id} id={`grp-${g.id}`} className="mt-6">
                    <legend className="flex w-full items-center justify-between gap-3">
                      <span className="text-[17px] font-medium">{tl(g.name)}</span>
                      <span
                        className={`rounded-full px-2.5 py-1 text-[12px] font-medium ${
                          bad ? 'bg-[#b3261e] text-white' : g.min > 0 ? 'bg-ink text-white' : 'bg-[#efeee9] text-muted'
                        }`}
                      >
                        {groupHint(g, t)}
                      </span>
                    </legend>
                    <div className="mt-2 divide-y divide-line rounded-2xl border border-line">
                      {g.options.map((o) => {
                        const on = sel.includes(o.id);
                        const full = !on && g.max > 1 && sel.length >= g.max;
                        return (
                          <button
                            key={o.id}
                            type="button"
                            role={g.max === 1 ? 'radio' : 'checkbox'}
                            aria-checked={on}
                            disabled={o.soldOut || full}
                            onClick={() => toggle(g, o.id)}
                            className="flex min-h-[52px] w-full items-center gap-3 px-4 text-start disabled:opacity-40"
                          >
                            <span
                              className={`grid h-6 w-6 shrink-0 place-items-center border-2 transition ${g.max === 1 ? 'rounded-full' : 'rounded-md'} ${
                                on ? 'border-brand bg-brand text-brand-ink' : 'border-[#bdbbb3]'
                              }`}
                            >
                              {on && <Check size={15} strokeWidth={3} />}
                            </span>
                            <span className="flex-1 text-[16px]">
                              {tl(o.name)}
                              {o.soldOut && <span className="ms-2 text-[13px] text-muted">({t('soldOut')})</span>}
                            </span>
                            {o.price > 0 && <span className="text-[15px] text-muted tabular-nums">+{price(o.price, s, lang)}</span>}
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                );
              })}
              <label className="mt-6 block">
                <span className="text-[17px] font-medium">{t('notes')}</span>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={2}
                  maxLength={200}
                  placeholder={t('notesHint')}
                  className="mt-2 w-full resize-none rounded-2xl border border-line px-4 py-3 outline-none focus:border-brand"
                />
              </label>
            </>
          )}
        </div>
      </div>
      {ordering && !item.soldOut && (
        <div className="safe-b flex items-center gap-3 border-t border-line bg-white px-5 pt-4 sm:px-7">
          <Stepper qty={qty} onChange={(n) => setQty(Math.max(1, Math.min(50, n)))} size="sm" />
          <button
            type="button"
            onClick={add}
            className="flex h-12 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-brand px-4 text-[15px] font-medium text-brand-ink transition active:scale-[.98] sm:gap-3 sm:px-5 sm:text-[16px]"
          >
            <span>{t('addToOrder')}</span>
            <span className="h-5 w-px bg-current opacity-40" />
            <span className="tabular-nums">{price(lineTotal, s, lang)}</span>
          </button>
        </div>
      )}
      </div>
      </div>
      {zoom && item.image && <Viewer src={item.image} alt={name} onClose={() => setZoom(false)} />}
    </Sheet>
  );
}
