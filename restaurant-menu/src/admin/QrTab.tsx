import { useEffect, useMemo, useState, type CSSProperties } from 'react';
// QR codes are drawn here, in the page: nothing is sent to an outside service.
import { Check, CheckCircle2, Copy, Download, FileDown, Loader2, LockKeyhole, Printer, RefreshCw, Send, Settings2, Store } from 'lucide-react';
import { useData } from '../lib/store';
import { useA } from '../lib/i18n';
import { publicSite, use, type ShareState, type UiCap } from '../lib/claude';
import { cardPng, qrPath, sheetPdf, type QrCard } from '../lib/qr';
import { saveFile } from '../lib/save';
import { editKey, renewTableCode, tableCodes, type TableCode } from '../lib/server';
import { Confirm } from '../components/ui';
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
const hostedBase = () => (publicSite() ? `${location.origin}${location.pathname}` : '');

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
  const { data, update, mode, server, serverSync, serverRole, unpublished, published } = useData();
  /** Signed with the cashier's code: prints the codes, but the address and new codes are the owner's. */
  const limited = serverRole === 'staff';
  const a = useA();
  const cloud = __CLOUD__ && mode === 'cloud';
  const share = useShareState(cloud);
  // Served by the menu's own server: the address this page was opened at is the one guests use.
  const base = data.settings.publicUrl || (cloud ? CLAUDE_LINK : server ? `${location.origin}${location.pathname}` : hostedBase());
  const setBase = (v: string) =>
    update((d) => {
      d.settings.publicUrl = v.trim();
    }, 'settings.publicUrl');
  const [from, setFrom] = useState<number | undefined>(1);
  const [to, setTo] = useState<number | undefined>(12);
  const [general, setGeneral] = useState(true);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');

  const f = Math.max(1, from ?? 1);
  const t = Math.min(f + 199, Math.max(f, to ?? f));

  /** The menu's address as the codes carry it: with its scheme, without a fragment. */
  const address = base.trim() ? (/^https?:\/\//.test(base.trim()) ? base.trim() : `https://${base.trim()}`).replace(/#.*$/, '') : '';
  // On the owner's server every table has a code of its own in its link: it is what lets a
  // guest at that table send the order to the cashier and pay the bill.
  const ordering = server && serverSync;
  const [codes, setCodes] = useState<Map<number, string> | null>(null);
  const [codesErr, setCodesErr] = useState(false);
  const [renew, setRenew] = useState<number | null>(null);
  const keep = (list: TableCode[]) => setCodes(new Map(list.map((x) => [x.n, x.code])));
  const upTo = Math.min(300, t);
  useEffect(() => {
    if (!ordering) return;
    let on = true;
    const id = window.setTimeout(() => {
      tableCodes(editKey(), upTo, address || `${location.origin}${location.pathname}`)
        .then((list) => on && (keep(list), setCodesErr(false)))
        .catch(() => on && setCodesErr(true));
    }, 350);
    return () => {
      on = false;
      window.clearTimeout(id);
    };
  }, [ordering, upTo, address]);

  /** On the owner's server each screen has a link of its own: …/table/7/<code>, …/cashier, …/admin. */
  const own = (what: string) => `${address.endsWith('/') ? address : `${address}/`}${what}`;
  const url = (table?: number) => {
    const u = address;
    if (!u) return '';
    const code = table ? codes?.get(table) : undefined;
    if (!table) return u;
    if (server) return own(`table/${table}${code ? `/${code}` : ''}`);
    // #table-7 survives every host, Claude's links included.
    return `${u}#table-${table}${code ? `-${code}` : ''}`;
  };
  const [copied, setCopied] = useState('');
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      window.setTimeout(() => setCopied((c) => (c === text ? '' : c)), 1800);
    } catch {
      /* no clipboard here (plain http): the link is on the screen to be selected by hand */
    }
  };
  const tables: (number | undefined)[] = [];
  if (general) tables.push(undefined);
  if (from !== undefined && to !== undefined) for (let i = f; i <= t; i++) tables.push(i);
  /** The codes are still on their way: a card printed now would not be able to order. */
  const waitingCodes = ordering && !codes && !codesErr;
  const live = !!published && !unpublished;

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
        {__CLOUD__ && cloud && (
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
            {__CLOUD__ && cloud
              ? a(
                  'هذا رابط المنيو على Claude. كل طاولة لها رمز يفتح المنيو ورقم الطاولة مكتوب في الطلب تلقائياً، ومعها رمز عام بدون طاولة.',
                  'This is the menu’s link on Claude. Each table gets a code that opens the menu with its table number already set, plus a general code without a table.',
                )
              : server
                ? limited
                  ? a(
                      'لكل طاولة رابط خاص بها ينتهي برقمها ورمزها، ويفتح المنيو ورقم الطاولة مكتوب في الطلب تلقائياً. رابط المنيو نفسه يغيّره المالك من رابط الإدارة.',
                      'Each table has a link of its own, ending in its number and its code, that opens the menu with the table already set. The menu’s own address is changed by the owner, from the admin link.',
                    )
                  : a(
                      'هذا رابط المنيو على سيرفرك، مكتوب تلقائياً (غيّره إذا ربطت اسم نطاق). لكل طاولة رابط خاص بها ينتهي برقمها ورمزها، ويفتح المنيو ورقم الطاولة مكتوب في الطلب تلقائياً.',
                      'This is the menu’s address on your server, filled in for you (change it once you point a domain at it). Each table has a link of its own, ending in its number and its code, that opens the menu with the table already set.',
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
            <input
              className={inputCls}
              dir="ltr"
              value={base}
              readOnly={limited}
              title={limited ? a('يغيّره المالك من رابط الإدارة', 'The owner changes this from the admin link') : undefined}
              onChange={(e) => !limited && setBase(e.target.value)}
              placeholder={__CLOUD__ && cloud ? 'https://claude.ai/artifact/…' : 'https://menu.yourplace.ae'}
            />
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
              disabled={!base.trim() || !tables.length || busy !== '' || waitingCodes}
              onClick={savePdf}
              className="flex h-12 items-center gap-2 rounded-full bg-brand px-5 text-brand-ink disabled:opacity-40"
            >
              {busy === 'pdf' ? <Loader2 size={18} className="animate-spin" /> : <FileDown size={18} />}
              {a('تنزيل ملف الطباعة (PDF)', 'Download the print file (PDF)')}
            </button>
            {!cloud && (
              <button
                type="button"
                disabled={!base.trim() || waitingCodes}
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
          {ordering && (
            <div data-testid="table-ordering" className={`flex items-start gap-3 rounded-2xl px-4 py-3 text-[14px] leading-relaxed ${codesErr || !live ? 'bg-[#fff3cd] text-[#7a5a00]' : 'bg-[#e6f4ea] text-[#17603a]'}`}>
              <Send size={18} className="mt-0.5 shrink-0 rtl:-scale-x-100" />
              <p>
                {codesErr
                  ? a('تعذّر جلب رموز الطاولات من السيرفر. تحقق من الاتصال ثم أعد فتح هذه الصفحة.', 'The tables’ codes could not be fetched from the server. Check the connection, then open this page again.')
                  : !live
                    ? a(
                        'رموز الطاولات جاهزة، لكن الطلب من الطاولات يعمل بعد الضغط على «نشر»: الأسعار تؤخذ من المنيو المنشور.',
                        'The tables’ codes are ready, but ordering from tables works once you press Publish: prices are taken from the published menu.',
                      )
                    : a(
                        'رمز كل طاولة يرسل طلبها إلى شاشة الكاشير ويفتح فاتورتها للدفع. اطبع هذه الرموز بدل القديمة: الرموز المطبوعة سابقاً تفتح المنيو فقط.',
                        'Each table’s code sends its order to the cashier screen and opens its bill for payment. Print these instead of the old ones: codes printed before only open the menu.',
                      )}
              </p>
            </div>
          )}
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

        {server && (
          <Card title={a('روابط الشاشات', 'The screens’ links')}>
            <p className="text-[15px] leading-relaxed text-muted">
              {a(
                'لكل شاشة رابط مستقل. رابط الكاشير يُفتح على آيباد الكاشير برمز الكاشير: تصل إليه طلبات الطاولات مع جرس، ومنه تُطبع الرموز ويُعدَّل المنيو والأسعار. رابط الإدارة لك وحدك بمفتاح المالك: الإعدادات وكل شيء آخر.',
                'Each screen has a link of its own. The cashier link opens on the iPad at the till with the cashier code: the tables’ orders arrive there with a bell, and the codes are printed and the menu and prices changed from it. The admin link is yours alone, with the owner key: the settings and everything else.',
              )}
            </p>
            {[
              { id: 'cashier', Icon: Store, name: a('الكاشير', 'Cashier'), link: own('cashier'), go: '#cashier' },
              ...(limited ? [] : [{ id: 'admin', Icon: Settings2, name: a('الإدارة', 'Admin'), link: own('admin'), go: '#admin' }]),
            ].map(({ id, Icon, name, link, go }) => (
              <div key={id} className="flex flex-wrap items-center gap-2">
                <span className="flex w-24 shrink-0 items-center gap-2 text-[15px] font-medium">
                  <Icon size={17} className="text-brand" />
                  {name}
                </span>
                <code dir="ltr" data-testid={`${id}-link`} className="min-w-0 flex-1 basis-[220px] select-all truncate rounded-xl bg-page px-3 py-3 text-[14px]">
                  {link}
                </code>
                <button type="button" onClick={() => copy(link)} aria-label={`${a('نسخ رابط', 'Copy the link of')} ${name}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line text-brand">
                  {copied === link ? <Check size={17} /> : <Copy size={17} />}
                </button>
                {id === 'cashier' && !limited && (
                  <a href={go} className="flex h-11 shrink-0 items-center rounded-full bg-ink px-4 text-[14px] text-white">
                    {a('فتح', 'Open')}
                  </a>
                )}
              </div>
            ))}
            <p className="text-[13px] text-muted">
              {a('رمز الكاشير محفوظ على السيرفر ويظهر بالأمر:', 'The cashier code is kept on the server; this command shows it:')}{' '}
              <code dir="ltr" className="rounded bg-page px-1.5 py-0.5 text-[12px] text-ink">
                offcafe-menu cashier-code
              </code>
            </p>
          </Card>
        )}
      </div>

      {base.trim() && waitingCodes ? (
        <p className="no-print flex items-center justify-center gap-2 py-10 text-muted">
          <Loader2 size={18} className="animate-spin" />
          {a('جارٍ تجهيز رموز الطاولات…', 'Preparing the tables’ codes…')}
        </p>
      ) : base.trim() ? (
        <div className="print-sheet grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {tables.map((n) => (
            <div key={n ?? 'all'} data-testid="qr-card" data-url={url(n)} className="qr-card rounded-3xl border border-line bg-white p-5 text-center shadow-card">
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
              {server && (
                <button
                  type="button"
                  onClick={() => copy(url(n))}
                  dir="ltr"
                  title={a('نسخ الرابط', 'Copy the link')}
                  className="no-print mx-auto mt-2 flex max-w-full items-center gap-1.5 rounded-lg bg-page px-2 py-1.5 text-[11px] leading-tight text-muted"
                >
                  {copied === url(n) ? <Check size={12} className="shrink-0 text-[#17603a]" /> : <Copy size={12} className="shrink-0" />}
                  <span className="min-w-0 break-all text-start">{url(n).replace(/^https?:\/\//, '')}</span>
                </button>
              )}
              {n !== undefined && codes?.has(n) && !limited && (
                <button type="button" onClick={() => setRenew(n)} className="no-print mx-auto mt-1 flex h-9 items-center gap-1.5 px-3 text-[12px] text-muted">
                  <RefreshCw size={12} />
                  {a('رمز جديد لهذه الطاولة', 'New code for this table')}
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="no-print rounded-2xl bg-[#fff3cd] px-4 py-3 text-[15px] text-[#7a5a00]">
          {a('اكتب رابط المنيو أعلاه لتظهر الرموز.', 'Enter the menu address above to see the codes.')}
        </p>
      )}
      {renew !== null && (
        <Confirm
          text={`${a('رمز جديد لطاولة', 'A new code for table')} ${renew}${a('؟ الرمز المطبوع الآن على هذه الطاولة يتوقف عن إرسال الطلبات، وتحتاج لطباعة الجديد.', '? The code printed on that table now stops sending orders, and the new one has to be printed.')}`}
          yes={a('رمز جديد', 'New code')}
          onNo={() => setRenew(null)}
          onYes={() => {
            const n = renew;
            setRenew(null);
            renewTableCode(editKey(), n)
              .then(keep)
              .catch(() => setCodesErr(true));
          }}
        />
      )}
    </div>
  );
}
