import { Facebook, Globe, Instagram, Lock, MapPin, Music2, Phone, Ghost, Sparkles, Star, type LucideIcon } from 'lucide-react';
import type { Settings } from '../types';
import { useData } from '../lib/store';
import { useLang } from '../lib/i18n';
import { useAI } from '../lib/ai';
import { useCart } from '../lib/cart';
import { openState } from '../lib/format';
import { ArchPattern, CupArt, Monogram, Wordmark } from './art';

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

export function OpenStatus({ s, className = '' }: { s: Settings; className?: string }) {
  const { t } = useLang();
  const st = openState(s.hours);
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <span className={`h-2 w-2 rounded-full ${st.open ? 'bg-[#6fd49a]' : 'bg-[#ff9a8f]'}`} />
      {st.open ? t('openNow') : t('closedNow')}
      {st.until && ` · ${st.open ? t('closesAt') : t('opensAt')} ${st.until}`}
    </span>
  );
}

export function Welcome({ onStart }: { onStart: () => void }) {
  const { data } = useData();
  const { t, tl, lang, setLang } = useLang();
  const { sample } = useAI();
  const { linkTable } = useCart();
  const s = data.settings;
  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-brand text-brand-ink">
      {s.cover ? (
        <>
          <img src={s.cover} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-b from-brand-deep/50 via-brand-deep/70 to-brand-deep/95" />
        </>
      ) : (
        <>
          <ArchPattern className="-z-10 opacity-[.07]" />
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_50%_38%,rgba(255,240,220,.16),transparent_62%)]" />
        </>
      )}
      <div className="safe-t relative flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
        {s.logo ? (
          <>
            <Monogram s={s} size={132} className="shadow-pop ring-4 ring-white/15" />
            <Wordmark s={s} size="lg" className="mt-6" />
          </>
        ) : (
          <>
            <CupArt className="w-[132px] text-[#ecdcc6] sm:w-[168px]" />
            <Wordmark s={s} className="mt-5" />
          </>
        )}
        {tl(s.tagline) && <p className="mt-5 max-w-md text-[17px] leading-relaxed opacity-85 sm:text-[19px]">{tl(s.tagline)}</p>}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <OpenStatus s={s} className="rounded-full bg-white/10 px-4 py-2 text-[15px]" />
          {linkTable && (
            <span className="rounded-full bg-page/90 px-4 py-2 text-[15px] font-semibold text-brand">
              {t('table')} {linkTable}
            </span>
          )}
        </div>
        <div className="mt-9 flex w-full max-w-sm flex-col gap-3">
          <button type="button" onClick={onStart} className="h-16 rounded-full bg-page text-[19px] font-semibold text-brand shadow-pop transition active:scale-[.98]">
            {t('viewMenu')}
          </button>
          <div className="flex rounded-full bg-white/10 p-1" role="group" aria-label="Language">
            {(['ar', 'en'] as const).map((l) => (
              <button
                key={l}
                type="button"
                lang={l}
                onClick={() => setLang(l)}
                aria-pressed={lang === l}
                className={`h-11 flex-1 rounded-full text-[16px] transition ${lang === l ? 'bg-white/20 font-semibold' : 'opacity-75'}`}
              >
                {l === 'ar' ? 'العربية' : 'English'}
              </button>
            ))}
          </div>
          {sample && (
            <p className="mt-2 flex items-center justify-center gap-2 text-[14px] opacity-80">
              <Sparkles size={15} />
              {lang === 'ar' ? 'جديد: مساعد ذكي يقترح عليك من المنيو' : 'New: an AI barista to help you choose'}
            </p>
          )}
        </div>
      </div>
      <div className="safe-b relative flex items-center justify-center gap-3 px-6">
        {socials(s).map(({ href, label, Icon }) => (
          <a key={label} href={href} target="_blank" rel="noreferrer" aria-label={label} className="grid h-11 w-11 place-items-center rounded-full bg-white/10">
            <Icon size={19} />
          </a>
        ))}
        <a href="#admin" aria-label={t('staff')} className="grid h-11 w-11 place-items-center rounded-full opacity-35">
          <Lock size={16} />
        </a>
      </div>
    </div>
  );
}

export function Footer() {
  const { data } = useData();
  const { t, tl } = useLang();
  const s = data.settings;
  const links = socials(s);
  return (
    <footer className="relative isolate mt-16 overflow-hidden bg-brand text-brand-ink">
      <ArchPattern className="-z-10 opacity-[.06]" />
      <div className="mx-auto grid max-w-[1240px] gap-8 px-4 py-12 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] sm:px-6">
        <div>
          <div className="flex items-center gap-3">
            <Monogram s={s} size={48} className="!bg-page !text-brand" />
            <h2 className="font-display text-[28px]">{tl(s.name)}</h2>
          </div>
          <h3 className="mt-6 text-[15px] font-semibold opacity-90">{t('goodToKnow')}</h3>
          {tl(s.goodToKnow) && <p className="mt-1 max-w-prose whitespace-pre-line leading-relaxed opacity-80">{tl(s.goodToKnow)}</p>}
          {tl(s.address) && (
            <p className="mt-4 flex items-start gap-2 opacity-80">
              <MapPin size={18} className="mt-1 shrink-0" />
              {tl(s.address)}
            </p>
          )}
          {s.phone.trim() && (
            <p className="mt-2 flex items-center gap-2 opacity-80">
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
              <h3 className="text-[15px] font-semibold opacity-90">{t('followUs')}</h3>
              <div className="flex flex-wrap gap-2">
                {links.map(({ href, label, Icon }) => (
                  <a key={label} href={href} target="_blank" rel="noreferrer" aria-label={label} className="grid h-11 w-11 place-items-center rounded-full bg-white/10">
                    <Icon size={19} />
                  </a>
                ))}
              </div>
            </>
          )}
          {s.reviewUrl.trim() && (
            <a href={links.find((l) => l.label === 'Review')?.href} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center gap-2 rounded-full bg-page px-5 font-medium text-brand">
              <Star size={17} />
              {t('leaveReview')}
            </a>
          )}
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-3 px-4 py-4 text-[13px] opacity-75 sm:px-6">
          <span>
            © {new Date().getFullYear()} {tl(s.name)}
            {data.isSample && <span className="ms-2 rounded-full bg-white/15 px-2 py-0.5">{t('sampleNote')}</span>}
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
