import { useId } from 'react';
import type { Settings } from '../types';
import { foodIcon } from '../lib/icons';
import { useLang } from '../lib/i18n';

/** Repeating Gulf arch pattern, drawn in currentColor. */
export function ArchPattern({ className = 'opacity-[.10]' }: { className?: string }) {
  const id = `arch${useId().replace(/:/g, '')}`;
  return (
    <svg className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} aria-hidden>
      <defs>
        <pattern id={id} width="64" height="88" patternUnits="userSpaceOnUse">
          <path d="M8 88V40a24 24 0 0 1 48 0v48" fill="none" stroke="currentColor" strokeWidth="1.3" />
          <path d="M18 88V44a14 14 0 0 1 28 0v44" fill="none" stroke="currentColor" strokeWidth="1" />
          <circle cx="32" cy="10" r="2" fill="currentColor" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

/** A line-drawn cup of coffee with rising steam. */
export function CupArt({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 220" className={className} fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <g className="steam">
        <path d="M92 70c-12-14 12-22 0-38s10-24 4-30" />
        <path d="M120 64c-12-14 12-22 0-38s10-22 4-26" />
        <path d="M148 70c-12-14 12-22 0-38s10-24 4-30" />
      </g>
      <path d="M52 96h136v26c0 36-30 62-68 62s-68-26-68-62z" />
      <path d="M188 108h10a20 20 0 0 1 0 40h-16" />
      <ellipse cx="120" cy="198" rx="92" ry="12" />
      <path d="M70 112c4 24 22 44 50 48" opacity=".55" />
    </svg>
  );
}

/** Short mark for small spaces: "OFF" from "OFF CAFE", else the first word. */
export function monogram(s: Settings) {
  const w = (s.name.en || s.name.ar || '').trim().split(/\s+/)[0] ?? '';
  return w.length <= 4 ? w.toUpperCase() : w.slice(0, 1).toUpperCase();
}

/** Round badge with the café mark (or the uploaded logo). */
export function Monogram({ s, size = 44, className = '' }: { s: Settings; size?: number; className?: string }) {
  if (s.logo) {
    return (
      <span className={`block shrink-0 overflow-hidden rounded-full bg-white ${className}`} style={{ width: size, height: size }}>
        <img src={s.logo} alt="" className="h-full w-full object-contain" />
      </span>
    );
  }
  const m = monogram(s);
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full bg-brand font-display font-bold text-brand-ink ${className}`}
      style={{ width: size, height: size, fontSize: size * (m.length > 2 ? 0.3 : 0.42) }}
      aria-hidden
    >
      <span lang="en" className="leading-none">{m}</span>
    </span>
  );
}

/** The café name set as a wordmark: main language large, the other small beneath. */
export function Wordmark({ s, className = '', size = 'xl' }: { s: Settings; className?: string; size?: 'xl' | 'lg' }) {
  const { lang, tl } = useLang();
  const other = lang === 'ar' ? s.name.en : s.name.ar;
  const big = size === 'xl' ? 'text-[64px] sm:text-[92px]' : 'text-[40px] sm:text-[56px]';
  return (
    <div className={`text-center ${className}`}>
      <h1 className={`font-display font-semibold leading-[1.02] ${big}`}>{tl(s.name)}</h1>
      {other && other !== tl(s.name) && (
        <p lang={lang === 'ar' ? 'en' : 'ar'} className={`mt-2 font-display opacity-80 ${size === 'xl' ? 'text-[22px] sm:text-[28px]' : 'text-[18px]'} ${lang === 'ar' ? 'tracking-[.2em]' : ''}`}>
          {other}
        </p>
      )}
    </div>
  );
}

/** Placeholder for a dish or category without a photo: an arch window framing a drawn icon. */
export function ArtTile({ icon, label, iconSize = 56, className = '' }: { icon?: string; label: string; iconSize?: number; className?: string }) {
  const Icon = foodIcon(icon);
  return (
    <div className={`relative grid h-full w-full place-items-center overflow-hidden bg-sand ${className}`} role="img" aria-label={label}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMax meet" className="absolute inset-x-0 bottom-0 h-[86%] w-full text-page" aria-hidden>
        <path d="M18 100V46a32 32 0 0 1 64 0v54z" fill="currentColor" />
        <path d="M18 100V46a32 32 0 0 1 64 0v54" fill="none" stroke="var(--brand)" strokeOpacity=".18" strokeWidth=".8" />
      </svg>
      <Icon size={iconSize} strokeWidth={1.05} className="relative mt-[12%] text-brand" aria-hidden />
    </div>
  );
}
