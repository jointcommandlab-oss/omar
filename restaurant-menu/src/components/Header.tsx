import { forwardRef, useRef, type ReactNode } from 'react';
import { Globe, Search, ShoppingBag, Sparkles } from 'lucide-react';
import { useData } from '../lib/store';
import { useLang } from '../lib/i18n';
import { useCart } from '../lib/cart';
import { money, openState, totals } from '../lib/format';
import { Monogram } from './art';

interface Props {
  activeMenuId: string;
  onMenu: (id: string) => void;
  onOrder: () => void;
  onSearch: () => void;
  onHome: () => void;
  /** Opens the guests' assistant. */
  onAsk?: () => void;
  below?: ReactNode;
}

const Header = forwardRef<HTMLElement, Props>(function Header({ activeMenuId, onMenu, onOrder, onSearch, onHome, onAsk, below }, ref) {
  const { data } = useData();
  const { t, tl, lang, toggle } = useLang();
  const cart = useCart();
  const s = data.settings;
  const st = openState(s.hours);
  const sum = totals(cart.lines, data);
  const menus = data.menus.filter((m) => !m.hidden);
  const ordering = s.orderMode === 'order';

  // Long press on the logo opens the admin panel (PIN protected).
  const press = useRef<number | undefined>(undefined);
  const startPress = () => {
    press.current = window.setTimeout(() => {
      location.hash = 'admin';
    }, 1500);
  };
  const endPress = () => window.clearTimeout(press.current);

  return (
    <header ref={ref} className="safe-t sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1240px] items-center gap-2 px-4 pt-3 sm:gap-3 sm:px-6">
        <button
          type="button"
          onClick={onHome}
          onPointerDown={startPress}
          onPointerUp={endPress}
          onPointerLeave={endPress}
          onContextMenu={(e) => e.preventDefault()}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-start sm:gap-3"
        >
          <Monogram s={s} size={44} className={s.logo ? 'border border-line' : ''} />
          <span className="min-w-0">
            <span className="block truncate font-display text-[21px] font-semibold leading-tight text-brand">{tl(s.name)}</span>
            <span className="flex items-center gap-1.5 text-[13px] text-muted">
              <span className={`h-2 w-2 rounded-full ${st.open ? 'bg-[#2e9e5b]' : 'bg-[#c0392b]'}`} />
              {st.open ? t('openNow') : t('closedNow')}
              {st.until && (
                <span className="hidden sm:inline">
                  · {st.open ? t('closesAt') : t('opensAt')} {st.until}
                </span>
              )}
            </span>
          </span>
        </button>
        {onAsk && (
          <button
            type="button"
            onClick={onAsk}
            aria-label={lang === 'ar' ? 'اسأل المساعد' : 'Ask the assistant'}
            className="flex h-11 shrink-0 items-center gap-2 rounded-full border border-brand-line bg-brand-soft px-3 text-[15px] font-medium text-brand sm:px-4"
          >
            <Sparkles size={18} />
            <span className="hidden md:inline">{lang === 'ar' ? 'اسأل المساعد' : 'Ask the assistant'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={onSearch}
          aria-label={t('search')}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line bg-white"
        >
          <Search size={19} />
        </button>
        <button
          type="button"
          onClick={toggle}
          className="flex h-11 w-11 shrink-0 items-center justify-center gap-2 rounded-full border border-line bg-white text-[15px] font-medium sm:w-auto sm:px-4"
          lang={lang === 'ar' ? 'en' : 'ar'}
        >
          <Globe size={18} className="hidden sm:block" />
          <span className="hidden sm:inline">{lang === 'ar' ? 'English' : 'العربية'}</span>
          <span className="sm:hidden">{lang === 'ar' ? 'EN' : 'ع'}</span>
        </button>
        {ordering && (
          <button
            type="button"
            onClick={onOrder}
            className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-brand pe-1.5 ps-3 text-[15px] font-medium text-brand-ink sm:ps-4"
          >
            <ShoppingBag size={18} />
            <span className="hidden sm:inline">{cart.count ? money(sum.total, s, lang) : t('yourOrder')}</span>
            <span key={cart.count} className="anim-pop grid h-8 min-w-8 place-items-center rounded-full bg-page px-2 text-[14px] font-semibold text-brand tabular-nums">
              {cart.count}
            </span>
          </button>
        )}
      </div>
      {menus.length > 1 ? (
        <nav className="no-scrollbar mx-auto flex max-w-[1240px] gap-2 overflow-x-auto px-4 pb-3 pt-3 sm:px-6" aria-label={t('menus')}>
          {menus.map((m) => {
            const on = m.id === activeMenuId;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onMenu(m.id)}
                aria-current={on}
                className={`h-11 shrink-0 rounded-full px-5 font-display text-[17px] transition ${on ? 'bg-brand font-semibold text-brand-ink shadow-sm' : 'bg-sand/70 text-ink hover:bg-sand'}`}
              >
                {tl(m.name)}
              </button>
            );
          })}
        </nav>
      ) : (
        <div className="h-3" />
      )}
      {below}
    </header>
  );
});

export default Header;
