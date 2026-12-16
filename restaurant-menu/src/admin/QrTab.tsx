import { useEffect, useMemo, useState, type CSSProperties } from 'react';
// QR codes are drawn here, in the page: nothing is sent to an outside service.
import { CheckCircle2, Download, FileDown, Loader2, LockKeyhole, Printer } from 'lucide-react';
import { useData } from '../lib/store';
import { useA } from '../lib/i18n';
import { use, type ShareState, type UiCap } from '../lib/claude';
import { cardPng, qrPath, sheetPdf, type QrCard } from '../lib/qr';
import { saveFile } from '../lib/save';
import { Card, Field, inputCls, NumberInput } from './fields';

function Qr({ text }: { text: string }) {
  const path = useMemo(() => qrPath(text), [text]);
  return (
    <svg viewBox={`-4 -4 ${path.n + 8} ${path.n + 8}`} className="h-auto w-full" shapeRendering="crispEdges" role="img" aria-label={text}>
      <rect x="-4" y="-4" width={path.n + 8} height={path.n + 8} fill="#fff" />
      <path d={path.d} fill="#111" />
    </svg>
  );
}

/** The address this page is served at, when that is a site of the owner's own. */
function hostedBase() {
  try {
    if (/^https?:$/.test(location.protocol) && !/claude|localhost|127\.0\.0\.1/.test(location.hostname)) return `${location.origin}${location.pathname}`;
  } catch {
    /* sandboxed preview */
  }
  return '';
}

/** The link of this menu on Claude, known when the page is built for it (.env.artifact). */
const CLAUDE_LINK = String(import.meta.env.VITE_MENU_URL ?? '');

/** Who can open the page now, as Claude reports it. Null: not told (outside Claude, or not this viewer's to know). */
function useShareState(on: boolean) {
  const [state, setState] = useState<ShareState | null>(null);
  useEffect(() => {
    if (!on) return;
    let dead = false;
    let control: { release(): void } | undefined;
    use<UiCap>('ui')
      .then((ui) => ui?.share({ change: (s) => !dead && setState(s) }))
      .then((c) => {
        if (dead) c?.release();
        else control = c;
      })
      .catch(() => undefined);
    return () => {
      dead = true;
      control?.release();
    };
  }, [on]);
  return state;
}

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'menu';

export default function QrTab() {
  const { data, update, mode } = useData();
  const a = useA();
  const cloud = mode === 'cloud';
  const share = useShareState(cloud);
  const base = data.settings.publicUrl || (cloud ? CLAUDE_LINK : hostedBase());
  const setBase = (v: string) =>
    update((d) => {
      d.settings.publicUrl = v.trim();
    }, 'settings.publicUrl');
  const [from, setFrom] = useState<number | undefined>(1);
  const [to, setTo] = useState<number | undefined>(12);
  const [general, setGeneral] = useState(true);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');

  const url = (table?: number) => {
    const b = base.trim();
    if (!b) return '';
    const u = (/^https?:\/\//.test(b) ? b : `https://${b}`).replace(/#.*$/, '');
    // #table-7 survives every host, Claude's links included.
    return table ? `${u}#table-${table}` : u;
  };
  const tables: (number | undefined)[] = [];
  if (general) tables.push(undefined);
  const f = Math.max(1, from ?? 1);
  const t = Math.min(f + 199, Math.max(f, to ?? f));
  if (from !== undefined && to !== undefined) for (let i = f; i <= t; i++) tables.push(i);

  const theme = { brand: data.settings.brandColor, page: data.settings.pageColor };
  const cardOf = (n?: number): QrCard => ({ url: url(n), nameAr: data.settings.name.ar || data.settings.name.en, nameEn: data.settings.name.en || data.settings.name.ar, table: n });
  const file = slug(data.settings.name.en);
  const said = (r: 'saved' | 'declined' | 'unavailable', name: string) =>
    setMsg(r === 'saved' ? `${a('تم حفظ', 'Saved')} ${name}` : r === 'declined' ? '' : a('تعذّر حفظ الملف هنا. التقط صورة للشاشة لكل رمز.', 'The file could not be saved here. Take a screenshot of each code instead.'));

  const savePng = async (n?: number) => {
    const name = `${file}-qr-${n ? `table-${n}` : 'menu'}.png`;
    setBusy(name);
    setMsg('');
    try {
      said(await saveFile(name, await cardPng(cardOf(n), theme)), name);
    } catch {
      said('unavailable', name);
    }
    setBusy('');
  };
  const savePdf = async () => {
    const name = `${file}-qr-codes.pdf`;
    setBusy('pdf');
    setMsg('');
    try {
      said(await saveFile(name, await sheetPdf(tables.map(cardOf), theme)), name);
    } catch {
      said('unavailable', name);
    }
    setBusy('');
  };

  const open = share?.access === 'public';
  return (
    <div className="space-y-5">
      <div className="no-print space-y-5">
        {cloud && (
          <Card title={a('١ · افتح المنيو للجميع', '1 · Open the menu to everyone')}>
            <div
              data-testid="share-state"
              data-access={share?.access ?? ''}
              className={`flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 text-[15px] leading-relaxed ${open ? 'bg-[#e6f4ea] text-[#17603a]' : 'bg-[#fff3cd] text-[#7a5a00]'}`}
            >
              {open ? <CheckCircle2 size={22} className="shrink-0" /> : <LockKeyhole size={22} className="shrink-0" />}
              <p className="min-w-0 flex-1 basis-[240px]">
                {open
                  ? a('المنيو مفتوح للجميع: أي شخص يمسح الرمز يفتح المنيو من جواله أو الآيباد.', 'The menu is open to everyone: whoever scans a code opens it on their phone or iPad.')
                  : share?.access
                    ? a(
                        'المنيو خاص بك الآن، والزبائن لن يستطيعوا فتحه من الرمز. اضغط «مشاركة» واختر أن يفتحه أي شخص لديه الرابط.',
                        'The menu is private to you now, so guests cannot open it from a code. Press Share and let anyone with the link open it.',
                      )
                    : a(
                        'حتى يفتح الزبائن المنيو من الرمز: اضغط «مشاركة» واختر أن يفتحه أي شخص لديه الرابط.',
                        'For guests to open the menu from a code: press Share and let anyone with the link open it.',
                      )}
              </p>
              <claude-share style={{ '--claude-height': '44px', '--claude-radius': '999px' } as CSSProperties} />
            </div>
            <p className="text-[13px] text-muted">
              {a(
                'الزبائن يشاهدون ويطلبون فقط. تعديل الأسعار والأصناف يبقى لك وحدك من حسابك.',
                'Guests can only look and order. Changing prices and dishes stays yours alone, from your account.',
              )}
            </p>
          </Card>
        )}

        <Card title={cloud ? a('٢ · رموز QR', '2 · QR codes') : a('رموز QR للطاولات', 'QR codes for tables')}>
          <p className="text-[15px] leading-relaxed text-muted">
            {cloud
              ? a(
                  'هذا رابط المنيو على Claude. كل طاولة لها رمز يفتح المنيو ورقم الطاولة مكتوب في الطلب تلقائياً، ومعها رمز عام بدون طاولة.',
                  'This is the menu’s link on Claude. Each table gets a code that opens the menu with its table number already set, plus a general code without a table.',
                )
              : a(
                  'بعد نشر المنيو على موقعك، اكتب رابطه هنا. كل طاولة تحصل على رمز يفتح المنيو ورقم الطاولة مكتوب في الطلب تلقائياً.',
                  'Once the menu is online, enter its address here. Each table gets a code that opens the menu with its table number already set.',
                )}
          </p>
          <Field
            label={a('رابط المنيو', 'Menu address')}
            hint={cloud ? a('إذا أعطاك زر «مشاركة» رابطاً مختلفاً عند النسخ، الصقه هنا.', 'If Share gives you a different link when you copy it, paste it here.') : undefined}
          >
            <input className={inputCls} dir="ltr" value={base} onChange={(e) => setBase(e.target.value)} placeholder={cloud ? 'https://claude.ai/artifact/…' : 'https://menu.yourplace.ae'} />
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
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!base.trim() || !tables.length || busy !== ''}
              onClick={savePdf}
              className="flex h-12 items-center gap-2 rounded-full bg-brand px-5 text-brand-ink disabled:opacity-40"
            >
              {busy === 'pdf' ? <Loader2 size={18} className="animate-spin" /> : <FileDown size={18} />}
              {a('تنزيل ملف الطباعة (PDF)', 'Download the print file (PDF)')}
            </button>
            {!cloud && (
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
            )}
          </div>
          <p className="text-[13px] text-muted">
            {a(
              'ملف الطباعة: أربع بطاقات في كل صفحة A4 مع خطوط القص. أو نزّل كل رمز كصورة من الزر تحته.',
              'The print file: four cards to an A4 page, with cut lines. Or save any code as a picture with the button under it.',
            )}
          </p>
          {msg && (
            <p role="status" className="text-[14px] font-medium text-brand">
              {msg}
            </p>
          )}
        </Card>
      </div>

      {base.trim() ? (
        <div className="print-sheet grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {tables.map((n) => (
            <div key={n ?? 'all'} className="qr-card rounded-3xl border border-line bg-white p-5 text-center shadow-card">
              <p className="font-display text-[20px] leading-tight text-brand">{data.settings.name.ar || data.settings.name.en}</p>
              <div className="mx-auto mt-3 max-w-[180px]">
                <Qr text={url(n)} />
              </div>
              <p className="mt-3 text-[22px] font-semibold">{n ? `${a('طاولة', 'Table')} ${n}` : a('المنيو', 'Menu')}</p>
              <p className="text-[13px] text-muted">{a('امسح الرمز لعرض المنيو', 'Scan to view the menu')}</p>
              <button
                type="button"
                disabled={busy !== ''}
                onClick={() => savePng(n)}
                aria-label={`${a('تنزيل صورة الرمز', 'Save the code as a picture')}: ${n ? `${a('طاولة', 'Table')} ${n}` : a('المنيو', 'Menu')}`}
                className="no-print mx-auto mt-3 flex h-10 items-center gap-1.5 rounded-full border border-line px-4 text-[14px] text-brand disabled:opacity-40"
              >
                {busy.endsWith(`${n ? `table-${n}` : 'menu'}.png`) ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
                {a('صورة', 'Picture')}
              </button>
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
