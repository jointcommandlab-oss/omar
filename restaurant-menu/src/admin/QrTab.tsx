import { useMemo, useState } from 'react';
// QR codes are drawn here as SVG: nothing is sent to an outside service.
import { Printer } from 'lucide-react';
import qrcode from 'qrcode-generator';
import { useData } from '../lib/store';
import { useA, useLang } from '../lib/i18n';
import { Card, Field, inputCls, NumberInput } from './fields';

function Qr({ text }: { text: string }) {
  const path = useMemo(() => {
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    const n = q.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
    return { d, n };
  }, [text]);
  return (
    <svg viewBox={`-2 -2 ${path.n + 4} ${path.n + 4}`} className="h-auto w-full" shapeRendering="crispEdges" role="img" aria-label={text}>
      <rect x="-2" y="-2" width={path.n + 4} height={path.n + 4} fill="#fff" />
      <path d={path.d} fill="#111" />
    </svg>
  );
}

function defaultBase() {
  try {
    if (/^https?:$/.test(location.protocol) && !/claude|localhost|127\.0\.0\.1/.test(location.hostname)) return `${location.origin}${location.pathname}`;
  } catch {
    /* sandboxed preview */
  }
  return '';
}

export default function QrTab() {
  const { data, update, mode } = useData();
  const a = useA();
  const { tl } = useLang();
  const base = data.settings.publicUrl || (mode === 'local' ? defaultBase() : '');
  const setBase = (v: string) =>
    update((d) => {
      d.settings.publicUrl = v.trim();
    }, 'settings.publicUrl');
  const [from, setFrom] = useState<number | undefined>(1);
  const [to, setTo] = useState<number | undefined>(12);
  const [general, setGeneral] = useState(true);

  const url = (table?: number) => {
    const b = base.trim();
    if (!b) return '';
    const u = /^https?:\/\//.test(b) ? b : `https://${b}`;
    // #table-7 survives every host, Claude's public links included.
    return table ? `${u.replace(/#.*$/, '')}#table-${table}` : u.replace(/#.*$/, '');
  };
  const tables: (number | undefined)[] = [];
  if (general) tables.push(undefined);
  const f = Math.max(1, from ?? 1);
  const t = Math.min(f + 199, Math.max(f, to ?? f));
  if (from !== undefined && to !== undefined) for (let i = f; i <= t; i++) tables.push(i);

  return (
    <div className="space-y-5">
      <div className="no-print">
      <Card title={a('رموز QR للطاولات', 'QR codes for tables')}>
        <p className="text-[15px] leading-relaxed text-muted">
          {mode === 'cloud'
            ? a(
                'في Claude: افتح زر «مشاركة» (Share) أعلى الصفحة، اجعل الرابط عاماً، انسخه والصقه هنا. كل طاولة تحصل على رمز يفتح المنيو ورقم الطاولة مكتوب في الطلب تلقائياً.',
                'In Claude: open Share at the top of the page, make the link public, copy it and paste it here. Each table gets a code that opens the menu with its table number already set.',
              )
            : a(
                'بعد نشر المنيو على موقعك، اكتب رابطه هنا. كل طاولة تحصل على رمز يفتح المنيو ورقم الطاولة مكتوب في الطلب تلقائياً.',
                'Once the menu is online, enter its address here. Each table gets a code that opens the menu with its table number already set.',
              )}
        </p>
        <Field label={a('رابط المنيو', 'Menu address')}>
          <input className={inputCls} dir="ltr" value={base} onChange={(e) => setBase(e.target.value)} placeholder={mode === 'cloud' ? 'https://claude.ai/public/artifacts/…' : 'https://menu.yourplace.ae'} />
        </Field>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Field label={a('من طاولة', 'From table')}>
            <NumberInput value={from} min={1} onChange={setFrom} />
          </Field>
          <Field label={a('إلى طاولة', 'To table')}>
            <NumberInput value={to} min={1} onChange={setTo} />
          </Field>
          <label className="col-span-2 flex items-end gap-2 pb-3 text-[15px]">
            <input type="checkbox" className="h-5 w-5 accent-[var(--brand)]" checked={general} onChange={(e) => setGeneral(e.target.checked)} />
            {a('رمز عام بدون رقم طاولة', 'A general code without a table')}
          </label>
        </div>
        <button
          type="button"
          disabled={!base.trim()}
          onClick={() => {
            try {
              window.print();
            } catch {
              /* printing blocked in previews */
            }
          }}
          className="flex h-12 items-center gap-2 rounded-full bg-ink px-5 text-white disabled:opacity-30"
        >
          <Printer size={18} />
          {a('طباعة الرموز', 'Print the codes')}
        </button>
        {mode === 'cloud' && (
          <p className="text-[13px] text-muted">
            {a('إذا لم تفتح الطباعة هنا: التقط صورة للشاشة لكل رمز، أو افتح الرابط العام في Safari واطبع من هناك.', 'If printing does not open here, take a screenshot of each code, or open the public link in Safari and print from there.')}
          </p>
        )}
      </Card>
      </div>

      {base.trim() ? (
        <div className="print-sheet grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {tables.map((n) => (
            <div key={n ?? 'all'} className="qr-card rounded-3xl border border-line bg-white p-5 text-center shadow-card">
              <p className="font-display text-[20px] leading-tight">{tl(data.settings.name)}</p>
              <div className="mx-auto mt-3 max-w-[180px]">
                <Qr text={url(n)} />
              </div>
              <p className="mt-3 text-[22px] font-semibold">{n ? `${a('طاولة', 'Table')} ${n}` : a('المنيو', 'Menu')}</p>
              <p className="text-[13px] text-muted">{a('امسح الرمز لعرض المنيو', 'Scan to view the menu')}</p>
            </div>
          ))}
        </div>
      ) : (
        <p className="no-print rounded-2xl bg-[#fff3cd] px-4 py-3 text-[15px] text-[#7a5a00]">
          {a('اكتب رابط المنيو أعلاه لتظهر الرموز.', 'Enter the menu address above to see the codes.')}
        </p>
      )}
    </div>
  );
}
