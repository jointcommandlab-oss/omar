import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, Cloud, CloudOff, Globe, Loader2, Lock, Send, ShieldCheck, Undo2 } from 'lucide-react';
import { useData } from '../lib/store';
import { useA, useLang } from '../lib/i18n';
import { session } from '../lib/db';
import { useAI } from '../lib/ai';
import { errCode, publicSite } from '../lib/claude';
import { getPin, markStaffDevice, pinIsDefault } from '../lib/pin';
import { checkKey, formatKey, ownerKey } from '../lib/server';
import { Confirm, Toast } from '../components/ui';
import { Monogram } from '../components/art';
import ItemsTab from './ItemsTab';
import { CategoriesTab, MenusTab } from './StructureTabs';
import ModifiersTab from './ModifiersTab';
import SettingsTab from './SettingsTab';
import QrTab from './QrTab';
import BackupTab from './BackupTab';
import AiTab from './AiTab';

function Screen({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-page p-6">
      <div className="w-full max-w-sm text-center">{children}</div>
    </div>
  );
}

function BackLink() {
  const a = useA();
  const { lang } = useLang();
  const Back = lang === 'ar' ? ArrowRight : ArrowLeft;
  return (
    <a href="#" className="mt-8 inline-flex items-center gap-2 text-muted">
      <Back size={17} />
      {a('رجوع للمنيو', 'Back to the menu')}
    </a>
  );
}

function PinGate({ onOk }: { onOk: () => void }) {
  const { data } = useData();
  const a = useA();
  const want = getPin(data.settings.adminPin);
  const [pin, setPin] = useState('');
  const [bad, setBad] = useState(false);
  const press = (d: string) => {
    const next = (pin + d).slice(0, 8);
    setBad(false);
    setPin(next);
    if (next === want) onOk();
    else if (next.length >= want.length) {
      setBad(true);
      setTimeout(() => setPin(''), 500);
    }
  };
  return (
    <Screen>
      <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-brand text-brand-ink">
        <Lock size={26} />
      </span>
      <h1 className="mt-4 text-[22px] font-semibold">{a('لوحة الإدارة', 'Admin panel')}</h1>
      <p className="mt-1 text-muted">{a('أدخل رمز القفل', 'Enter your PIN')}</p>
      <div className={`mt-5 flex justify-center gap-3 ${bad ? 'animate-pulse' : ''}`} aria-live="polite">
        {Array.from({ length: Math.max(4, want.length) }).map((_, i) => (
          <span key={i} className={`h-4 w-4 rounded-full ${i < pin.length ? (bad ? 'bg-[#b3261e]' : 'bg-brand') : 'bg-sand'}`} />
        ))}
      </div>
      {bad && <p className="mt-2 text-[14px] text-[#b3261e]">{a('رمز غير صحيح', 'Wrong PIN')}</p>}
      <div className="mt-6 grid grid-cols-3 gap-3" dir="ltr">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k, i) =>
          k ? (
            <button
              key={i}
              type="button"
              onClick={() => (k === '⌫' ? setPin((p) => p.slice(0, -1)) : press(k))}
              className="h-16 rounded-2xl bg-white text-[24px] shadow-card active:bg-brand-soft"
              aria-label={k === '⌫' ? 'delete' : k}
            >
              {k}
            </button>
          ) : (
            <span key={i} />
          ),
        )}
      </div>
      <BackLink />
      {pinIsDefault(data.settings.adminPin) && !publicSite() && <p className="mt-4 text-[13px] text-muted">{a('الرمز الافتراضي: 1234 — غيّره من الإعدادات.', 'Default PIN: 1234 — change it in Settings.')}</p>}
    </Screen>
  );
}

/** Inside Claude only the artifact's owner may edit: everyone else gets this. */
function OwnerOnly() {
  const { data } = useData();
  const a = useA();
  return (
    <Screen>
      <Monogram s={data.settings} size={72} className="mx-auto" />
      <h1 className="mt-5 text-[22px] font-semibold">{a('الإدارة لمالك الحساب فقط', 'Admin is for the account owner only')}</h1>
      <p className="mt-2 leading-relaxed text-muted">
        {__CLOUD__ && a('تعديل المنيو والأسعار متاح لصاحب المطعم من حسابه على Claude فقط.', 'Only the café owner, signed in to their Claude account, can change the menu and prices.')}
      </p>
      <BackLink />
    </Screen>
  );
}

function Connecting() {
  const { saveState } = useData();
  const a = useA();
  const slow = saveState === 'offline';
  return (
    <Screen>
      {slow ? <CloudOff className="mx-auto text-[#b3261e]" size={36} /> : <Loader2 className="mx-auto animate-spin text-brand" size={36} />}
      <h1 className="mt-4 text-[20px] font-semibold">{slow ? a('تعذّر الوصول للحفظ السحابي', 'Cloud saving can’t be reached') : a('جارٍ مزامنة المنيو…', 'Syncing the menu…')}</h1>
      {slow && <p className="mt-2 text-muted">{a('تأكد من الاتصال بالإنترنت وأنك مسجّل الدخول، ثم أعد فتح الصفحة.', 'Check the connection and that you are signed in, then reopen the page.')}</p>}
      <BackLink />
    </Screen>
  );
}

type Tab = 'items' | 'categories' | 'menus' | 'modifiers' | 'ai' | 'settings' | 'qr' | 'backup';

export default function Admin() {
  const { mode, role, synced } = useData();
  const [ok, setOk] = useState(() => session.get('admin', false));
  if (mode === 'cloud') {
    if (role === 'unknown') return <Connecting />;
    if (role === 'guest') return <OwnerOnly />;
  }
  if (!ok)
    return (
      <PinGate
        onOk={() => {
          session.set('admin', true);
          markStaffDevice();
          setOk(true);
        }}
      />
    );
  if (!synced) return <Connecting />;
  return (
    <Panel
      onLock={() => {
        session.set('admin', false);
        setOk(false);
      }}
    />
  );
}

/** On the owner's own server: the key that proves who is publishing. Typed once on a device, checked by the server. */
function OwnerKey({ wrong, publishing, onOk, onNo }: { wrong: boolean; publishing: boolean; onOk: () => void; onNo: () => void }) {
  const a = useA();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(wrong ? a('المفتاح المحفوظ على هذا الجهاز لم يعد صحيحاً. اكتبه من جديد.', 'The key kept on this device is no longer right. Enter it again.') : '');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  const go = async () => {
    const key = value.trim();
    if (!key || busy) return;
    setBusy(true);
    const r = await checkKey(key);
    setBusy(false);
    if (r === 'ok') {
      // checkKey has kept this device's token; the key itself is not stored.
      onOk();
    } else {
      setMsg(
        r === 'key_wrong'
          ? a('المفتاح غير صحيح. تأكد أنه المفتاح الحالي: إذا أُنشئ مفتاح جديد على السيرفر فالقديم يتوقف.', 'That key is not right. Make sure it is the current one: once a new key is made on the server, the old one stops working.')
          : r === 'rate_limited'
            ? a('محاولات كثيرة. انتظر ربع ساعة ثم جرّب.', 'Too many tries. Wait a quarter of an hour and try again.')
            : a('تعذّر الاتصال بالسيرفر. جرّب مرة أخرى.', 'The server could not be reached. Please try again.'),
      );
    }
  };
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center p-6" role="dialog" aria-modal="true" aria-label={a('مفتاح المالك', 'Owner key')}>
      <button type="button" tabIndex={-1} aria-label="close" className="anim-fade absolute inset-0 bg-black/40" onClick={onNo} />
      <form
        className="anim-rise relative w-full max-w-sm rounded-3xl bg-white p-6 shadow-pop"
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
      >
        <h2 className="text-[20px] font-semibold">{a('مفتاح المالك', 'Owner key')}</h2>
        <p className="mt-2 text-[14px] leading-relaxed text-muted">
          {a(
            'حفظ التعديلات على السيرفر ونشرها للزبائن متاح لصاحب المطعم فقط. اكتب مفتاح المالك؛ يُطلب مرة واحدة على هذا الجهاز.',
            'Saving changes on the server and publishing them to guests is for the owner only. Enter the owner key; it is asked for once on this device.',
          )}
        </p>
        <p className="mt-2 text-[13px] leading-relaxed text-muted">
          {a('لعرض المفتاح الحالي، اكتب على السيرفر:', 'To see the current key, type on the server:')}{' '}
          <code dir="ltr" className="rounded bg-page px-1.5 py-0.5 font-mono text-[13px]">
            offcafe-menu key
          </code>
        </p>
        <input
          ref={input}
          value={value}
          onChange={(e) => setValue(formatKey(e.target.value))}
          dir="ltr"
          inputMode="numeric"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="0000-0000-0000-0000"
          aria-label={a('مفتاح المالك', 'Owner key')}
          className="mt-4 h-12 w-full rounded-2xl border border-line bg-page px-4 text-center font-mono text-[16px] tracking-wider outline-none focus:border-brand"
        />
        {msg && (
          <p role="alert" className="mt-3 text-[14px] text-[#b3261e]">
            {msg}
          </p>
        )}
        <div className="mt-5 flex gap-3">
          <button type="button" onClick={onNo} className="h-12 flex-1 rounded-full border border-line font-medium">
            {publishing ? a('إلغاء', 'Cancel') : a('لاحقاً', 'Later')}
          </button>
          <button type="submit" disabled={!value.trim() || busy} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-brand font-medium text-brand-ink disabled:opacity-50">
            {busy && <Loader2 size={17} className="animate-spin" />}
            {publishing ? a('تأكيد ونشر', 'Confirm and publish') : a('تأكيد', 'Confirm')}
          </button>
        </div>
      </form>
    </div>
  );
}

/**
 * The panel. `staff`: inside the cashier screen, signed with the cashier's code: dishes, prices
 * and the tables' codes, without the café's settings and the backup; `onDenied` when the server
 * no longer takes that code.
 */
export function Panel({ onLock, staff = false, onDenied }: { onLock?: () => void; staff?: boolean; onDenied?: () => void }) {
  const { saveState, undo, canUndo, data, mode, server, seekServer, serverSync, syncServer, serverRole, refreshServer, conflictAt, publish, unpublished } = useData();
  const [keyAsk, setKeyAsk] = useState<'' | 'ask' | 'wrong'>('');
  /** What entering the key should lead to: the publish that asked for it, or just saving on the server. */
  const [keyFor, setKeyFor] = useState<'publish' | 'save'>('save');
  useEffect(() => seekServer(), [seekServer]);
  // Another device (the owner's phone, the cashier's tablet) may have saved since this one last looked:
  // its copy is taken when the panel opens and every ten seconds, as long as nothing here is unsaved.
  useEffect(() => {
    refreshServer();
    const id = window.setInterval(() => document.visibilityState === 'visible' && refreshServer(), 10_000);
    return () => window.clearInterval(id);
  }, [refreshServer]);
  // On the owner's server, a device without the key is asked for it once when the panel opens.
  useEffect(() => {
    if (staff || !server || ownerKey.get() || session.get<boolean>('keyAsked', false)) return;
    session.set('keyAsked', true);
    setKeyFor('save');
    setKeyAsk('ask');
  }, [server, staff]);
  /** Signed with the cashier's code: no settings, no backup. */
  const limited = staff || serverRole === 'staff';
  const [conflictSeen, setConflictSeen] = useState(0);
  const { sample } = useAI();
  const a = useA();
  const { lang, toggle } = useLang();
  const [tab, setTab] = useState<Tab>(() => session.get<Tab>('adminTab', 'items'));
  const [ask, setAsk] = useState(false);
  const [pubState, setPubState] = useState<'' | 'busy' | string>('');
  const [toast, setToast] = useState('');
  const Back = lang === 'ar' ? ArrowRight : ArrowLeft;
  const cloud = mode === 'cloud';

  useEffect(() => {
    const at = session.get<number>('justPublished', 0);
    if (at && Date.now() - at < 120_000) {
      session.set('justPublished', 0);
      setToast(a('تم النشر للزبائن ✓', 'Published to guests ✓'));
      window.setTimeout(() => setToast(''), 2600);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const doPublish = async () => {
    if (!publish) return;
    setAsk(false);
    setPubState('busy');
    try {
      await publish();
      // Inside Claude the page reloads to the new version by itself. On the owner's server it stays, and says so.
      if (!cloud) {
        setPubState('');
        setToast(a('تم النشر للزبائن ✓', 'Published to guests ✓'));
        window.setTimeout(() => setToast(''), 2600);
      }
    } catch (e) {
      const c = errCode(e);
      if (c === 'key_needed' || c === 'key_wrong') {
        setPubState('');
        if (staff) return onDenied?.();
        setKeyFor('publish');
        setKeyAsk(c === 'key_wrong' ? 'wrong' : 'ask');
        return;
      }
      setPubState(
        c === 'conflict' || c === 'stale'
          ? ''
          : c === 'not_writer' || c === 'not_granted'
            ? a('النشر متاح لمالك الحساب فقط.', 'Only the account owner can publish.')
            : c === 'rate_limited'
              ? a('نشرت كثيراً خلال وقت قصير. جرّب بعد دقائق.', 'Published too often. Try again in a few minutes.')
              : c === 'too_large' || c === 'bad_menu'
                ? a('المنيو كبير جداً للنشر.', 'The menu is too large to publish.')
                : a('تعذّر النشر الآن. جرّب مرة أخرى.', 'Could not publish right now. Please try again.'),
      );
    }
  };

  const tabs: { id: Tab; label: string; hidden?: boolean }[] = [
    { id: 'items', label: a('الأصناف', 'Dishes') },
    { id: 'categories', label: a('الأقسام', 'Categories') },
    { id: 'menus', label: a('القوائم', 'Menus') },
    { id: 'modifiers', label: a('الإضافات', 'Add-ons') },
    { id: 'ai', label: a('✨ الذكاء الاصطناعي', '✨ AI'), hidden: !__CLOUD__ || !sample || limited },
    { id: 'settings', label: a('الإعدادات', 'Settings'), hidden: limited },
    { id: 'qr', label: a('رموز QR', 'QR codes') },
    { id: 'backup', label: cloud ? a('الحفظ والنسخ', 'Saving & backup') : a('النسخ الاحتياطي', 'Backup'), hidden: limited },
  ];
  const current = tabs.find((t) => t.id === tab && !t.hidden) ? tab : 'items';
  const body: Record<Tab, ReactNode> = {
    items: <ItemsTab />,
    categories: <CategoriesTab />,
    menus: <MenusTab />,
    modifiers: <ModifiersTab />,
    ai: __CLOUD__ ? <AiTab /> : null,
    settings: <SettingsTab />,
    qr: <QrTab />,
    backup: <BackupTab />,
  };
  const status =
    saveState === 'saving' ? (
      <>
        <Loader2 size={15} className="animate-spin" />
        {a('جارٍ الحفظ', 'Saving')}
      </>
    ) : saveState === 'saved' ? (
      <>
        {cloud || serverSync ? <Cloud size={15} /> : <Check size={15} />}
        {cloud ? a('محفوظ في حسابك', 'Saved to your account') : serverSync ? a('محفوظ على السيرفر', 'Saved on the server') : a('محفوظ', 'Saved')}
      </>
    ) : (
      <span className="flex items-center gap-1.5 text-[#b3261e]">
        <CloudOff size={15} />
        {saveState === 'tooBig' ? a('المنيو كبير جداً', 'Menu too large') : a('غير محفوظ', 'Not saved')}
      </span>
    );

  return (
    <div className={staff ? 'bg-page' : 'min-h-dvh bg-page'} data-testid="menu-panel" data-role={limited ? 'staff' : 'owner'}>
      <header className={`no-print sticky top-0 z-30 border-b border-line bg-white ${staff ? '' : 'safe-t'}`}>
        <div className="mx-auto flex max-w-[1240px] items-center gap-2 px-4 py-3 sm:px-6">
          {!staff && (
            <a href="#" className="flex h-11 items-center gap-2 rounded-full border border-line px-4 text-[15px]">
              <Back size={17} />
              <span className="hidden sm:inline">{a('المنيو', 'Menu')}</span>
            </a>
          )}
          <h1 className="flex min-w-0 flex-1 items-center gap-2 truncate text-[18px] font-semibold">
            {staff ? a('المنيو والرموز', 'Menu and codes') : a('لوحة الإدارة', 'Admin')}
            {cloud && (
              <span className="hidden items-center gap-1 rounded-full bg-brand-soft px-2.5 py-0.5 text-[12px] font-medium text-brand md:inline-flex">
                <ShieldCheck size={13} />
                {a('مالك الحساب', 'Owner')}
              </span>
            )}
          </h1>
          <span className="hidden items-center gap-1.5 text-[14px] text-muted lg:flex" role="status">
            {status}
          </span>
          <button type="button" onClick={undo} disabled={!canUndo} className="flex h-11 items-center gap-2 rounded-full border border-line px-3 text-[15px] disabled:opacity-30 sm:px-4" aria-label={a('تراجع', 'Undo')}>
            <Undo2 size={17} />
            <span className="hidden sm:inline">{a('تراجع', 'Undo')}</span>
          </button>
          {publish && (
            <button
              type="button"
              onClick={() => setAsk(true)}
              disabled={pubState === 'busy'}
              className="relative flex h-11 items-center gap-2 rounded-full bg-brand px-4 text-[15px] font-medium text-brand-ink disabled:opacity-60"
            >
              {pubState === 'busy' ? <Loader2 size={17} className="animate-spin" /> : <Send size={17} />}
              <span className="hidden sm:inline">{a('نشر للزبائن', 'Publish')}</span>
              {unpublished && <span className="absolute -end-0.5 -top-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-[#e0a526]" aria-label={a('تعديلات لم تُنشر', 'Unpublished changes')} />}
            </button>
          )}
          {__CLOUD__ && cloud && <claude-share style={{ '--claude-height': '44px', '--claude-radius': '999px' } as CSSProperties} />}
          {!staff && (
            <>
              <button type="button" onClick={toggle} aria-label="language" className="grid h-11 w-11 place-items-center rounded-full border border-line">
                <Globe size={18} />
              </button>
              <button type="button" onClick={onLock} aria-label={a('قفل', 'Lock')} className="grid h-11 w-11 place-items-center rounded-full bg-ink text-white">
                <Lock size={17} />
              </button>
            </>
          )}
        </div>
        <nav className="no-scrollbar mx-auto flex max-w-[1240px] gap-1 overflow-x-auto px-2 sm:px-4">
          {tabs
            .filter((t) => !t.hidden)
            .map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  session.set('adminTab', t.id);
                }}
                aria-current={current === t.id}
                className={`relative shrink-0 px-3 py-3 text-[15px] ${current === t.id ? 'font-semibold text-brand' : 'text-muted'}`}
              >
                {t.label}
                {t.id === 'items' && <span className="ms-1.5 rounded-full bg-sand px-1.5 text-[12px] text-ink">{data.items.length}</span>}
                <span className={`absolute inset-x-3 bottom-0 h-[3px] rounded-full ${current === t.id ? 'bg-brand' : ''}`} />
              </button>
            ))}
        </nav>
      </header>
      {(cloud || server) && unpublished && publish && (
        <div className="no-print border-b border-[#f0dca8] bg-[#fdf4dc]">
          <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-3 px-4 py-2.5 text-[14px] text-[#6b4e00] sm:px-6">
            <span className="min-w-0 flex-1">
              {!cloud
                ? serverSync
                  ? a('تعديلاتك محفوظة على السيرفر. الزبائن يرونها بعد «نشر للزبائن».', 'Your changes are saved on the server. Guests see them after “Publish to guests”.')
                  : a('تعديلاتك محفوظة على هذا الجهاز فقط. الزبائن يرونها بعد «نشر للزبائن».', 'Your changes are saved on this device only. Guests see them after “Publish to guests”.')
                : a('تعديلاتك محفوظة وتظهر على أجهزتك. الزبائن على الرابط العام يرونها بعد «نشر للزبائن».', 'Your changes are saved and show on your devices. Guests on the public link see them after “Publish”.')}
            </span>
            <button type="button" onClick={() => setAsk(true)} className="h-9 rounded-full bg-[#6b4e00] px-4 text-[13px] font-medium text-white">
              {a('انشر الآن', 'Publish now')}
            </button>
          </div>
        </div>
      )}
      {conflictAt > conflictSeen && (
        <div className="no-print border-b border-[#f3c4bd] bg-[#fde7e4]" role="alert" data-testid="save-conflict">
          <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-3 px-4 py-2.5 text-[14px] text-[#8c1d18] sm:px-6">
            <span className="min-w-0 flex-1">
              {a(
                'جهاز آخر عدّل المنيو قبل أن يُحفظ آخر تعديل لك هنا. أُخذت نسخته حتى لا يُمسح عمله؛ راجع المنيو وأعد تعديلك إن لزم.',
                'Another device changed the menu before your last change here was saved. Its copy was taken so that its work is not undone; look the menu over and make your change again if it is still needed.',
              )}
            </span>
            <button type="button" onClick={() => setConflictSeen(conflictAt)} className="h-9 rounded-full border border-[#8c1d18]/40 px-4 text-[13px] font-medium">
              {a('فهمت', 'Understood')}
            </button>
          </div>
        </div>
      )}
      {pubState && pubState !== 'busy' && (
        <p className="no-print mx-auto mt-4 max-w-[1240px] rounded-2xl bg-[#fbe9e7] px-4 py-3 text-[15px] text-[#8c2b1f] sm:mx-6 lg:mx-auto" role="alert">
          {pubState}
        </p>
      )}
      <main className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6">{body[current]}</main>
      {ask && (
        <Confirm
          danger={false}
          text={
            cloud
              ? a(
                  'نشر المنيو الحالي للزبائن؟ كل من يفتح الرابط العام أو يمسح رمز QR سيرى هذه النسخة. الصفحة ستُعاد تحميلها بعد النشر.',
                  'Publish the current menu to guests? Everyone on the public link or QR codes will see this version. The page reloads after publishing.',
                )
              : a('نشر المنيو الحالي للزبائن؟ كل من يفتح الرابط أو يمسح رمز QR سيرى هذه النسخة.', 'Publish the current menu to guests? Everyone who opens the link or scans a QR code will see this version.')
          }
          yes={a('نشر', 'Publish')}
          onNo={() => setAsk(false)}
          onYes={doPublish}
        />
      )}
      {keyAsk && (
        <OwnerKey
          wrong={keyAsk === 'wrong'}
          publishing={keyFor === 'publish'}
          onNo={() => setKeyAsk('')}
          onOk={async () => {
            setKeyAsk('');
            await syncServer();
            if (keyFor === 'publish') doPublish();
          }}
        />
      )}
      {toast && <Toast text={toast} />}
    </div>
  );
}
