import { useMemo, useState } from 'react';
import { Search as SearchIcon } from 'lucide-react';
import type { Item } from '../types';
import { useData } from '../lib/store';
import { useLang } from '../lib/i18n';
import { money, norm } from '../lib/format';
import { CloseButton, Photo, useOverlay } from './ui';

export function visibleItems(data: ReturnType<typeof useData>['data']) {
  const shownCats = new Set(data.menus.filter((m) => !m.hidden).flatMap((m) => m.categoryIds));
  const cats = new Set(data.categories.filter((c) => !c.hidden && shownCats.has(c.id)).map((c) => c.id));
  return data.items.filter((i) => !i.hidden && cats.has(i.categoryId));
}

export default function Search({ onClose, onOpen }: { onClose: () => void; onOpen: (item: Item) => void }) {
  const { data } = useData();
  const { t, tl, lang } = useLang();
  const [q, setQ] = useState('');
  useOverlay(onClose);

  const all = useMemo(() => visibleItems(data), [data]);
  const results = useMemo(() => {
    const n = norm(q);
    if (!n) return all.filter((i) => i.featured || i.badges.includes('popular')).slice(0, 12);
    const words = n.split(/\s+/);
    return all.filter((i) => {
      const cat = data.categories.find((c) => c.id === i.categoryId);
      const hay = norm([i.name.ar, i.name.en, i.description.ar, i.description.en, cat?.name.ar, cat?.name.en].join(' '));
      return words.every((w) => hay.includes(w));
    });
  }, [q, all, data.categories]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-page" role="dialog" aria-modal="true" aria-label={t('search')}>
      <div className="safe-t border-b border-line bg-white">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          <label className="flex h-12 flex-1 items-center gap-3 rounded-full border border-line bg-[#f7f6f2] px-4 focus-within:border-brand">
            <SearchIcon size={19} className="text-muted" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('search')}
              className="h-full flex-1 bg-transparent outline-none"
              type="search"
              enterKeyHint="search"
            />
          </label>
          <CloseButton onClick={onClose} className="bg-[#f1f0eb] shadow-none" />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto">
        <ul className="mx-auto max-w-3xl px-4 py-3">
          {!q && results.length > 0 && <li className="px-1 pb-2 text-[14px] text-muted">{t('featured')}</li>}
          {results.map((i) => {
            const cat = data.categories.find((c) => c.id === i.categoryId);
            return (
              <li key={i.id}>
                <button type="button" onClick={() => onOpen(i)} className="flex w-full items-center gap-4 rounded-2xl p-2 text-start hover:bg-white">
                  <span className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl">
                    <Photo src={i.thumb || i.image} icon={i.icon} alt="" iconSize={26} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] font-medium">{tl(i.name)}</span>
                    <span className="block truncate text-[14px] text-muted">{tl(cat?.name)}</span>
                  </span>
                  <span className="shrink-0 text-[15px] tabular-nums">{money(i.price, data.settings, lang)}</span>
                </button>
              </li>
            );
          })}
          {q && results.length === 0 && <li className="py-16 text-center text-muted">{t('noResults')}</li>}
        </ul>
      </div>
    </div>
  );
}
