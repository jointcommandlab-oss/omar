import { Plus } from 'lucide-react';
import type { Item } from '../types';
import { useData } from '../lib/store';
import { useLang } from '../lib/i18n';
import { useCart } from '../lib/cart';
import { money } from '../lib/format';
import { ALLERGENS, BADGES, toneClass } from '../lib/icons';
import { Photo } from './ui';

interface Props {
  item: Item;
  onOpen: (item: Item) => void;
  onQuickAdd: (item: Item) => void;
  /** Photo on top at every width (carousels). */
  stacked?: boolean;
}

export default function ItemCard({ item, onOpen, onQuickAdd, stacked = false }: Props) {
  const { data } = useData();
  const { t, tl, lang } = useLang();
  const { qtyOf } = useCart();
  const s = data.settings;
  const qty = qtyOf(item.id);
  const badges = BADGES.filter((b) => item.badges.includes(b.id)).slice(0, 2);
  const allergens = ALLERGENS.filter((a) => item.allergens.includes(a.id));
  const ordering = s.orderMode === 'order' && !item.soldOut;
  const name = tl(item.name);

  return (
    <article
      className={`group relative flex overflow-hidden rounded-[24px] border border-line/80 bg-white shadow-card transition hover:-translate-y-0.5 hover:shadow-lg ${stacked ? 'w-full flex-col' : 'sm:flex-col'} ${
        item.soldOut ? 'opacity-70' : ''
      }`}
    >
      <button type="button" onClick={() => onOpen(item)} className="absolute inset-0 z-[1]" aria-label={name} />
      <div
        className={`relative shrink-0 overflow-hidden bg-brand-soft ${
          stacked ? 'aspect-[16/11] w-full' : 'order-last aspect-square w-[34%] sm:order-none sm:aspect-[16/10] sm:w-full'
        }`}
      >
        <Photo src={item.thumb || item.image} icon={item.icon} alt="" iconSize={stacked ? 60 : 44} className="transition duration-500 group-hover:scale-[1.03]" />
        {badges.length > 0 && (
          <div className={`absolute start-2 top-2 flex-wrap gap-1.5 ${stacked ? 'flex' : 'hidden sm:flex'}`}>
            {badges.map((b) => (
              <span key={b.id} className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-medium ${toneClass[b.tone]}`}>
                <b.Icon size={13} />
                {tl(b.name)}
              </span>
            ))}
          </div>
        )}
        {qty > 0 && (
          <span key={qty} className="anim-pop absolute end-2 top-2 grid h-8 min-w-8 place-items-center rounded-full bg-brand px-2 text-[14px] font-semibold text-brand-ink shadow">
            {qty}
          </span>
        )}
        {item.soldOut && (
          <span className="absolute inset-x-0 bottom-0 bg-brand-deep/85 py-1.5 text-center text-[13px] font-medium text-brand-ink">{t('soldOut')}</span>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col p-4 sm:p-5">
        <h3 className="text-[17px] font-semibold leading-snug">{name}</h3>
        {tl(item.description) && <p className="mt-1 line-clamp-2 text-[14px] leading-relaxed text-muted">{tl(item.description)}</p>}
        <div className="mt-auto flex items-end justify-between gap-3 pt-3">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-muted" aria-label={allergens.map((a) => tl(a.name)).join('، ')}>
            {allergens.slice(0, 6).map((a) => (
              <a.Icon key={a.id} size={15} strokeWidth={1.6} aria-hidden>
                <title>{tl(a.name)}</title>
              </a.Icon>
            ))}
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <span className="text-[16px] font-semibold text-brand tabular-nums">{money(item.price, s, lang)}</span>
            {ordering && (
              <button
                type="button"
                onClick={() => onQuickAdd(item)}
                aria-label={`${t('addToOrder')}: ${name}`}
                className="relative z-[2] grid h-11 w-11 place-items-center rounded-full bg-brand text-brand-ink shadow-sm transition active:scale-90"
              >
                <Plus size={22} />
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
