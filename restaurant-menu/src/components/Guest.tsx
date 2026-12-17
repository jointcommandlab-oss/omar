import { useCallback, useEffect, useRef, useState } from 'react';
import { ReceiptText } from 'lucide-react';
import type { Item } from '../types';
import { useData } from '../lib/store';
import { useLang } from '../lib/i18n';
import { useCart } from '../lib/cart';
import { addressWithoutBill, useTable } from '../lib/table';
import { session } from '../lib/db';
import { money, price, totals } from '../lib/format';
import Header from './Header';
import ItemSheet from './ItemSheet';
import OrderDrawer from './OrderDrawer';
import WaiterView from './WaiterView';
import TableSheet from './TableSheet';
import Search from './Search';
import Barista from './Barista';
import { Welcome } from './Welcome';
import { CategoryPills, FullMenu, MenuHome, scrollToCat } from './MenuViews';
import { Toast, useOverlay } from './ui';

function IdlePrompt({ onStay, onReset }: { onStay: () => void; onReset: () => void }) {
  const { t } = useLang();
  const [left, setLeft] = useState(20);
  useOverlay(onStay);
  useEffect(() => {
    const id = window.setInterval(() => setLeft((n) => n - 1), 1000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    if (left <= 0) onReset();
  }, [left, onReset]);
  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-black/50 p-6" role="alertdialog" aria-modal="true" aria-label={t('stillHere')}>
      <div className="anim-rise w-full max-w-sm rounded-3xl bg-white p-7 text-center shadow-pop">
        <p className="font-display text-[28px]">{t('stillHere')}</p>
        <p className="mt-2 text-muted">
          {t('stillHereHint')} <span className="font-semibold text-ink tabular-nums">{left}</span> {t('seconds')}
        </p>
        <button type="button" onClick={onStay} className="mt-6 h-14 w-full rounded-full bg-brand text-[17px] font-medium text-brand-ink">
          {t('keepGoing')}
        </button>
      </div>
    </div>
  );
}

/** `bill`: the link asks for the table's bill ('open'), or the guest is back from the payment page ('paid'). */
export default function Guest({ fullMenu, bill: billAsked = null }: { fullMenu: boolean; bill?: 'open' | 'paid' | null }) {
  const { data } = useData();
  const { t, lang, setLang } = useLang();
  const cart = useCart();
  const seat = useTable();
  const s = data.settings;
  const menus = data.menus.filter((m) => !m.hidden);

  const [started, setStarted] = useState(() => !s.showWelcome || fullMenu || !!billAsked || session.get('started', false));
  useEffect(() => {
    if (fullMenu) setStarted(true);
  }, [fullMenu]);
  /** The table's orders and bill: opened by the guest, after sending an order, or back from paying. */
  const [bill, setBill] = useState<'open' | 'sent' | 'paid' | null>(billAsked);
  useEffect(() => {
    if (!billAsked) return;
    setStarted(true);
    setBill(billAsked);
    // The address goes back to the menu's own, so reloading or sharing it does not replay this.
    history.replaceState(null, '', addressWithoutBill());
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }, [billAsked]);
  // The server knows which table the code belongs to, even when the link no longer says.
  const seatNo = seat.state?.table;
  const { linkTable, table: cartTable, setTable } = cart;
  useEffect(() => {
    if (seatNo && !linkTable && cartTable !== String(seatNo)) setTable(String(seatNo));
  }, [seatNo, linkTable, cartTable, setTable]);
  const [menuId, setMenuId] = useState(() => session.get('menu', menus[0]?.id ?? ''));
  const menu = menus.find((m) => m.id === menuId) ?? menus[0];
  const [target, setTarget] = useState<string | null>(null);
  const [activeCat, setActiveCat] = useState('');
  const [openItem, setOpenItem] = useState<Item | null>(null);
  const [orderOpen, setOrderOpen] = useState(false);
  const [waiter, setWaiter] = useState(false);
  const [search, setSearch] = useState(false);
  const [toast, setToast] = useState('');
  const [idle, setIdle] = useState(false);
  /** Open AI chat; the string is a first question to send ('' = none). */
  const [ask, setAsk] = useState<string | null>(null);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => session.set('started', started), [started]);
  useEffect(() => session.set('menu', menu?.id ?? ''), [menu?.id]);

  const flash = useCallback((text: string) => {
    setToast(text);
    window.setTimeout(() => setToast(''), 1600);
  }, []);

  const goHome = () => {
    if (location.hash) location.hash = '';
    window.scrollTo({ top: 0 });
  };
  const goFull = (catId: string | null) => {
    setTarget(catId);
    if (location.hash !== '#menu') location.hash = 'menu';
    else if (catId) scrollToCat(catId, headerRef.current);
  };
  const pickMenu = (id: string) => {
    setMenuId(id);
    setTarget(null);
    if (!fullMenu) window.scrollTo({ top: 0 });
  };

  useEffect(() => {
    if (!fullMenu) window.scrollTo({ top: 0 });
  }, [fullMenu]);

  const quickAdd = (item: Item) => {
    const needsChoice = item.modifierGroupIds.some((id) => data.modifierGroups.find((g) => g.id === id && g.options.length));
    if (needsChoice) return setOpenItem(item);
    cart.add({ itemId: item.id, qty: 1, choices: {}, note: '' });
    flash(t('added'));
  };

  const reset = useCallback(() => {
    cart.clear();
    setIdle(false);
    setOpenItem(null);
    setOrderOpen(false);
    setWaiter(false);
    setSearch(false);
    setBill(null);
    setAsk(null);
    setLang(s.defaultLang);
    if (s.showWelcome) setStarted(false);
    if (location.hash) location.hash = '';
    window.scrollTo({ top: 0 });
  }, [cart, setLang, s.defaultLang, s.showWelcome]);

  // Kiosk mode: an iPad left alone clears itself for the next table.
  const busy = useRef(false);
  busy.current = started || cart.count > 0;
  useEffect(() => {
    const minutes = s.idleMinutes;
    if (!minutes || minutes <= 0) return;
    let timer = 0;
    const arm = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => busy.current && setIdle(true), minutes * 60_000);
    };
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const;
    events.forEach((e) => window.addEventListener(e, arm, { passive: true }));
    arm();
    return () => {
      window.clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, arm));
    };
  }, [s.idleMinutes]);

  const sum = totals(cart.lines, data);
  const overlay = !!(openItem || orderOpen || waiter || search || bill || ask !== null);
  const due = seat.state?.due ?? 0;
  const hasOrders = (seat.state?.orders.length ?? 0) > 0;
  const billSheet = bill && <TableSheet onClose={() => setBill(null)} justPaid={bill === 'paid'} justSent={bill === 'sent'} />;
  // The assistant answers from the menu inside the page, so every guest has it.
  const onAsk = () => setAsk('');

  if (!started) {
    return (
      <>
        <Welcome onStart={() => setStarted(true)} due={due > 0 ? price(due / 100, s, lang) : ''} onBill={() => setBill('open')} />
        {billSheet}
        {idle && <IdlePrompt onStay={() => setIdle(false)} onReset={reset} />}
      </>
    );
  }

  // While a sheet is open, the page behind it can't be tapped or read by screen readers.
  const inert = overlay || idle ? ({ inert: '' } as Record<string, string>) : {};

  return (
    <div className="min-h-dvh">
      <div {...inert}>
      <Header
        ref={headerRef}
        activeMenuId={menu?.id ?? ''}
        onMenu={pickMenu}
        onOrder={() => setOrderOpen(true)}
        onSearch={() => setSearch(true)}
        onHome={goHome}
        onAsk={onAsk}
        below={fullMenu ? <CategoryPills menu={menu} active={activeCat} onPick={(id) => { setActiveCat(id); scrollToCat(id, headerRef.current); }} /> : undefined}
      />
      {fullMenu ? (
        <FullMenu
          menu={menu}
          target={target}
          headerRef={headerRef}
          onOpen={setOpenItem}
          onQuickAdd={quickAdd}
          onMenu={pickMenu}
          setActiveCat={setActiveCat}
        />
      ) : (
        <MenuHome
          menu={menu}
          onCategory={(id) => goFull(id)}
          onFull={() => goFull(null)}
          onOpen={setOpenItem}
          onQuickAdd={quickAdd}
          onOrder={() => setOrderOpen(true)}
          onAsk={onAsk}
        />
      )}

      </div>

      {!overlay && ((s.orderMode === 'order' && cart.count > 0) || hasOrders) && (
        <div className="safe-b pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-center justify-center gap-2 px-3">
          {hasOrders && (
            <button
              type="button"
              onClick={() => setBill('open')}
              data-testid="bill-pill"
              aria-label={due > 0 ? `${t('tableBill')} ${price(due / 100, s, lang)}` : t('yourOrders')}
              className="anim-rise pointer-events-auto flex h-14 items-center gap-2 rounded-full border border-line bg-white px-5 text-[15px] font-medium text-ink shadow-pop"
            >
              <ReceiptText size={19} className="shrink-0 text-brand" />
              {cart.count === 0 && <span>{due > 0 ? t('tableBill') : t('yourOrders')}</span>}
              {due > 0 && <span className="tabular-nums text-brand">{price(due / 100, s, lang)}</span>}
            </button>
          )}
          {s.orderMode === 'order' && cart.count > 0 && (
            <button
              type="button"
              onClick={() => setOrderOpen(true)}
              className="anim-rise pointer-events-auto flex h-14 items-center gap-3 rounded-full bg-brand pe-2 ps-5 text-[16px] font-medium text-brand-ink shadow-pop"
            >
              {t('viewOrder')}
              <span className="tabular-nums opacity-90">{money(sum.total, s, lang)}</span>
              <span className="grid h-10 min-w-10 place-items-center rounded-full bg-white px-2 text-ink tabular-nums">{cart.count}</span>
            </button>
          )}
        </div>
      )}

      {search && (
        <Search
          onClose={() => setSearch(false)}
          onOpen={(i) => {
            setSearch(false);
            setOpenItem(i);
          }}
        />
      )}
      {ask !== null && !openItem && (
        <Barista
          initial={ask || undefined}
          onClose={() => setAsk(null)}
          onOpen={(i) => setOpenItem(i)}
          onQuickAdd={quickAdd}
        />
      )}
      {openItem && (
        <ItemSheet
          key={openItem.id}
          item={data.items.find((i) => i.id === openItem.id) ?? openItem}
          onAsk={
            ask === null
              ? (q) => {
                  setOpenItem(null);
                  setAsk(q);
                }
              : undefined
          }
          onClose={() => setOpenItem(null)}
          onAdded={() => {
            setOpenItem(null);
            flash(t('added'));
          }}
        />
      )}
      {orderOpen && (
        <OrderDrawer
          onClose={() => setOrderOpen(false)}
          onShowWaiter={() => {
            setWaiter(true);
          }}
          onSent={() => {
            setOrderOpen(false);
            setBill('sent');
          }}
        />
      )}
      {billSheet}
      {waiter && (
        <WaiterView
          onBack={() => setWaiter(false)}
          onDone={() => {
            reset();
          }}
        />
      )}
      {toast && <Toast text={toast} />}
      {idle && <IdlePrompt onStay={() => setIdle(false)} onReset={reset} />}
    </div>
  );
}
