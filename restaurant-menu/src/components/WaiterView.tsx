import { useState } from 'react';
import { useData } from '../lib/store';
import { useLang } from '../lib/i18n';
import { useCart } from '../lib/cart';
import { money, totals, tx } from '../lib/format';
import { lineText } from './OrderDrawer';
import { useOverlay } from './ui';

/** Big, plain order screen: the guest turns the iPad to the waiter. */
export default function WaiterView({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const { data } = useData();
  const { t, tl, lang, other, count } = useLang();
  const cart = useCart();
  const s = data.settings;
  const sum = totals(cart.lines, data);
  const [time] = useState(() => new Date().toLocaleTimeString(lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { hour: '2-digit', minute: '2-digit' }));
  useOverlay(onBack);

  return (
    <div className="anim-fade fixed inset-0 z-[60] flex flex-col bg-white" role="dialog" aria-modal="true" aria-label={t('orderFor')}>
      <div className="safe-t bg-brand text-brand-ink">
        <div className="mx-auto flex max-w-3xl items-end justify-between gap-4 px-6 py-6">
          <div>
            <p className="text-[15px] opacity-80">
              {tl(s.name)} · {time}
            </p>
            <h2 className="font-display text-[40px] leading-none sm:text-[52px]">
              {cart.table ? `${t('table')} ${cart.table}` : t('orderFor')}
            </h2>
          </div>
          <p className="text-end text-[15px] opacity-80">
            {count(sum.count)}
          </p>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto">
        <ol className="mx-auto max-w-3xl divide-y divide-line px-6">
          {cart.lines.map((l) => {
            const item = data.items.find((i) => i.id === l.itemId);
            if (!item) return null;
            const second = tx(item.name, other);
            const opts = lineText(l, data, lang);
            return (
              <li key={l.key} className="flex gap-5 py-5">
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-brand-soft text-[26px] font-semibold text-brand tabular-nums">{l.qty}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[24px] font-medium leading-tight">{tl(item.name)}</p>
                  {second && second !== tl(item.name) && <p className="text-[16px] text-muted">{second}</p>}
                  {opts && <p className="mt-1 text-[19px]">+ {opts}</p>}
                  {l.note && <p className="mt-1 rounded-xl bg-[#fff3cd] px-3 py-1.5 text-[18px] text-[#6b4e00]">{l.note}</p>}
                </div>
              </li>
            );
          })}
        </ol>
        {cart.note.trim() && (
          <p className="mx-auto mt-2 max-w-3xl px-6">
            <span className="block rounded-2xl bg-[#fff3cd] px-4 py-3 text-[19px] text-[#6b4e00]">
              {t('orderNote')}: {cart.note}
            </span>
          </p>
        )}
        <p className="mx-auto flex max-w-3xl justify-between px-6 py-6 text-[24px] font-semibold">
          <span>{t('total')}</span>
          <span className="tabular-nums">{money(sum.total, s, lang)}</span>
        </p>
      </div>
      <div className="safe-b border-t border-line px-6 pt-4">
        <div className="mx-auto flex max-w-3xl flex-col gap-3 sm:flex-row">
          <button type="button" onClick={onBack} className="h-14 flex-1 rounded-full border border-ink text-[17px]">
            {t('editOrder')}
          </button>
          <button type="button" onClick={onDone} className="h-14 flex-[2] rounded-full bg-brand text-[17px] font-medium text-brand-ink">
            {t('waiterDone')}
          </button>
        </div>
      </div>
    </div>
  );
}
