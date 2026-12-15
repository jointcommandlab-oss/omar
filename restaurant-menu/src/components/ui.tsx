import { useEffect, useRef, type ReactNode } from 'react';
import { Minus, Plus, Trash2, X } from 'lucide-react';
import { foodIcon } from '../lib/icons';
import { useLang } from '../lib/i18n';

/** Dish or category photo, or a calm placeholder with a food icon. */
export function Photo({ src, icon, alt, className = '', iconSize = 56 }: { src?: string; icon?: string; alt: string; className?: string; iconSize?: number }) {
  if (src) return <img src={src} alt={alt} loading="lazy" decoding="async" className={`h-full w-full object-cover ${className}`} draggable={false} />;
  const Icon = foodIcon(icon);
  return (
    <div className={`grid h-full w-full place-items-center bg-brand-soft ${className}`} role="img" aria-label={alt}>
      <Icon size={iconSize} strokeWidth={1.1} className="text-brand opacity-60" aria-hidden />
    </div>
  );
}

/** Closes on Escape and locks the page scroll while open. */
export function useOverlay(onClose: () => void) {
  const cb = useRef(onClose);
  cb.current = onClose;
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && cb.current();
    document.addEventListener('keydown', key);
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', key);
      html.style.overflow = prev;
    };
  }, []);
}

/** Centered dialog on tablets, bottom sheet on phones. */
export function Sheet({ onClose, children, label, wide = false }: { onClose: () => void; children: ReactNode; label: string; wide?: boolean }) {
  useOverlay(onClose);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={label}>
      <button type="button" aria-label="close" tabIndex={-1} className="anim-fade absolute inset-0 bg-black/45" onClick={onClose} />
      <div
        className={`anim-rise relative flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-white shadow-pop sm:max-h-[90dvh] sm:rounded-[28px] ${
          wide ? 'sm:max-w-3xl' : 'sm:max-w-2xl'
        }`}
      >
        {children}
      </div>
    </div>
  );
}

export function CloseButton({ onClick, className = '' }: { onClick: () => void; className?: string }) {
  const { t } = useLang();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t('close')}
      className={`grid h-11 w-11 place-items-center rounded-full bg-white/90 text-ink shadow-sm backdrop-blur transition hover:bg-white ${className}`}
    >
      <X size={20} />
    </button>
  );
}

export function Stepper({ qty, onChange, min = 1, trash = false, size = 'md' }: { qty: number; onChange: (n: number) => void; min?: number; trash?: boolean; size?: 'sm' | 'md' }) {
  const { t } = useLang();
  const h = size === 'sm' ? 'h-10' : 'h-12';
  const showTrash = trash && qty <= 1;
  return (
    <div className={`inline-flex ${h} items-center rounded-full border border-ink/80 bg-white`}>
      <button
        type="button"
        className={`grid ${h} ${size === 'sm' ? 'w-10' : 'w-11'} place-items-center rounded-full disabled:opacity-30`}
        onClick={() => onChange(qty - 1)}
        disabled={!trash && qty <= min}
        aria-label={showTrash ? t('remove') : '−'}
      >
        {showTrash ? <Trash2 size={17} /> : <Minus size={17} />}
      </button>
      <span className="w-7 text-center text-[15px] font-medium tabular-nums">{qty}</span>
      <button type="button" className={`grid ${h} ${size === 'sm' ? 'w-10' : 'w-11'} place-items-center rounded-full`} onClick={() => onChange(qty + 1)} aria-label="+">
        <Plus size={17} />
      </button>
    </div>
  );
}

export function Confirm({ text, onYes, onNo, yes, danger = true }: { text: string; onYes: () => void; onNo: () => void; yes?: string; danger?: boolean }) {
  const { t } = useLang();
  useOverlay(onNo);
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center p-6" role="alertdialog" aria-modal="true" aria-label={text}>
      <button type="button" tabIndex={-1} aria-label="close" className="anim-fade absolute inset-0 bg-black/40" onClick={onNo} />
      <div className="anim-rise relative w-full max-w-sm rounded-3xl bg-white p-6 shadow-pop">
        <p className="text-lg font-medium leading-relaxed">{text}</p>
        <div className="mt-6 flex gap-3">
          <button type="button" onClick={onNo} className="h-12 flex-1 rounded-full border border-line font-medium">
            {t('cancel')}
          </button>
          <button
            type="button"
            onClick={onYes}
            className={`h-12 flex-1 rounded-full font-medium ${danger ? 'bg-[#b3261e] text-white' : 'bg-brand text-brand-ink'}`}
          >
            {yes ?? t('confirm')}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Toast({ text }: { text: string }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-24 z-[80] flex justify-center px-4" role="status" aria-live="polite">
      <div className="anim-rise rounded-full bg-ink px-5 py-3 text-[15px] text-white shadow-pop">{text}</div>
    </div>
  );
}
