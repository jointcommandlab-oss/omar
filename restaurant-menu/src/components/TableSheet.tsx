import { useEffect, useState } from 'react';
import { BadgeCheck, ChefHat, Clock3, CreditCard, Loader2, ReceiptText, Smartphone } from 'lucide-react';
import { useData } from '../lib/store';
import { useLang } from '../lib/i18n';
import { price, tx } from '../lib/format';
import { useTable, type OrderStatus, type TableOrder } from '../lib/table';
import { CloseButton, Sheet } from './ui';

const STATUS: Record<OrderStatus, { ar: string; en: string; tone: string }> = {
  new: { ar: 'وصل للكاشير', en: 'Received', tone: 'bg-[#fff3cd] text-[#7a5a00]' },
  preparing: { ar: 'قيد التحضير', en: 'Being prepared', tone: 'bg-brand-soft text-brand' },
  served: { ar: 'تم التقديم', en: 'Served', tone: 'bg-[#e6f4ea] text-[#17603a]' },
  cancelled: { ar: 'أُلغي', en: 'Cancelled', tone: 'bg-[#f1f0eb] text-muted' },
};

const PAY_ERRORS: Record<string, [string, string]> = {
  pay_off: ['الدفع الإلكتروني غير مفعّل. ادفع عند الكاشير.', 'Online payment is off. Please pay at the till.'],
  nothing_to_pay: ['لا يوجد مبلغ للدفع الآن.', 'There is nothing to pay right now.'],
  slow_down: ['محاولات كثيرة. انتظر قليلاً ثم جرّب.', 'Too many tries. Please wait a moment.'],
  offline: ['لا يوجد اتصال. جرّب مرة أخرى.', 'No connection. Please try again.'],
};

/** The table's orders of this sitting, what is still to pay, and the way to pay it. */
export default function TableSheet({ onClose, justPaid = false, justSent = false }: { onClose: () => void; justPaid?: boolean; justSent?: boolean }) {
  const { data } = useData();
  const { lang, t } = useLang();
  const { state, pay, refresh } = useTable();
  const ar = lang === 'ar';
  const s = data.settings;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  // Back from the payment page: the payment company is asked until it confirms (or a minute passes).
  const [confirming, setConfirming] = useState(justPaid);
  useEffect(() => {
    if (!justPaid) return;
    let on = true;
    let tries = 0;
    const ask = async () => {
      const next = await refresh(true);
      tries++;
      if (!on) return;
      if ((next && next.due === 0) || tries >= 20) setConfirming(false);
      else window.setTimeout(ask, 3000);
    };
    ask();
    return () => {
      on = false;
    };
  }, [justPaid, refresh]);

  const money = (fils: number) => price(fils / 100, s, lang);
  const orders = state?.orders ?? [];
  const due = state?.due ?? 0;
  const paidNow = orders.length > 0 && due === 0 && orders.some((o) => o.paidAt);
  const canPay = !!state?.pay.online && due >= (state.pay.least ?? 0) && due > 0;

  const goPay = async () => {
    setBusy(true);
    setErr('');
    const e = await pay();
    if (e) {
      const m = PAY_ERRORS[e] ?? ['تعذّر فتح صفحة الدفع. جرّب مرة أخرى أو ادفع عند الكاشير.', 'The payment page could not be opened. Try again, or pay at the till.'];
      setErr(ar ? m[0] : m[1]);
      setBusy(false);
    }
  };

  return (
    <Sheet onClose={onClose} label={ar ? 'طلبات الطاولة' : 'Table orders'}>
      <div className="flex items-center gap-3 border-b border-line bg-brand px-5 py-4 text-brand-ink">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/15">
          <ReceiptText size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-[22px] leading-tight">
            {t('table')} {state?.table ?? ''}
          </h2>
          <p className="text-[13px] opacity-80">{ar ? 'طلباتكم والفاتورة' : 'Your orders and the bill'}</p>
        </div>
        <CloseButton onClick={onClose} />
      </div>

      <div className="min-h-[220px] flex-1 space-y-4 overflow-y-auto bg-page px-4 py-5 sm:px-6" aria-live="polite">
        {justSent && orders.some((o) => o.status === 'new' || o.status === 'preparing') && (
          <p className="anim-rise flex items-center gap-2 rounded-2xl bg-[#e6f4ea] px-4 py-3 text-[15px] font-medium text-[#17603a]" role="status">
            <BadgeCheck size={20} className="shrink-0" />
            {ar ? 'وصل طلبك للكاشير. سنحضّره ونقدّمه على طاولتك.' : 'Your order reached the cashier. We will prepare it and bring it to your table.'}
          </p>
        )}
        {confirming && (
          <p className="flex items-center gap-2 rounded-2xl bg-white px-4 py-3 text-[15px] shadow-card" role="status">
            <Loader2 size={18} className="shrink-0 animate-spin" />
            {ar ? 'جارٍ تأكيد الدفع…' : 'Confirming your payment…'}
          </p>
        )}
        {paidNow && !confirming && (
          <p className="anim-rise flex items-center gap-2 rounded-2xl bg-[#e6f4ea] px-4 py-4 text-[16px] font-medium text-[#17603a]" role="status" data-testid="paid">
            <BadgeCheck size={22} className="shrink-0" />
            {ar ? 'تم الدفع. شكراً لزيارتكم، ونتشرف بكم دائماً.' : 'Paid. Thank you for visiting, see you again soon.'}
          </p>
        )}
        {orders.length === 0 && <p className="py-10 text-center text-muted">{ar ? 'لا توجد طلبات على هذه الطاولة الآن.' : 'There are no orders on this table right now.'}</p>}
        {orders.map((o) => (
          <OrderCard key={o.id} order={o} money={money} />
        ))}
      </div>

      {orders.length > 0 && (
        <div className="safe-b border-t border-line bg-white px-4 pt-4 sm:px-6">
          {due > 0 ? (
            <>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[15px] text-muted">{ar ? 'المطلوب دفعه' : 'To pay'}</span>
                <span className="font-display text-[30px] font-bold leading-none text-brand tabular-nums" data-testid="due">
                  {money(due)}
                </span>
              </div>
              {canPay ? (
                <>
                  <button type="button" onClick={goPay} disabled={busy} className="mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-ink text-[17px] font-medium text-white disabled:opacity-60">
                    {busy ? <Loader2 size={20} className="animate-spin" /> : <Smartphone size={20} />}
                    {ar ? 'ادفع الآن' : 'Pay now'}
                  </button>
                  <p className="flex items-center justify-center gap-1.5 py-2.5 text-[13px] text-muted">
                    <CreditCard size={14} />
                    {ar ? 'Apple Pay أو بطاقة، عبر صفحة دفع آمنة' : 'Apple Pay or card, on a secure payment page'}
                    {state?.pay.test && <span className="rounded-full bg-[#fff3cd] px-2 py-0.5 text-[11px] text-[#7a5a00]">{ar ? 'وضع تجريبي' : 'Test mode'}</span>}
                  </p>
                </>
              ) : (
                <p className="py-3 text-center text-[14px] text-muted">{ar ? 'الدفع عند الكاشير.' : 'Please pay at the till.'}</p>
              )}
              {err && (
                <p role="alert" className="pb-3 text-center text-[14px] text-[#b3261e]">
                  {err}
                </p>
              )}
            </>
          ) : (
            <p className="py-3 text-center text-[14px] text-muted">{ar ? 'لا يوجد مبلغ مطلوب.' : 'Nothing left to pay.'}</p>
          )}
        </div>
      )}
    </Sheet>
  );
}

function OrderCard({ order, money }: { order: TableOrder; money: (fils: number) => string }) {
  const { lang } = useLang();
  const ar = lang === 'ar';
  const st = STATUS[order.status];
  const time = new Date(order.createdAt).toLocaleTimeString(ar ? 'ar-AE' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
  return (
    <div className={`rounded-3xl border border-line p-4 shadow-card ${order.status === 'cancelled' ? 'bg-[#faf7f2]' : 'bg-white'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[13px] text-muted">
          <Clock3 size={14} />
          <span dir="ltr">{time}</span>
        </span>
        <span className="flex items-center gap-2">
          {order.paidAt && <span className="rounded-full bg-[#e6f4ea] px-2.5 py-1 text-[12px] font-medium text-[#17603a]">{ar ? 'مدفوع' : 'Paid'}</span>}
          <span className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-medium ${st.tone}`}>
            {order.status === 'preparing' && <ChefHat size={13} />}
            {ar ? st.ar : st.en}
          </span>
        </span>
      </div>
      <ul className={`mt-3 space-y-2 ${order.status === 'cancelled' ? 'text-muted line-through decoration-[#b9aaa0]' : ''}`}>
        {order.lines.map((l, k) => (
          <li key={k} className="flex items-start justify-between gap-3 text-[15px]">
            <span className="min-w-0">
              <span className="font-medium">
                <span className="tabular-nums">{l.qty}×</span> {tx(l.name, lang)}
              </span>
              {(l.options.length > 0 || l.note) && (
                <span className="block text-[13px] text-muted">{[...l.options.map((o) => tx(o.name, lang)), l.note].filter(Boolean).join(ar ? '، ' : ', ')}</span>
              )}
            </span>
            <span className="shrink-0 tabular-nums">{money(l.unit * l.qty)}</span>
          </li>
        ))}
      </ul>
      {order.note && <p className="mt-2 rounded-xl bg-page px-3 py-2 text-[13px] text-muted">{order.note}</p>}
      {order.status === 'cancelled' && !order.paidAt && (
        <p className="mt-2 text-[13px] text-[#8c1d18]">{ar ? 'لم يُقبل هذا الطلب ولن يُحسب عليكم. اسألوا النادل من فضلكم.' : 'This order was not taken and will not be charged. Please ask your waiter.'}</p>
      )}
      <div className="mt-3 flex items-baseline justify-between border-t border-line pt-3 text-[15px]">
        <span className="text-muted">{ar ? 'الإجمالي' : 'Total'}</span>
        <span className={`tabular-nums ${order.status === 'cancelled' && !order.paidAt ? 'text-muted line-through decoration-[#b9aaa0]' : 'font-semibold'}`}>{money(order.total)}</span>
      </div>
    </div>
  );
}
