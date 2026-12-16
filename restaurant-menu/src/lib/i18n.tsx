import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { L, Lang } from '../types';
import { tx } from './format';
import { session } from './db';
import { useData } from './store';

const dict = {
  openNow: ['مفتوح الآن', 'Open now'],
  closedNow: ['مغلق الآن', 'Closed now'],
  closesAt: ['يغلق', 'Closes'],
  opensAt: ['يفتح', 'Opens'],
  yourOrder: ['طلبك', 'Your order'],
  viewOrder: ['عرض الطلب', 'View order'],
  browseFull: ['تصفّح القائمة كاملة', 'Browse the full menu'],
  table: ['طاولة', 'Table'],
  dineIn: ['داخل المطعم', 'Dine-in'],
  featured: ['مختاراتنا لك', 'Our picks for you'],
  sections: ['الأقسام', 'Sections'],
  contains: ['يحتوي على', 'Contains'],
  calories: ['سعرة', 'kcal'],
  required: ['مطلوب', 'Required'],
  optional: ['اختياري', 'Optional'],
  chooseOne: ['اختر واحداً', 'Choose one'],
  chooseUpTo: ['حتى', 'Up to'],
  chooseAtLeast: ['اختر على الأقل', 'Choose at least'],
  notes: ['ملاحظات للمطبخ', 'Notes for the kitchen'],
  notesHint: ['مثلاً: بدون بصل، حساسية من…', 'e.g. no onion, allergic to…'],
  addToOrder: ['أضف إلى الطلب', 'Add to order'],
  added: ['أُضيف إلى طلبك', 'Added to your order'],
  soldOut: ['نفدت الكمية', 'Sold out'],
  unavailable: ['غير متوفر حالياً', 'Not available right now'],
  close: ['إغلاق', 'Close'],
  back: ['رجوع', 'Back'],
  backToMenu: ['رجوع للمنيو', 'Back to menu'],
  emptyOrder: ['طلبك فارغ', 'Your order is empty'],
  emptyOrderHint: ['اختر أطباقك من المنيو وستظهر هنا.', 'Pick dishes from the menu and they will show up here.'],
  subtotal: ['المجموع', 'Subtotal'],
  serviceFee: ['رسوم الخدمة', 'Service fee'],
  vat: ['ضريبة القيمة المضافة', 'VAT'],
  vatIncluded: ['شاملة', 'included'],
  total: ['الإجمالي', 'Total'],
  showWaiter: ['اعرض الطلب على النادل', 'Show order to waiter'],
  sendWhatsapp: ['أرسل الطلب عبر واتساب', 'Send order on WhatsApp'],
  sendOrder: ['تأكيد الطلب وإرساله', 'Confirm and send the order'],
  sendOrderHint: ['يصل طلبك مباشرة إلى الكاشير والمطبخ، والدفع بعد أن تنتهي.', 'Your order goes straight to the cashier and the kitchen. You pay when you are done.'],
  tableBill: ['فاتورة الطاولة', 'The table’s bill'],
  yourOrders: ['طلباتكم', 'Your orders'],
  payBill: ['ادفع الفاتورة', 'Pay the bill'],
  clearOrder: ['مسح الطلب', 'Clear order'],
  clearOrderQ: ['مسح كل الأصناف من الطلب؟', 'Remove everything from the order?'],
  cancel: ['إلغاء', 'Cancel'],
  confirm: ['تأكيد', 'Confirm'],
  tableNumber: ['رقم الطاولة', 'Table number'],
  orderNote: ['ملاحظة على الطلب', 'Note for the order'],
  orderFor: ['طلب', 'Order'],
  waiterDone: ['تم استلام الطلب — طلب جديد', 'Order taken — start a new one'],
  editOrder: ['تعديل الطلب', 'Edit order'],
  search: ['ابحث في المنيو', 'Search the menu'],
  noResults: ['لا توجد نتائج', 'No dishes found'],
  viewMenu: ['عرض المنيو', 'View menu'],
  goodToKnow: ['معلومات مهمة', 'Good to know'],
  followUs: ['تابعنا', 'Follow us'],
  leaveReview: ['قيّم تجربتك', 'Leave a review'],
  location: ['الموقع', 'Location'],
  call: ['اتصل', 'Call'],
  staff: ['دخول الإدارة', 'Staff login'],
  stillHere: ['هل ما زلت تتصفّح؟', 'Still browsing?'],
  stillHereHint: ['سيُمسح الطلب ويعود المنيو للبداية خلال', 'The order will be cleared and the menu will restart in'],
  seconds: ['ثانية', 'seconds'],
  keepGoing: ['نعم، أكمل', 'Yes, keep going'],
  otherMenus: ['قوائم أخرى', 'Other menus'],
  expand: ['تكبير الصورة', 'Enlarge photo'],
  remove: ['حذف', 'Remove'],
  each: ['للواحد', 'each'],
  menus: ['القوائم', 'Menus'],
} as const;

export type Key = keyof typeof dict;

interface LangCtx {
  lang: Lang;
  setLang: (l: Lang) => void;
  toggle: () => void;
  t: (k: Key) => string;
  tl: (text: L | undefined) => string;
  /** Both languages, for staff-facing text. */
  other: Lang;
  /** "3 أصناف" / "3 items". */
  count: (n: number) => string;
}

export function countLabel(n: number, lang: Lang) {
  if (lang === 'en') return n === 1 ? '1 item' : `${n} items`;
  if (n === 1) return 'صنف واحد';
  if (n === 2) return 'صنفان';
  if (n >= 3 && n <= 10) return `${n} أصناف`;
  return `${n} صنفاً`;
}

const Ctx = createContext<LangCtx | null>(null);

export function LangProvider({ children }: { children: ReactNode }) {
  const { data, ready } = useData();
  const [lang, setLangState] = useState<Lang>(() => session.get<Lang | null>('lang', null) ?? 'ar');
  const [chosen, setChosen] = useState(() => session.get<Lang | null>('lang', null) !== null);

  useEffect(() => {
    if (ready && !chosen) setLangState(data.settings.defaultLang);
  }, [ready, chosen, data.settings.defaultLang]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    setChosen(true);
    session.set('lang', l);
  }, []);

  const value = useMemo<LangCtx>(
    () => ({
      lang,
      setLang,
      toggle: () => setLang(lang === 'ar' ? 'en' : 'ar'),
      t: (k) => dict[k][lang === 'ar' ? 0 : 1],
      tl: (text) => tx(text, lang),
      other: lang === 'ar' ? 'en' : 'ar',
      count: (n) => countLabel(n, lang),
    }),
    [lang, setLang],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLang() {
  const v = useContext(Ctx);
  if (!v) throw new Error('LangProvider missing');
  return v;
}

/** Inline pair for admin labels: a("الاسم", "Name"). */
export function useA() {
  const { lang } = useLang();
  return (ar: string, en: string) => (lang === 'ar' ? ar : en);
}
