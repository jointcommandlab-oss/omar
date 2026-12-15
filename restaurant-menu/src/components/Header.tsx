import { forwardRef, useRef, type ReactNode } from 'react';
import { Globe, Search, ShoppingBag } from 'lucide-react';
import { useData } from '../lib/store';
import { useLang } from '../lib/i18n';
import { useCart } from '../lib/cart';
import { money, openState, totals } from '../lib/format';
import { Photo } from './ui';

interface Props {
  activeMenuId: string;
  onMenu: (id: string) => void;
  onOrder: () => void;
  onSearch: () => void;
  onHome: () => void;
  below?: ReactNode;
}

const Header = forwardRef<HTMLElement, Props>(function Header({ activeMenuId, onMenu, onOrder, onSearch, onHome, below }, ref) {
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
    <header ref={ref} className="safe-t sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1240px] items-center gap-3 px-4 pt-3 sm:px-6">
        <button
          type="button"
          onClick={onHome}
          onPointerDown={startPress}
          onPointerUp={endPress}
          onPointerLeave={endPress}
          onContextMenu={(e) => e.preventDefault()}
          className="flex min-w-0 flex-1 items-center gap-3 text-start"
        >
          <span className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-line bg-white">
            {s.logo ? <img src={s.logo} alt="" className="h-full w-full object-contain" /> : <Photo alt="" icon="Utensils" iconSize={22} />}
          </span>
          <span className="min-w-0">
            <span className="block truncate font-display text-[19px] leading-tight">{tl(s.name)}</span>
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
          className="flex h-11 shrink-0 items-center gap-2 rounded-full border border-line bg-white px-3 text-[15px] font-medium sm:px-4"
          lang={lang === 'ar' ? 'en' : 'ar'}
        >
          <Globe size={18} />
          <span className="hidden sm:inline">{lang === 'ar' ? 'English' : 'العربية'}</span>
          <span className="sm:hidden">{lang === 'ar' ? 'EN' : 'ع'}</span>
        </button>
        {ordering && (
          <button
            type="button"
            onClick={onOrder}
            className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-brand ps-4 pe-1.5 text-[15px] font-medium text-brand-ink"
          >
            <ShoppingBag size={18} />
            <span className="hidden sm:inline">{cart.count ? money(sum.total, s, lang) : t('yourOrder')}</span>
            <span key={cart.count} className="anim-pop grid h-8 min-w-8 place-items-center rounded-full bg-white px-2 text-[14px] text-ink tabular-nums">
              {cart.count}
            </span>
          </button>
        )}
      </div>
      {menus.length > 1 ? (
        <nav className="no-scrollbar mx-auto flex max-w-[1240px] gap-1 overflow-x-auto px-2 sm:px-4" aria-label={t('menus')}>
          {menus.map((m) => {
            const on = m.id === activeMenuId;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onMenu(m.id)}
                aria-current={on}
                className={`relative shrink-0 px-3 pb-3 pt-3 text-[15px] transition ${on ? 'font-semibold text-ink' : 'text-muted hover:text-ink'}`}
              >
                {tl(m.name)}
                <span className={`absolute inset-x-3 bottom-0 h-[3px] rounded-full ${on ? 'bg-brand' : 'bg-transparent'}`} />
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
