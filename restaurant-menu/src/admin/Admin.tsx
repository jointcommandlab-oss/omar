import { useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, CloudOff, Globe, Loader2, Lock, Undo2 } from 'lucide-react';
import { useData } from '../lib/store';
import { useA, useLang } from '../lib/i18n';
import { session } from '../lib/db';
import ItemsTab from './ItemsTab';
import { CategoriesTab, MenusTab } from './StructureTabs';
import ModifiersTab from './ModifiersTab';
import SettingsTab from './SettingsTab';
import QrTab from './QrTab';
import BackupTab from './BackupTab';

function PinGate({ onOk }: { onOk: () => void }) {
  const { data } = useData();
  const a = useA();
  const { lang } = useLang();
  const [pin, setPin] = useState('');
  const [bad, setBad] = useState(false);
  const Back = lang === 'ar' ? ArrowRight : ArrowLeft;
  const press = (d: string) => {
    const next = (pin + d).slice(0, 8);
    setBad(false);
    setPin(next);
    if (next === data.settings.adminPin) onOk();
    else if (next.length >= data.settings.adminPin.length) {
      setBad(true);
      setTimeout(() => setPin(''), 500);
    }
  };
  return (
    <div className="grid min-h-dvh place-items-center bg-page p-6">
      <div className="w-full max-w-xs text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-brand text-brand-ink">
          <Lock size={26} />
        </span>
        <h1 className="mt-4 text-[22px] font-semibold">{a('لوحة الإدارة', 'Admin panel')}</h1>
        <p className="mt-1 text-muted">{a('أدخل الرمز', 'Enter your PIN')}</p>
        <div className={`mt-5 flex justify-center gap-3 ${bad ? 'animate-pulse' : ''}`} aria-live="polite">
          {Array.from({ length: Math.max(4, data.settings.adminPin.length) }).map((_, i) => (
            <span key={i} className={`h-4 w-4 rounded-full ${i < pin.length ? (bad ? 'bg-[#b3261e]' : 'bg-brand') : 'bg-[#d6d4cc]'}`} />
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
        <a href="#" className="mt-8 inline-flex items-center gap-2 text-muted">
          <Back size={17} />
          {a('رجوع للمنيو', 'Back to the menu')}
        </a>
        {data.isSample && <p className="mt-4 text-[13px] text-muted">{a('الرمز الافتراضي: 1234 — غيّره من الإعدادات.', 'Default PIN: 1234 — change it in Settings.')}</p>}
      </div>
    </div>
  );
}

type Tab = 'items' | 'categories' | 'menus' | 'modifiers' | 'settings' | 'qr' | 'backup';

export default function Admin() {
  const { saveState, undo, canUndo, data } = useData();
  const a = useA();
  const { lang, toggle } = useLang();
  const [ok, setOk] = useState(() => session.get('admin', false));
  const [tab, setTab] = useState<Tab>(() => session.get<Tab>('adminTab', 'items'));
  const Back = lang === 'ar' ? ArrowRight : ArrowLeft;

  if (!ok)
    return (
      <PinGate
        onOk={() => {
          session.set('admin', true);
          setOk(true);
        }}
      />
    );

  const tabs: { id: Tab; label: string }[] = [
    { id: 'items', label: a('الأصناف', 'Dishes') },
    { id: 'categories', label: a('الأقسام', 'Categories') },
    { id: 'menus', label: a('القوائم', 'Menus') },
    { id: 'modifiers', label: a('الإضافات', 'Add-ons') },
    { id: 'settings', label: a('الإعدادات', 'Settings') },
    { id: 'qr', label: a('رموز QR', 'QR codes') },
    { id: 'backup', label: a('النسخ الاحتياطي', 'Backup') },
  ];
  const body: Record<Tab, ReactNode> = {
    items: <ItemsTab />,
    categories: <CategoriesTab />,
    menus: <MenusTab />,
    modifiers: <ModifiersTab />,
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
        <Check size={15} />
        {a('محفوظ', 'Saved')}
      </>
    ) : (
      <span className="flex items-center gap-1.5 text-[#b3261e]">
        <CloudOff size={15} />
        {a('غير محفوظ', 'Not saved')}
      </span>
    );

  return (
    <div className="min-h-dvh bg-page">
      <header className="no-print safe-t sticky top-0 z-30 border-b border-line bg-white">
        <div className="mx-auto flex max-w-[1240px] items-center gap-2 px-4 py-3 sm:px-6">
          <a href="#" className="flex h-11 items-center gap-2 rounded-full border border-line px-4 text-[15px]">
            <Back size={17} />
            <span className="hidden sm:inline">{a('المنيو', 'Menu')}</span>
          </a>
          <h1 className="min-w-0 flex-1 truncate text-[18px] font-semibold">{a('لوحة الإدارة', 'Admin')}</h1>
          <span className="hidden items-center gap-1.5 text-[14px] text-muted sm:flex" role="status">
            {status}
          </span>
          <button type="button" onClick={undo} disabled={!canUndo} className="flex h-11 items-center gap-2 rounded-full border border-line px-4 text-[15px] disabled:opacity-30">
            <Undo2 size={17} />
            <span className="hidden sm:inline">{a('تراجع', 'Undo')}</span>
          </button>
          <button type="button" onClick={toggle} aria-label="language" className="grid h-11 w-11 place-items-center rounded-full border border-line">
            <Globe size={18} />
          </button>
          <button
            type="button"
            onClick={() => {
              session.set('admin', false);
              setOk(false);
            }}
            aria-label={a('قفل', 'Lock')}
            className="grid h-11 w-11 place-items-center rounded-full bg-ink text-white"
          >
            <Lock size={17} />
          </button>
        </div>
        <nav className="no-scrollbar mx-auto flex max-w-[1240px] gap-1 overflow-x-auto px-2 sm:px-4">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                session.set('adminTab', t.id);
              }}
              aria-current={tab === t.id}
              className={`relative shrink-0 px-3 py-3 text-[15px] ${tab === t.id ? 'font-semibold' : 'text-muted'}`}
            >
              {t.label}
              {t.id === 'items' && <span className="ms-1.5 rounded-full bg-[#efeee9] px-1.5 text-[12px]">{data.items.length}</span>}
              <span className={`absolute inset-x-3 bottom-0 h-[3px] rounded-full ${tab === t.id ? 'bg-brand' : ''}`} />
            </button>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6">{body[tab]}</main>
    </div>
  );
}
