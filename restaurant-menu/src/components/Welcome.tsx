import { useId } from 'react';
import { Facebook, Globe, Instagram, Lock, MapPin, Music2, Phone, Ghost, Star, type LucideIcon } from 'lucide-react';
import type { Settings } from '../types';
import { useData } from '../lib/store';
import { useLang } from '../lib/i18n';
import { openState } from '../lib/format';

export function socials(s: Settings): { href: string; label: string; Icon: LucideIcon }[] {
  const out: { href: string; label: string; Icon: LucideIcon }[] = [];
  const url = (v: string, base: string) => (/^https?:\/\//.test(v) ? v : `${base}${v.replace(/^@/, '')}`);
  if (s.instagram.trim()) out.push({ href: url(s.instagram.trim(), 'https://instagram.com/'), label: 'Instagram', Icon: Instagram });
  if (s.facebook.trim()) out.push({ href: url(s.facebook.trim(), 'https://facebook.com/'), label: 'Facebook', Icon: Facebook });
  if (s.tiktok.trim()) out.push({ href: url(s.tiktok.trim(), 'https://www.tiktok.com/@'), label: 'TikTok', Icon: Music2 });
  if (s.snapchat.trim()) out.push({ href: url(s.snapchat.trim(), 'https://www.snapchat.com/add/'), label: 'Snapchat', Icon: Ghost });
  if (s.website.trim()) out.push({ href: url(s.website.trim(), 'https://'), label: 'Website', Icon: Globe });
  if (s.mapsUrl.trim()) out.push({ href: url(s.mapsUrl.trim(), 'https://'), label: 'Maps', Icon: MapPin });
  if (s.reviewUrl.trim()) out.push({ href: url(s.reviewUrl.trim(), 'https://'), label: 'Review', Icon: Star });
  return out;
}

export function Welcome({ onStart }: { onStart: () => void }) {
  const { data } = useData();
  const { t, tl, lang, setLang } = useLang();
  const s = data.settings;
  const st = openState(s.hours);
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-brand text-brand-ink">
      {s.cover && <img src={s.cover} alt="" className="absolute inset-0 h-full w-full object-cover" />}
      <div className={`absolute inset-0 ${s.cover ? 'bg-gradient-to-b from-black/30 via-black/45 to-black/75' : ''}`} />
      {!s.cover && <Pattern />}
      <div className={`safe-t relative flex flex-1 flex-col items-center justify-center px-6 text-center ${s.cover ? 'text-white' : ''}`}>
        {s.logo ? (
          <img src={s.logo} alt={tl(s.name)} className="max-h-36 w-auto max-w-[min(70%,320px)] object-contain drop-shadow" />
        ) : (
          <h1 className="font-display text-[56px] leading-none sm:text-[84px]">{tl(s.name)}</h1>
        )}
        {s.logo && <h1 className="mt-6 font-display text-[34px] leading-tight sm:text-[44px]">{tl(s.name)}</h1>}
        {tl(s.tagline) && <p className="mt-4 max-w-md text-[18px] opacity-85">{tl(s.tagline)}</p>}
        <p className="mt-3 flex items-center gap-2 text-[15px] opacity-85">
          <span className={`h-2 w-2 rounded-full ${st.open ? 'bg-[#5fd38d]' : 'bg-[#ff8a80]'}`} />
          {st.open ? t('openNow') : t('closedNow')}
          {st.until && ` · ${st.open ? t('closesAt') : t('opensAt')} ${st.until}`}
        </p>
        <div className="mt-10 flex w-full max-w-sm flex-col gap-3">
          <button type="button" onClick={onStart} className="h-16 rounded-full bg-white text-[19px] font-medium text-ink shadow-pop transition active:scale-[.98]">
            {t('viewMenu')}
          </button>
          <div className="flex gap-3">
            {(['ar', 'en'] as const).map((l) => (
              <button
                key={l}
                type="button"
                lang={l}
                onClick={() => setLang(l)}
                aria-pressed={lang === l}
                className={`h-12 flex-1 rounded-full border text-[16px] transition ${
                  lang === l ? 'border-white bg-white/20 font-medium' : 'border-white/40 opacity-80'
                } ${s.cover ? 'text-white' : ''}`}
              >
                {l === 'ar' ? 'العربية' : 'English'}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className={`safe-b relative flex items-center justify-center gap-3 px-6 ${s.cover ? 'text-white' : ''}`}>
        {socials(s).map(({ href, label, Icon }) => (
          <a key={label} href={href} target="_blank" rel="noreferrer" aria-label={label} className="grid h-11 w-11 place-items-center rounded-full bg-white/15">
            <Icon size={19} />
          </a>
        ))}
        <a href="#admin" aria-label={t('staff')} className="grid h-11 w-11 place-items-center rounded-full opacity-40">
          <Lock size={16} />
        </a>
      </div>
    </div>
  );
}

/** Soft line pattern for a welcome screen without a cover photo. */
export function Pattern() {
  const id = `pat${useId().replace(/:/g, '')}`;
  return (
    <svg className="absolute inset-0 h-full w-full opacity-[.09]" aria-hidden>
      <defs>
        <pattern id={id} width="72" height="72" patternUnits="userSpaceOnUse">
          <circle cx="36" cy="36" r="22" fill="none" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="36" cy="36" r="13" fill="none" stroke="currentColor" strokeWidth="1.2" />
          <path d="M0 0l8 8M72 0l-8 8M0 72l8-8M72 72l-8-8" stroke="currentColor" strokeWidth="1.2" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

export function Footer() {
  const { data } = useData();
  const { t, tl } = useLang();
  const s = data.settings;
  const links = socials(s);
  return (
    <footer className="mt-16 border-t border-line bg-white">
      <div className="mx-auto grid max-w-[1240px] gap-8 px-4 py-10 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] sm:px-6">
        <div>
          <h2 className="font-display text-[24px]">{t('goodToKnow')}</h2>
          {tl(s.goodToKnow) && <p className="mt-2 max-w-prose whitespace-pre-line leading-relaxed text-muted">{tl(s.goodToKnow)}</p>}
          {tl(s.address) && (
            <p className="mt-4 flex items-start gap-2 text-muted">
              <MapPin size={18} className="mt-1 shrink-0" />
              {tl(s.address)}
            </p>
          )}
          {s.phone.trim() && (
            <p className="mt-2 flex items-center gap-2 text-muted">
              <Phone size={18} />
              <a href={`tel:${s.phone.replace(/\s/g, '')}`} dir="ltr">
                {s.phone}
              </a>
            </p>
          )}
        </div>
        <div className="space-y-4">
          {links.length > 0 && (
            <>
              <h2 className="font-display text-[24px]">{t('followUs')}</h2>
              <div className="flex flex-wrap gap-2">
                {links.map(({ href, label, Icon }) => (
                  <a key={label} href={href} target="_blank" rel="noreferrer" aria-label={label} className="grid h-11 w-11 place-items-center rounded-full border border-line">
                    <Icon size={19} />
                  </a>
                ))}
              </div>
            </>
          )}
          {s.reviewUrl.trim() && (
            <a href={links.find((l) => l.label === 'Review')?.href} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-5 text-brand-ink">
              <Star size={17} />
              {t('leaveReview')}
            </a>
          )}
        </div>
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-3 px-4 py-4 text-[13px] text-muted sm:px-6">
          <span>
            © {new Date().getFullYear()} {tl(s.name)}
            {data.isSample && <span className="ms-2 rounded-full bg-[#fff3cd] px-2 py-0.5 text-[#7a5a00]">{t('sampleNote')}</span>}
          </span>
          <a href="#admin" className="flex items-center gap-1.5 py-2">
            <Lock size={13} />
            {t('staff')}
          </a>
        </div>
      </div>
    </footer>
  );
}
