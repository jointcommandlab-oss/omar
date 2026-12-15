import { useEffect, useMemo, useRef } from 'react';
import { Armchair, ArrowLeft, ArrowRight, Sparkles } from 'lucide-react';
import type { Category, Item, MenuType } from '../types';
import { useData } from '../lib/store';
import { useLang } from '../lib/i18n';
import { useCart } from '../lib/cart';
import { money, totals } from '../lib/format';
import ItemCard from './ItemCard';
import { Photo } from './ui';
import { Footer, OpenStatus, socials } from './Welcome';
import { ArchPattern, CupArt } from './art';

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
  onAsk?: () => void;
}

export function MenuHome({ menu, onCategory, onFull, onOpen, onQuickAdd, onOrder, onAsk }: HomeProps) {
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
        <section className="relative isolate overflow-hidden rounded-[32px] bg-brand text-brand-ink shadow-card">
          {s.cover ? (
            <>
              <img src={s.cover} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" />
              <div className="absolute inset-0 -z-10 bg-gradient-to-t from-brand-deep/90 via-brand-deep/40 to-transparent" />
            </>
          ) : (
            <>
              <ArchPattern className="-z-10 opacity-[.08]" />
              <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_85%_30%,rgba(255,240,220,.18),transparent_55%)] rtl:bg-[radial-gradient(ellipse_at_15%_30%,rgba(255,240,220,.18),transparent_55%)]" />
            </>
          )}
          {links.length > 0 && (
            <div className="absolute end-4 top-4 flex gap-2">
              {links.map(({ href, label, Icon }) => (
                <a key={label} href={href} target="_blank" rel="noreferrer" aria-label={label} className="grid h-11 w-11 place-items-center rounded-full bg-white/15 backdrop-blur">
                  <Icon size={18} />
                </a>
              ))}
            </div>
          )}
          <div className={`grid min-h-[clamp(240px,40vw,380px)] items-end gap-6 p-6 sm:p-10 ${s.cover ? '' : 'sm:grid-cols-[minmax(0,1fr)_auto]'}`}>
            <div>
              <OpenStatus s={s} className="rounded-full bg-white/12 px-3.5 py-1.5 text-[14px]" />
              {tl(s.greeting) ? (
                <h1 className="mt-4 max-w-[16ch] text-balance font-display text-[36px] font-semibold leading-[1.25] sm:text-[54px]">{tl(s.greeting)}</h1>
              ) : (
                <h1 className="mt-4 font-display text-[44px] font-semibold leading-[1.02] sm:text-[64px]">{tl(s.name)}</h1>
              )}
              {(tl(s.tagline) || tl(s.address)) && <p className="mt-3 max-w-xl text-[16px] leading-relaxed opacity-85 sm:text-[18px]">{tl(s.tagline) || tl(s.address)}</p>}
              {onAsk && (
                <button type="button" onClick={onAsk} className="mt-6 inline-flex h-12 items-center gap-2 rounded-full bg-page px-5 text-[16px] font-semibold text-brand shadow-pop transition active:scale-[.98]">
                  <Sparkles size={18} />
                  {lang === 'ar' ? 'محتار؟ اسأل مساعدنا الذكي' : 'Not sure? Ask our AI barista'}
                </button>
              )}
            </div>
            {!s.cover && <CupArt className="hidden w-[180px] self-center text-[#ecdcc6] opacity-90 sm:block lg:w-[220px]" />}
          </div>
        </section>

        {menu && (
          <section className="mt-10 sm:mt-12">
            <h2 className="font-display text-[40px] font-semibold leading-[1.05] text-brand sm:text-[54px]">{tl(menu.name)}</h2>
            {tl(menu.description) && <p className="mt-2 max-w-2xl text-[17px] text-muted">{tl(menu.description)}</p>}
            <button type="button" onClick={onFull} className="mt-5 inline-flex items-center gap-2 border-b-2 border-brand pb-1 text-[16px] font-semibold text-brand">
              {t('browseFull')}
              <Arrow size={17} />
            </button>
          </section>
        )}

        {s.orderMode === 'order' && (cart.table || cart.count > 0) && (
          <section className="mt-8 flex items-center justify-between gap-4 rounded-3xl border border-brand-line bg-brand-soft px-5 py-4">
            <div>
              {cart.table && (
                <p className="flex items-center gap-1.5 text-[14px] font-semibold text-brand">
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
            <h2 className="font-display text-[28px] font-semibold">{t('featured')}</h2>
            <div className="no-scrollbar -mx-4 mt-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6">
              {featured.map((i, n) => (
                <div key={i.id} className="flex w-[min(46vw,236px)] shrink-0 snap-start sm:w-[236px]">
                  <ItemCard item={i} onOpen={onOpen} onQuickAdd={onQuickAdd} eager={n < 4} />
                </div>
              ))}
            </div>
          </section>
        )}

        {sections.length <= 2 ? (
          // A short menu: its dishes are right here, no need to open a section first.
          sections.map(({ cat, items }) => (
            <section key={cat.id} className="mt-10" aria-label={tl(cat.name)}>
              <h2 className="flex items-center gap-3 font-display text-[28px] font-semibold leading-tight sm:text-[32px]">
                {tl(cat.name)}
                <span className="h-px flex-1 bg-brand-line" aria-hidden />
              </h2>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
                {items.map((i) => (
                  <ItemCard key={i.id} item={i} onOpen={onOpen} onQuickAdd={onQuickAdd} />
                ))}
              </div>
            </section>
          ))
        ) : (
        <section className="mt-10" aria-label={t('sections')}>
            <h2 className="font-display text-[28px] font-semibold">{t('sections')}</h2>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
              {sections.map(({ cat, items }) => {
                const img = cat.image || items.find((i) => i.thumb)?.thumb || items.find((i) => i.image)?.image;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => onCategory(cat.id)}
                    className="group relative isolate block aspect-[4/5] overflow-hidden rounded-[24px] bg-sand text-start shadow-card ring-1 ring-line/70 transition duration-300 hover:-translate-y-0.5 hover:shadow-lg sm:rounded-[28px]"
                  >
                    <span className="absolute inset-0 -z-10">
                      <Photo src={img} icon={cat.icon} alt="" iconSize={58} className="group-hover:scale-[1.05]" />
                    </span>
                    {img && <span className="absolute inset-x-0 bottom-0 -z-10 h-[62%] bg-gradient-to-t from-[#1d0a0e]/90 via-[#1d0a0e]/45 to-transparent" aria-hidden />}
                    <span className={`absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3.5 sm:p-5 ${img ? 'text-white' : 'text-ink'}`}>
                      <span className="min-w-0">
                        <span className="block font-display text-[19px] font-semibold leading-tight sm:text-[25px]">{tl(cat.name)}</span>
                        <span className={`mt-1 block text-[13px] sm:text-[14px] ${img ? 'opacity-80' : 'text-muted'}`}>{count(items.length)}</span>
                      </span>
                      <span className={`hidden h-10 w-10 shrink-0 place-items-center rounded-full sm:grid ${img ? 'bg-white/20 backdrop-blur' : 'bg-brand-soft text-brand'}`}>
                        <Arrow size={18} />
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}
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
        {sections.map(({ cat, items }, k) => {
          const first = k === 0;
          return (
          <section key={cat.id} id={`cat-${cat.id}`} className="pt-8" aria-label={tl(cat.name)}>
            <h2 className="flex items-center gap-3 font-display text-[32px] font-semibold leading-tight text-brand sm:text-[40px]">
              {tl(cat.name)}
              <span className="h-px flex-1 bg-brand-line" aria-hidden />
            </h2>
            {tl(cat.description) && <p className="mt-1 text-[15px] text-muted">{tl(cat.description)}</p>}
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
              {items.map((i, n) => (
                <ItemCard key={i.id} item={i} onOpen={onOpen} onQuickAdd={onQuickAdd} eager={first && n < 4} />
              ))}
            </div>
          </section>
          );
        })}
        {others.length > 0 && (
          <section className="mt-14">
            <h2 className="font-display text-[28px] font-semibold">{t('otherMenus')}</h2>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {others.map((m) => (
                <button key={m.id} type="button" onClick={() => onMenu(m.id)} className="rounded-3xl border border-line bg-white p-5 text-start shadow-card transition hover:border-brand-line">
                  <span className="block font-display text-[26px] font-semibold text-brand">{tl(m.name)}</span>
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
    <div className="border-t border-line bg-white/90">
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
              className={`h-11 shrink-0 rounded-full border px-4 text-[15px] transition ${on ? 'border-brand bg-brand font-medium text-brand-ink' : 'border-line bg-page/60 text-ink'}`}
            >
              {tl(cat.name)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
