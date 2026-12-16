import { useState } from 'react';
import { ArrowLeft, ArrowRight, Armchair, Loader2, MessageCircle, Send, ShoppingBag, UtensilsCrossed } from 'lucide-react';
import type { CartLine, Lang, MenuData } from '../types';
import { useData } from '../lib/store';
import { useLang } from '../lib/i18n';
import { useCart } from '../lib/cart';
import { useTable } from '../lib/table';
import { chosenOptions, money, totals, tx, unitPrice } from '../lib/format';
import { CloseButton, Confirm, Photo, Stepper, useOverlay } from './ui';

export function lineText(line: CartLine, data: MenuData, lang: Lang) {
  return chosenOptions(line, data.modifierGroups)
    .map((c) => tx(c.option.name, lang))
    .join('، ');
}

/** Plain-text order for WhatsApp, written in the restaurant's own language. */
export function orderMessage(data: MenuData, lines: CartLine[], table: string, note: string): string {
  const lang = data.settings.defaultLang;
  const ar = lang === 'ar';
  const sum = totals(lines, data);
  const out: string[] = [];
  out.push(ar ? `طلب جديد${table ? ` — طاولة ${table}` : ''}` : `New order${table ? ` — Table ${table}` : ''}`);
  out.push('');
  for (const l of lines) {
    const item = data.items.find((i) => i.id === l.itemId);
    if (!item) continue;
    out.push(`${l.qty}× ${tx(item.name, lang)} — ${money(unitPrice(item, l, data.modifierGroups) * l.qty, data.settings, lang)}`);
    const opts = lineText(l, data, lang);
    if (opts) out.push(`   + ${opts}`);
    if (l.note) out.push(`   ${ar ? 'ملاحظة' : 'Note'}: ${l.note}`);
  }
  if (note.trim()) {
    out.push('');
    out.push(`${ar ? 'ملاحظة على الطلب' : 'Order note'}: ${note.trim()}`);
  }
  out.push('');
  out.push(`${ar ? 'الإجمالي' : 'Total'}: ${money(sum.total, data.settings, lang)}`);
  return out.join('\n');
}

export const waLink = (number: string, text: string) => `https://wa.me/${number.replace(/[^\d]/g, '')}?text=${encodeURIComponent(text)}`;

/** Why the cashier did not take an order, in the guest's words. {x} is the dish or choice it is about. */
const SEND_ERRORS: Record<string, [string, string]> = {
  ordering_off: ['الطلب من الطاولة متوقف الآن. اطلب من النادل من فضلك.', 'Ordering from the table is off right now. Please ask your waiter.'],
  no_menu: ['الطلب من الطاولة متوقف الآن. اطلب من النادل من فضلك.', 'Ordering from the table is off right now. Please ask your waiter.'],
  no_table: ['رمز هذه الطاولة لم يعد صالحاً. امسح رمز QR الموجود على الطاولة من جديد.', 'This table’s code is no longer valid. Scan the QR code on the table again.'],
  sold_out: ['نفد قبل قليل: {x}. احذفه من الطلب ثم أرسله.', 'Just sold out: {x}. Remove it from the order, then send it.'],
  unavailable: ['لم يعد في المنيو: {x}. احذفه من الطلب ثم أرسله.', 'No longer on the menu: {x}. Remove it from the order, then send it.'],
  bad_choice: ['تغيّرت خيارات أحد الأصناف. احذفه وأضفه من جديد.', 'The choices of one dish have changed. Remove it and add it again.'],
  slow_down: ['طلبات كثيرة في وقت قصير. انتظر قليلاً أو اطلب من النادل.', 'Too many orders in a short time. Wait a moment, or ask your waiter.'],
  offline: ['لا يوجد اتصال. تحقق من الإنترنت وجرّب مرة أخرى.', 'No connection. Check the internet and try again.'],
};

interface Props {
  onClose: () => void;
  onShowWaiter: () => void;
  /** The order reached the cashier. */
  onSent: () => void;
}

export default function OrderDrawer({ onClose, onShowWaiter, onSent }: Props) {
  const { data } = useData();
  const { t, tl, lang } = useLang();
  const cart = useCart();
  const seat = useTable();
  const s = data.settings;
  const sum = totals(cart.lines, data);
  const [ask, setAsk] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendErr, setSendErr] = useState('');
  useOverlay(onClose);
  const Back = lang === 'ar' ? ArrowRight : ArrowLeft;
  // On the owner's server, a table's link sends the order to the cashier; the server names the table.
  const canSend = !!seat.state?.ordering;
  const tableNo = seat.state ? String(seat.state.table) : cart.table;
  const tableLocked = !!(cart.linkTable || s.table || seat.state);

  const sendNow = async () => {
    if (sending) return;
    setSending(true);
    setSendErr('');
    const r = await seat.send(cart.lines, cart.note);
    setSending(false);
    if (r.ok) {
      cart.clear();
      return onSent();
    }
    const m = SEND_ERRORS[r.error] ?? ['تعذّر إرسال الطلب. جرّب مرة أخرى أو اطلب من النادل.', 'The order could not be sent. Try again, or ask your waiter.'];
    const what = data.items.find((i) => i.id === r.detail)?.name ?? data.modifierGroups.flatMap((g) => g.options).find((o) => o.id === r.detail)?.name;
    setSendErr((lang === 'ar' ? m[0] : m[1]).replace('{x}', what ? tl(what) : lang === 'ar' ? 'أحد الأصناف' : 'one of the dishes'));
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={t('yourOrder')}>
      <button type="button" tabIndex={-1} aria-label="close" className="anim-fade absolute inset-0 bg-black/40" onClick={onClose} />
      <aside className="anim-drawer relative flex h-dvh w-full max-w-[480px] flex-col bg-white shadow-pop">
        <div className="safe-t flex items-center justify-between gap-3 border-b border-line px-5 py-3">
          <span className="flex items-center gap-2 rounded-full bg-brand-soft px-3 py-1.5 text-[14px] text-brand">
            <UtensilsCrossed size={15} />
            {t('dineIn')}
            {tableNo && ` · ${t('table')} ${tableNo}`}
          </span>
          <CloseButton onClick={onClose} className="bg-[#f1f0eb] shadow-none" />
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5">
          <div className="flex items-center justify-between gap-3 py-5">
            <h2 className="font-display text-[30px] leading-none">{t('yourOrder')}</h2>
            {tableNo && (
              <span className="flex items-center gap-1.5 rounded-full bg-brand px-3 py-1.5 text-[14px] font-medium text-brand-ink">
                <Armchair size={15} />
                {t('table')} {tableNo}
              </span>
            )}
          </div>

          {cart.lines.length === 0 ? (
            <div className="grid place-items-center py-16 text-center">
              <span className="grid h-20 w-20 place-items-center rounded-full bg-brand-soft text-brand">
                <ShoppingBag size={34} strokeWidth={1.4} />
              </span>
              <p className="mt-4 text-lg font-medium">{t('emptyOrder')}</p>
              <p className="mt-1 max-w-[260px] text-muted">{t('emptyOrderHint')}</p>
            </div>
          ) : (
            <>
              <ul className="divide-y divide-line">
                {cart.lines.map((l) => {
                  const item = data.items.find((i) => i.id === l.itemId);
                  if (!item) return null;
                  const opts = lineText(l, data, lang);
                  return (
                    <li key={l.key} className="flex gap-3 py-4">
                      <span className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl">
                        <Photo src={item.thumb || item.image} icon={item.icon} alt="" iconSize={24} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-[16px] font-medium leading-snug">{tl(item.name)}</p>
                          <p className="shrink-0 text-[15px] font-medium tabular-nums">{money(unitPrice(item, l, data.modifierGroups) * l.qty, s, lang)}</p>
                        </div>
                        {opts && <p className="mt-0.5 text-[14px] text-muted">+ {opts}</p>}
                        {l.note && <p className="mt-0.5 text-[14px] italic text-muted">“{l.note}”</p>}
                        <div className="mt-2">
                          <Stepper qty={l.qty} onChange={(n) => cart.setQty(l.key, n)} trash size="sm" />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div className="space-y-3 border-t border-line py-5">
                {!tableLocked && (
                  <label className="flex items-center justify-between gap-3">
                    <span className="text-[15px] font-medium">{t('tableNumber')}</span>
                    <input
                      value={cart.table}
                      onChange={(e) => cart.setTable(e.target.value.slice(0, 8))}
                      inputMode="numeric"
                      className="h-11 w-28 rounded-xl border border-line px-3 text-center outline-none focus:border-brand"
                      placeholder="12"
                    />
                  </label>
                )}
                <label className="block">
                  <span className="text-[15px] font-medium">{t('orderNote')}</span>
                  <textarea
                    value={cart.note}
                    onChange={(e) => cart.setNote(e.target.value)}
                    rows={2}
                    maxLength={300}
                    className="mt-2 w-full resize-none rounded-2xl border border-line px-4 py-3 outline-none focus:border-brand"
                  />
                </label>
              </div>

              <dl className="space-y-2 border-t border-line py-5 text-[15px]">
                <div className="flex justify-between">
                  <dt className="text-muted">{t('subtotal')}</dt>
                  <dd className="tabular-nums">{money(sum.subtotal, s, lang)}</dd>
                </div>
                {sum.service > 0 && (
                  <div className="flex justify-between">
                    <dt className="text-muted">
                      {t('serviceFee')} ({s.serviceFeePct}%)
                    </dt>
                    <dd className="tabular-nums">{money(sum.service, s, lang)}</dd>
                  </div>
                )}
                {s.vatPct > 0 && (
                  <div className="flex justify-between">
                    <dt className="text-muted">
                      {t('vat')} {s.vatPct}% {sum.vatIncluded && `(${t('vatIncluded')})`}
                    </dt>
                    <dd className="tabular-nums">{money(sum.vat, s, lang)}</dd>
                  </div>
                )}
                <div className="flex justify-between pt-2 text-[19px] font-semibold">
                  <dt>{t('total')}</dt>
                  <dd className="tabular-nums">{money(sum.total, s, lang)}</dd>
                </div>
              </dl>

              <div className="space-y-3 pb-6">
                {canSend ? (
                  <>
                    <button
                      type="button"
                      onClick={sendNow}
                      disabled={sending}
                      data-testid="send-order"
                      className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-brand text-[17px] font-medium text-brand-ink disabled:opacity-60"
                    >
                      {sending ? <Loader2 size={20} className="animate-spin" /> : <Send size={19} className="rtl:-scale-x-100" />}
                      {t('sendOrder')}
                    </button>
                    {sendErr ? (
                      <p role="alert" className="rounded-2xl bg-[#fde7e4] px-4 py-3 text-center text-[14px] leading-relaxed text-[#8c1d18]">
                        {sendErr}
                      </p>
                    ) : (
                      <p className="text-center text-[13px] leading-relaxed text-muted">{t('sendOrderHint')}</p>
                    )}
                  </>
                ) : (
                  <button type="button" onClick={onShowWaiter} className="h-14 w-full rounded-full bg-brand text-[17px] font-medium text-brand-ink">
                    {t('showWaiter')}
                  </button>
                )}
                {!canSend && s.whatsapp.trim() && (
                  <a
                    href={waLink(s.whatsapp, orderMessage(data, cart.lines, tableNo, cart.note))}
                    target="_blank"
                    rel="noreferrer"
                    className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-[#1f9d55] text-[17px] font-medium text-white"
                  >
                    <MessageCircle size={20} />
                    {t('sendWhatsapp')}
                  </a>
                )}
                <button type="button" onClick={() => setAsk(true)} className="h-12 w-full rounded-full text-[15px] text-[#b3261e]">
                  {t('clearOrder')}
                </button>
              </div>
            </>
          )}
        </div>

        <div className="safe-b border-t border-line bg-[#f7f5f0] px-5 pt-4">
          <button type="button" onClick={onClose} className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#e6e4dd] text-[16px]">
            <Back size={18} />
            {t('backToMenu')}
          </button>
        </div>
      </aside>
      {ask && (
        <Confirm
          text={t('clearOrderQ')}
          onNo={() => setAsk(false)}
          onYes={() => {
            cart.clear();
            setAsk(false);
          }}
        />
      )}
    </div>
  );
}
