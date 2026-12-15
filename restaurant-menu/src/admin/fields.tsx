import { useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ImagePlus, Loader2, Trash2 } from 'lucide-react';
import type { L } from '../types';
import { useA } from '../lib/i18n';
import { useOverlay, CloseButton } from '../components/ui';

export const inputCls =
  'h-12 w-full rounded-xl border border-line bg-white px-3.5 text-[16px] outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-line';

export function Field({ label, hint, children, className = '' }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-[14px] font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[13px] text-muted">{hint}</span>}
    </label>
  );
}

/** Arabic and English side by side. */
export function TextPair({ label, value, onChange, multiline = false, required = false }: { label: string; value: L; onChange: (v: L) => void; multiline?: boolean; required?: boolean }) {
  const a = useA();
  const Tag = multiline ? 'textarea' : 'input';
  const cls = multiline ? `${inputCls} h-auto min-h-[84px] py-3 leading-relaxed` : inputCls;
  return (
    <fieldset>
      <legend className="mb-1.5 text-[14px] font-medium">
        {label}
        {required && <span className="text-[#b3261e]"> *</span>}
      </legend>
      <div className="grid gap-2 sm:grid-cols-2">
        <Tag
          dir="rtl"
          lang="ar"
          className={cls}
          value={value.ar}
          placeholder={a('بالعربية', 'Arabic')}
          onChange={(e) => onChange({ ...value, ar: e.target.value })}
          rows={multiline ? 3 : undefined}
        />
        <Tag
          dir="ltr"
          lang="en"
          className={cls}
          value={value.en}
          placeholder={a('بالإنجليزية', 'English')}
          onChange={(e) => onChange({ ...value, en: e.target.value })}
          rows={multiline ? 3 : undefined}
        />
      </div>
    </fieldset>
  );
}

export function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-4">
      <span>
        <span className="block text-[15px] font-medium">{label}</span>
        {hint && <span className="block text-[13px] text-muted">{hint}</span>}
      </span>
      <span className="relative inline-flex shrink-0">
        <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-8 w-14 rounded-full bg-[#d6d4cc] transition peer-checked:bg-brand peer-focus-visible:ring-2 peer-focus-visible:ring-brand" />
        <span className="absolute start-1 top-1 h-6 w-6 rounded-full bg-white shadow transition peer-checked:translate-x-6 rtl:peer-checked:-translate-x-6" />
      </span>
    </label>
  );
}

export function NumberInput({ value, onChange, min = 0, step = 1, suffix, className = '' }: { value: number | undefined; onChange: (v: number | undefined) => void; min?: number; step?: number; suffix?: string; className?: string }) {
  return (
    <span className={`relative block ${className}`}>
      <input
        type="number"
        inputMode="decimal"
        min={min}
        step={step}
        dir="ltr"
        className={`${inputCls} ${suffix ? 'pe-14' : ''}`}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value === '' ? undefined : Math.max(min, Number(e.target.value)))}
      />
      {suffix && <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-[14px] text-muted">{suffix}</span>}
    </span>
  );
}

/** Photo picker: takes a file from the iPad's photos or camera roll, shrinks it, hands back a data URL. */
export function ImageInput({
  label,
  value,
  onFile,
  onClear,
  aspect = 'aspect-[16/10] max-w-md',
  contain = false,
  hint,
}: {
  label: string;
  value?: string;
  onFile: (f: File) => Promise<void>;
  onClear: () => void;
  aspect?: string;
  contain?: boolean;
  hint?: string;
}) {
  const a = useA();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const pick = async (f?: File | null) => {
    if (!f) return;
    setBusy(true);
    setErr('');
    try {
      await onFile(f);
    } catch {
      setErr(a('تعذّر فتح الصورة. جرّب صورة JPG أو PNG.', 'Could not open this photo. Try a JPG or PNG.'));
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = '';
    }
  };
  return (
    <div>
      <span className="mb-1.5 block text-[14px] font-medium">{label}</span>
      <div
        className={`relative ${aspect} w-full overflow-hidden rounded-2xl border-2 border-dashed border-line bg-[#f7f6f2]`}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          pick(e.dataTransfer.files?.[0]);
        }}
      >
        {value ? (
          <img src={value} alt="" className={`h-full w-full ${contain ? 'object-contain p-3' : 'object-cover'}`} />
        ) : (
          <button type="button" onClick={() => ref.current?.click()} className="grid h-full w-full place-items-center text-muted">
            <span className="flex flex-col items-center gap-2 text-[15px]">
              <ImagePlus size={30} strokeWidth={1.5} />
              {a('اختر صورة', 'Choose a photo')}
            </span>
          </button>
        )}
        {busy && (
          <span className="absolute inset-0 grid place-items-center bg-white/70">
            <Loader2 className="animate-spin" />
          </span>
        )}
      </div>
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={() => ref.current?.click()} className="h-10 rounded-full border border-line bg-white px-4 text-[14px]">
          {value ? a('تغيير الصورة', 'Replace') : a('رفع صورة', 'Upload')}
        </button>
        {value && (
          <button type="button" onClick={onClear} className="h-10 rounded-full px-4 text-[14px] text-[#b3261e]">
            {a('إزالة', 'Remove')}
          </button>
        )}
      </div>
      {hint && <p className="mt-1 text-[13px] text-muted">{hint}</p>}
      {err && <p className="mt-1 text-[13px] text-[#b3261e]">{err}</p>}
      <input ref={ref} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  );
}

export function Card({ title, children, actions }: { title?: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="rounded-3xl border border-line bg-white p-5 shadow-card sm:p-6">
      {(title || actions) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="text-[18px] font-semibold">{title}</h2>}
          {actions}
        </div>
      )}
      <div className="space-y-4">{children}</div>
    </section>
  );
}

/** Full-height editor panel. */
export function Panel({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer: ReactNode }) {
  useOverlay(onClose);
  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-black/40 sm:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <div className="anim-rise flex h-full w-full max-w-3xl flex-col overflow-hidden bg-page sm:rounded-[28px] sm:shadow-pop">
        <div className="safe-t flex items-center justify-between gap-3 border-b border-line bg-white px-5 py-3">
          <h2 className="text-[19px] font-semibold">{title}</h2>
          <CloseButton onClick={onClose} className="bg-[#f1f0eb] shadow-none" />
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-6">{children}</div>
        <div className="safe-b flex flex-wrap items-center gap-3 border-t border-line bg-white px-5 pt-4">{footer}</div>
      </div>
    </div>
  );
}

export function MoveButtons({ onUp, onDown, first, last }: { onUp: () => void; onDown: () => void; first: boolean; last: boolean }) {
  const a = useA();
  return (
    <span className="flex shrink-0">
      <button type="button" onClick={onUp} disabled={first} aria-label={a('تحريك لأعلى', 'Move up')} className="grid h-10 w-10 place-items-center rounded-full disabled:opacity-25">
        <ArrowUp size={17} />
      </button>
      <button type="button" onClick={onDown} disabled={last} aria-label={a('تحريك لأسفل', 'Move down')} className="grid h-10 w-10 place-items-center rounded-full disabled:opacity-25">
        <ArrowDown size={17} />
      </button>
    </span>
  );
}

export function DeleteButton({ onClick, label }: { onClick: () => void; label?: string }) {
  const a = useA();
  return (
    <button type="button" onClick={onClick} className="flex h-12 items-center gap-2 rounded-full px-4 text-[15px] text-[#b3261e]">
      <Trash2 size={17} />
      {label ?? a('حذف', 'Delete')}
    </button>
  );
}

export function move<T>(arr: T[], i: number, d: -1 | 1): T[] {
  const j = i + d;
  if (j < 0 || j >= arr.length) return arr;
  const out = [...arr];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

export const btnPrimary = 'h-12 rounded-full bg-brand px-6 text-[16px] font-medium text-brand-ink disabled:opacity-40';
export const btnGhost = 'h-12 rounded-full border border-line bg-white px-5 text-[15px]';
