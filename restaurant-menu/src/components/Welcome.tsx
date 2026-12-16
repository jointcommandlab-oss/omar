import { useRef } from 'react';
import { Facebook, Globe, Instagram, Lock, MapPin, Music2, Phone, Ghost, ReceiptText, Sparkles, Star, type LucideIcon } from 'lucide-react';
import type { Lang, Settings } from '../types';
import { useData } from '../lib/store';
import { publicSite } from '../lib/claude';
import { staffDevice } from '../lib/pin';
import { useLang } from '../lib/i18n';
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

/** How long each word takes to be written, and when it starts (seconds). */
export function writeTiming(words: string[], start = 0.5) {
  let at = start;
  const out = words.map((w) => {
    const dur = Math.min(0.8, 0.24 + [...w].length * 0.07);
    const t = { delay: at, dur };
    at += dur * 0.86;
    return t;
  });
  return { words: out, end: at };
}

/**
 * The welcome line, written word by word in the reading direction by a point of
 * light, then lit from behind. Words of the café's name are picked out in gold.
 */
function Greeting({ text, name, onLang }: { text: string; name: string; onLang: Lang }) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const bare = (w: string) => w.replace(/[\u064B-\u0652\u0640.,،!؟?—–-]/g, '').toLowerCase();
  const brand = new Set(name.split(/\s+/).map(bare).filter(Boolean));
  const { words: timing, end } = writeTiming(words);
  return (
    <div className="relative isolate">
      <span className="greet-glow absolute left-1/2 top-1/2 -z-10 h-[220%] w-[130%] -translate-x-1/2 -translate-y-1/2" style={{ animationDelay: `${end - 0.5}s` }} aria-hidden />
      <h1
        data-testid="greeting"
        aria-label={text}
        className={`greet ${onLang === 'ar' ? 'greet-rtl' : 'greet-ltr'} mx-auto max-w-[17ch] text-balance font-display font-semibold leading-[1.32] text-[clamp(38px,10.5vw,78px)]`}
      >
        {words.map((w, i) => (
          <span key={i} aria-hidden>
            <span className="relative inline-block">
              <span
                className={`greet-word inline-block ${brand.has(bare(w)) ? 'text-[#f0d6ad]' : ''}`}
                style={{ animationDelay: `${timing[i].delay}s`, animationDuration: `${timing[i].dur}s` }}
              >
                {w}
              </span>
              <i className="greet-pen" style={{ animationDelay: `${timing[i].delay}s`, animationDuration: `${timing[i].dur}s` }} />
            </span>
            {i < words.length - 1 ? ' ' : ''}
          </span>
        ))}
      </h1>
      <svg viewBox="0 0 240 26" className="greet-line mx-auto mt-3 h-[22px] w-[min(62vw,280px)] text-[#f0d6ad]" fill="none" aria-hidden style={{ animationDelay: `${end}s` }}>
        <path
          pathLength={1}
          d="M6 15c38-9 76-9 106-3 6 1 9 5 8 8-1 4-7 4-8 0-1-5 3-9 9-10 34-6 72-5 113 4"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          style={{ animationDelay: `${end}s` }}
        />
      </svg>
    </div>
  );
}

/** Soft points of warm light drifting behind the welcome: the café's lamps. */
function Lights() {
  const dots = [
    [8, 16, 150, 0],
    [84, 10, 190, 2.4],
    [70, 62, 130, 1.2],
    [14, 74, 210, 3.6],
    [46, 36, 110, 4.4],
    [92, 86, 160, 0.8],
  ];
  return (
    <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden>
      {dots.map(([x, y, size, delay], i) => (
        <span key={i} className="lamp absolute rounded-full" style={{ left: `${x}%`, top: `${y}%`, width: size, height: size, animationDelay: `${delay}s` }} />
      ))}
    </div>
  );
}

/** `due`: what the guest's table still owes, as text; with it, paying the bill is one tap from here. */
export function Welcome({ onStart, due = '', onBill }: { onStart: () => void; due?: string; onBill?: () => void }) {
  const { data, mode, role } = useData();
  // The staff entrance: the owner alone inside Claude. On a public site guests do not see it; a device
  // that has opened the panel before does (the first time: #admin after the link, or five taps on the © line).
  const staffDoor = mode === 'cloud' ? role === 'owner' : !publicSite() || staffDevice();
  const { t, tl, lang, setLang } = useLang();
  const { linkTable } = useCart();
  const s = data.settings;
  const greeting = tl(s.greeting);
  const otherName = lang === 'ar' ? s.name.en : s.name.ar;
  const after = (n: number) => ({ animationDelay: `${0.35 + n * 0.12}s` });
  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-brand text-brand-ink">
      {s.cover ? (
        <>
          <img src={s.cover} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-b from-brand-deep/50 via-brand-deep/70 to-brand-deep/95" />
        </>
      ) : (
        <>
          <div className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(var(--brand-rgb))_0%,rgb(var(--brand-deep-rgb))_100%)]" />
          <ArchPattern className="-z-10 opacity-[.07]" />
          <Lights />
        </>
      )}
      <div className="safe-t relative flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
        {s.logo ? (
          <Monogram s={s} size={116} className="anim-rise shadow-pop ring-4 ring-white/15" />
        ) : (
          <CupArt className="anim-rise w-[104px] text-[#ecdcc6] sm:w-[136px]" />
        )}
        {greeting ? (
          <div key={lang} className="mt-6 w-full">
            <Greeting text={greeting} name={`${s.name.ar} ${s.name.en}`} onLang={lang} />
            {otherName && !greeting.includes(otherName) && (
              <p lang={lang === 'ar' ? 'en' : 'ar'} style={after(2)} className={`anim-rise mt-3 font-display text-[18px] opacity-75 sm:text-[22px] ${lang === 'ar' ? 'tracking-[.34em]' : ''}`}>
                {otherName}
              </p>
            )}
          </div>
        ) : (
          <Wordmark s={s} size={s.logo ? 'lg' : 'xl'} className="mt-5" />
        )}
        {tl(s.tagline) && (
          <p style={after(3)} className="anim-rise mt-5 max-w-md text-[16px] leading-relaxed opacity-80 sm:text-[18px]">
            {tl(s.tagline)}
          </p>
        )}
        <div style={after(4)} className="anim-rise mt-5 flex flex-wrap items-center justify-center gap-2">
          <OpenStatus s={s} className="rounded-full bg-white/10 px-4 py-2 text-[15px]" />
          {linkTable && (
            <span className="rounded-full bg-page/90 px-4 py-2 text-[15px] font-semibold text-brand">
              {t('table')} {linkTable}
            </span>
          )}
        </div>
        <div style={after(1)} className="anim-rise mt-8 flex w-full max-w-sm flex-col gap-3">
          {due && onBill && (
            <button
              type="button"
              onClick={onBill}
              data-testid="welcome-pay"
              className="flex h-16 items-center justify-between gap-3 rounded-full bg-[#1d1113] ps-6 pe-5 text-start text-white shadow-pop ring-1 ring-white/20 transition active:scale-[.98]"
            >
              <span className="flex items-center gap-2.5 text-[18px] font-semibold">
                <ReceiptText size={20} />
                {t('payBill')}
              </span>
              <span className="text-[18px] font-semibold tabular-nums">{due}</span>
            </button>
          )}
          <button type="button" onClick={onStart} className="cta-shine relative h-16 overflow-hidden rounded-full bg-page text-[19px] font-semibold text-brand shadow-pop transition active:scale-[.98]">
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
          <p className="mt-2 flex items-center justify-center gap-2 text-[14px] opacity-80">
            <Sparkles size={15} />
            {lang === 'ar' ? 'مساعد ذكي يقترح عليك من المنيو' : 'A smart assistant helps you choose'}
          </p>
        </div>
      </div>
      <div className="safe-b relative flex items-center justify-center gap-3 px-6">
        {socials(s).map(({ href, label, Icon }) => (
          <a key={label} href={href} target="_blank" rel="noreferrer" aria-label={label} className="grid h-11 w-11 place-items-center rounded-full bg-white/10">
            <Icon size={19} />
          </a>
        ))}
        {staffDoor && (
          <a href="#admin" aria-label={t('staff')} className="grid h-11 w-11 place-items-center rounded-full opacity-35">
            <Lock size={16} />
          </a>
        )}
      </div>
    </div>
  );
}

export function Footer() {
  const { data, mode, role } = useData();
  // The staff entrance: the owner alone inside Claude. On a public site guests do not see it; a device
  // that has opened the panel before does (the first time: #admin after the link, or five taps on the © line).
  const staffDoor = mode === 'cloud' ? role === 'owner' : !publicSite() || staffDevice();
  const { t, tl } = useLang();
  const s = data.settings;
  const links = socials(s);
  // Five quick taps on the © line open the panel: the owner's way in on a device that has no lock yet.
  const taps = useRef<number[]>([]);
  const staffTap = () => {
    const now = Date.now();
    taps.current = [...taps.current.filter((at) => now - at < 3000), now];
    if (taps.current.length >= 5) {
      taps.current = [];
      location.hash = '#admin';
    }
  };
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
          <span onClick={staffTap}>
            © {new Date().getFullYear()} {tl(s.name)}
          </span>
          {staffDoor && (
            <a href="#admin" className="flex items-center gap-1.5 py-2">
              <Lock size={13} />
              {t('staff')}
            </a>
          )}
        </div>
      </div>
    </footer>
  );
}
