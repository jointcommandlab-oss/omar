import { Plus } from 'lucide-react';
import type { Item } from '../types';
import { useData } from '../lib/store';
import { useLang } from '../lib/i18n';
import { useCart } from '../lib/cart';
import { BADGES, toneClass } from '../lib/icons';
import { Photo, Price } from './ui';

interface Props {
  item: Item;
  onOpen: (item: Item) => void;
  onQuickAdd: (item: Item) => void;
  /** Load the photo at once (cards on screen when the page opens). */
  eager?: boolean;
}

/** A dish: its photo, then the name, a short description and the price under it. */
export default function ItemCard({ item, onOpen, onQuickAdd, eager = false }: Props) {
  const { data } = useData();
  const { t, tl } = useLang();
  const { qtyOf } = useCart();
  const s = data.settings;
  const qty = qtyOf(item.id);
  const badge = BADGES.find((b) => item.badges.includes(b.id));
  const ordering = s.orderMode === 'order' && !item.soldOut;
  const name = tl(item.name);
  const description = tl(item.description);

  return (
    <article
      className={`group relative flex w-full flex-col overflow-hidden rounded-[22px] bg-white shadow-card ring-1 ring-line/70 transition duration-300 hover:-translate-y-0.5 hover:shadow-lg sm:rounded-[26px] ${
        item.soldOut ? 'opacity-70' : ''
      }`}
    >
      <button type="button" onClick={() => onOpen(item)} className="absolute inset-0 z-[1] rounded-[inherit]" aria-label={name} />
      <div className="relative aspect-[4/5] w-full shrink-0 overflow-hidden bg-sand">
        <Photo src={item.thumb || item.image} icon={item.icon} alt="" iconSize={56} eager={eager} className="group-hover:scale-[1.04]" />
        {badge && (
          <span className={`absolute start-2 top-2 flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-medium shadow-sm sm:start-2.5 sm:top-2.5 sm:text-[12.5px] ${toneClass[badge.tone]}`}>
            <badge.Icon size={13} />
            {tl(badge.name)}
          </span>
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
      <div className="flex flex-1 flex-col px-3.5 pb-3 pt-3 sm:px-[18px] sm:pb-4 sm:pt-3.5">
        <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug sm:text-[17px]">{name}</h3>
        {description && <p className="mt-1 line-clamp-2 text-[12.5px] leading-[1.55] text-muted sm:text-[13.5px]">{description}</p>}
        <div className="mt-auto flex items-center justify-between gap-2 pt-3">
          <Price value={item.price} />
          {ordering && (
            <button
              type="button"
              onClick={() => onQuickAdd(item)}
              aria-label={`${t('addToOrder')}: ${name}`}
              className="relative z-[2] grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand text-brand-ink shadow-sm transition active:scale-90"
            >
              <Plus size={21} />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
