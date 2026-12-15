import { useEffect, useMemo, useRef } from 'react';
import { Armchair, ArrowLeft, ArrowRight } from 'lucide-react';
import type { Category, Item, MenuType } from '../types';
import { useData } from '../lib/store';
import { useLang } from '../lib/i18n';
import { useCart } from '../lib/cart';
import { money, totals } from '../lib/format';
import ItemCard from './ItemCard';
import { Photo } from './ui';
import { Footer, Pattern, socials } from './Welcome';

/** Categories of a menu that have at least one dish to show, with their dishes. */
export function useSections(menu: MenuType | undefined) {
  const { data } = useData();
  return useMemo(() => {
    if (!menu) return [];
    return menu.categoryIds
      .map((id) => data.categories.find((c) => c.id === id))
      .filter((c): c is Category => !!c && !c.hidden)
      .map((c) => ({ cat: c, items: data.items.filter((i) => i.categoryId === c.id && !i.hidden) }))
      .filter((s) => s.items.length > 0);
  }, [menu, data.categories, data.items]);
}

interface HomeProps {
  menu: MenuType | undefined;
  onCategory: (id: string) => void;
  onFull: () => void;
  onOpen: (item: Item) => void;
  onQuickAdd: (item: Item) => void;
  onOrder: () => void;
}

export function MenuHome({ menu, onCategory, onFull, onOpen, onQuickAdd, onOrder }: HomeProps) {
  const { data } = useData();
  const { t, tl, lang, count } = useLang();
  const cart = useCart();
  const s = data.settings;
  const sections = useSections(menu);
  const featured = sections.flatMap((x) => x.items).filter((i) => i.featured && !i.soldOut);
  const links = socials(s);
  const Arrow = lang === 'ar' ? ArrowLeft : ArrowRight;
  const sum = totals(cart.lines, data);

  return (
    <>
      <main className="mx-auto max-w-[1240px] px-4 pb-32 pt-4 sm:px-6 sm:pt-6">
        <section className={`relative isolate flex h-[clamp(220px,42vw,400px)] flex-col justify-end overflow-hidden rounded-[28px] ${s.cover ? 'text-white' : 'bg-brand text-brand-ink'}`}>
          {s.cover ? (
            <>
              <img src={s.cover} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" />
              <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
            </>
          ) : (
            <Pattern />
          )}
          {links.length > 0 && (
            <div className="absolute end-4 top-4 flex gap-2">
              {links.map(({ href, label, Icon }) => (
                <a key={label} href={href} target="_blank" rel="noreferrer" aria-label={label} className="grid h-11 w-11 place-items-center rounded-full bg-white text-ink shadow-sm">
                  <Icon size={18} />
                </a>
              ))}
            </div>
          )}
          <div className="relative p-6 sm:p-8">
            <h1 className="font-display text-[34px] leading-[1.05] sm:text-[48px]">{tl(s.name)}</h1>
            {(tl(s.tagline) || tl(s.address)) && <p className="mt-2 max-w-2xl text-[15px] opacity-85 sm:text-[16px]">{tl(s.address) || tl(s.tagline)}</p>}
          </div>
        </section>

        {menu && (
          <section className="mt-8 sm:mt-10">
            <h2 className="font-display text-[38px] leading-[1.05] sm:text-[52px]">{tl(menu.name)}</h2>
            {tl(menu.description) && <p className="mt-2 max-w-2xl text-[17px] text-muted">{tl(menu.description)}</p>}
            <button type="button" onClick={onFull} className="mt-5 inline-flex items-center gap-2 border-b-2 border-ink pb-1 text-[16px] font-medium">
              {t('browseFull')}
              <Arrow size={17} />
            </button>
          </section>
        )}

        {s.orderMode === 'order' && (cart.table || cart.count > 0) && (
          <section className="mt-8 flex items-center justify-between gap-4 rounded-3xl border border-brand-line bg-brand-soft px-5 py-4">
            <div>
              {cart.table && (
                <p className="flex items-center gap-1.5 text-[13px] font-semibold uppercase tracking-wide text-brand">
                  <Armchair size={15} />
                  {t('table')} {cart.table}
                </p>
              )}
              <p className="mt-0.5 text-[17px]">
                {cart.count > 0 ? (
                  <>
                    <span className="font-medium tabular-nums">{money(sum.total, s, lang)}</span>
                    <span className="text-muted"> · {count(cart.count)}</span>
                  </>
                ) : (
                  <span className="text-muted">{t('emptyOrder')}</span>
                )}
              </p>
            </div>
            <button type="button" onClick={onOrder} className="h-11 shrink-0 rounded-full bg-brand px-5 text-[15px] font-medium text-brand-ink">
              {t('viewOrder')}
            </button>
          </section>
        )}

        {featured.length > 0 && (
          <section className="mt-10" aria-label={t('featured')}>
            <h2 className="font-display text-[26px]">{t('featured')}</h2>
            <div className="no-scrollbar -mx-4 mt-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6">
              {featured.map((i) => (
                <div key={i.id} className="flex w-[min(78vw,300px)] shrink-0 snap-start">
                  <ItemCard item={i} onOpen={onOpen} onQuickAdd={onQuickAdd} stacked />
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="mt-10 grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-3">
          {sections.map(({ cat, items }) => {
            const img = cat.image || items.find((i) => i.thumb || i.image)?.thumb || items.find((i) => i.image)?.image;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onCategory(cat.id)}
                className={`group relative isolate flex aspect-[4/3] flex-col justify-end overflow-hidden rounded-[24px] border border-line/70 text-start shadow-card ${
                  img ? 'text-white' : 'bg-brand-soft text-ink'
                }`}
              >
                {img ? (
                  <>
                    <img src={img} alt="" loading="lazy" className="absolute inset-0 -z-10 h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                    <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                  </>
                ) : (
                  <div className="absolute inset-0 -z-10 pb-16">
                    <Photo icon={cat.icon} alt="" iconSize={64} />
                  </div>
                )}
                <div className="p-5">
                  <h3 className="font-display text-[28px] leading-tight">{tl(cat.name)}</h3>
                  <p className={`mt-1 text-[14px] ${img ? 'opacity-85' : 'text-muted'}`}>{count(items.length)}</p>
                </div>
              </button>
            );
          })}
        </section>
      </main>
      <Footer />
    </>
  );
}

interface FullProps {
  menu: MenuType | undefined;
  target: string | null;
  headerRef: React.RefObject<HTMLElement>;
  onOpen: (item: Item) => void;
  onQuickAdd: (item: Item) => void;
  onMenu: (id: string) => void;
  setActiveCat: (id: string) => void;
}

export function FullMenu({ menu, target, headerRef, onOpen, onQuickAdd, onMenu, setActiveCat }: FullProps) {
  const { data } = useData();
  const { t, tl } = useLang();
  const sections = useSections(menu);
  const others = data.menus.filter((m) => !m.hidden && m.id !== menu?.id);

  // Jump to the chosen category once the sections are on screen.
  useEffect(() => {
    const id = target ?? sections[0]?.cat.id;
    if (!id) return;
    setActiveCat(id);
    requestAnimationFrame(() => scrollToCat(id, headerRef.current, 'auto'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menu?.id, target]);

  // Scroll spy: the pill follows the section under the header.
  useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const top = (headerRef.current?.getBoundingClientRect().bottom ?? 0) + 24;
        let current = sections[0]?.cat.id;
        for (const { cat } of sections) {
          const el = document.getElementById(`cat-${cat.id}`);
          if (el && el.getBoundingClientRect().top <= top) current = cat.id;
        }
        if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) current = sections[sections.length - 1]?.cat.id;
        if (current) setActiveCat(current);
      });
    };
    window.addEventListener('scroll', on, { passive: true });
    return () => {
      window.removeEventListener('scroll', on);
      cancelAnimationFrame(raf);
    };
  }, [sections, headerRef, setActiveCat]);

  return (
    <>
      <main className="mx-auto max-w-[1240px] px-4 pb-32 pt-2 sm:px-6">
        {sections.map(({ cat, items }) => (
          <section key={cat.id} id={`cat-${cat.id}`} className="pt-8" aria-label={tl(cat.name)}>
            <h2 className="font-display text-[32px] leading-tight sm:text-[38px]">{tl(cat.name)}</h2>
            {tl(cat.description) && <p className="mt-1 text-[15px] text-muted">{tl(cat.description)}</p>}
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((i) => (
                <ItemCard key={i.id} item={i} onOpen={onOpen} onQuickAdd={onQuickAdd} />
              ))}
            </div>
          </section>
        ))}
        {others.length > 0 && (
          <section className="mt-14">
            <h2 className="font-display text-[26px]">{t('otherMenus')}</h2>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {others.map((m) => (
                <button key={m.id} type="button" onClick={() => onMenu(m.id)} className="rounded-3xl border border-line bg-white p-5 text-start shadow-card">
                  <span className="block font-display text-[24px]">{tl(m.name)}</span>
                  {tl(m.description) && <span className="mt-1 block text-[14px] text-muted">{tl(m.description)}</span>}
                </button>
              ))}
            </div>
          </section>
        )}
      </main>
      <Footer />
    </>
  );
}

export function scrollToCat(id: string, header: HTMLElement | null, behavior: ScrollBehavior = 'smooth') {
  const el = document.getElementById(`cat-${id}`);
  if (!el) return;
  const offset = (header?.getBoundingClientRect().height ?? 0) + 8;
  window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - offset, behavior });
}

/** Category pills under the header, the active one kept in view. */
export function CategoryPills({ menu, active, onPick }: { menu: MenuType | undefined; active: string; onPick: (id: string) => void }) {
  const { tl } = useLang();
  const sections = useSections(menu);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const b = box.current;
    const el = b?.querySelector<HTMLElement>(`[data-cat="${active}"]`);
    if (!el || !b) return;
    const e = el.getBoundingClientRect();
    const r = b.getBoundingClientRect();
    b.scrollBy({ left: e.left + e.width / 2 - (r.left + r.width / 2), behavior: 'smooth' });
  }, [active]);
  return (
    <div className="border-t border-line bg-page/95">
      <div ref={box} className="no-scrollbar mx-auto flex max-w-[1240px] gap-2 overflow-x-auto px-4 py-2.5 sm:px-6">
        {sections.map(({ cat }) => {
          const on = cat.id === active;
          return (
            <button
              key={cat.id}
              type="button"
              data-cat={cat.id}
              onClick={() => onPick(cat.id)}
              aria-current={on}
              className={`h-11 shrink-0 rounded-full border px-4 text-[15px] transition ${on ? 'border-brand bg-brand text-brand-ink' : 'border-line bg-white text-ink'}`}
            >
              {tl(cat.name)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
