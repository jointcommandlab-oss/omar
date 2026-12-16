import { useState } from 'react';
import type { Settings } from '../types';
import { useData } from '../lib/store';
import { useA, useLang } from '../lib/i18n';
import { resizeImage } from '../lib/image';
import { setPin as storePin } from '../lib/pin';
import { ownerKey } from '../lib/server';
import { THEMES } from '../lib/themes';
import { tx } from '../lib/format';
import { Card, Field, ImageInput, inputCls, NumberInput, TextPair, Toggle } from './fields';

export default function SettingsTab() {
  const { data, update, savePhoto, server, serverSync, syncServer } = useData();
  const [cleared, setCleared] = useState(false);
  const keySaved = !cleared && (serverSync || !!ownerKey.get());
  const a = useA();
  const { lang } = useLang();
  const s = data.settings;
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) =>
    update((d) => {
      d.settings[k] = v;
    }, `settings.${String(k)}`);
  const days = [a('الأحد', 'Sunday'), a('الاثنين', 'Monday'), a('الثلاثاء', 'Tuesday'), a('الأربعاء', 'Wednesday'), a('الخميس', 'Thursday'), a('الجمعة', 'Friday'), a('السبت', 'Saturday')];
  const [pin, setPin] = useState('');
  const [pinMsg, setPinMsg] = useState('');

  const text = (k: keyof Settings, label: string, placeholder = '', ltr = true) => (
    <Field label={label}>
      <input className={inputCls} dir={ltr ? 'ltr' : undefined} value={String(s[k] ?? '')} placeholder={placeholder} onChange={(e) => set(k, e.target.value as never)} />
    </Field>
  );

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title={a('معلومات المطعم', 'Restaurant')}>
        <TextPair label={a('اسم المطعم', 'Name')} value={s.name} onChange={(v) => set('name', v)} required />
        <TextPair
          label={a('عبارة الترحيب (تُكتب للزبون أول ما يفتح المنيو)', 'Welcome line (written when a guest opens the menu)')}
          value={s.greeting}
          onChange={(v) => set('greeting', v)}
        />
        <TextPair label={a('جملة تعريفية', 'Tagline')} value={s.tagline} onChange={(v) => set('tagline', v)} />
        <TextPair label={a('العنوان', 'Address')} value={s.address} onChange={(v) => set('address', v)} />
        <div className="grid gap-4 sm:grid-cols-2">
          <ImageInput
            label={a('الشعار', 'Logo')}
            aspect="aspect-square"
            contain
            value={s.logo}
            hint={a('PNG بخلفية شفافة أفضل', 'PNG with a transparent background works best')}
            onFile={async (f) => set('logo', await savePhoto(await resizeImage(f, 512, 'image/png')))}
            onClear={() => set('logo', undefined)}
          />
          <ImageInput
            label={a('صورة الغلاف', 'Cover photo')}
            aspect="aspect-square"
            value={s.cover}
            hint={a('تظهر في شاشة الترحيب وأعلى المنيو', 'Shown on the welcome screen and the top of the menu')}
            onFile={async (f) => set('cover', await savePhoto(await resizeImage(f, 1800, 'image/jpeg', 0.8)))}
            onClear={() => set('cover', undefined)}
          />
        </div>
      </Card>

      <div className="space-y-5">
        <Card title={a('الألوان', 'Colours')}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {THEMES.map((th) => {
              const on = s.brandColor.toLowerCase() === th.brand && s.pageColor.toLowerCase() === th.page;
              return (
                <button
                  key={th.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    update((d) => {
                      d.settings.brandColor = th.brand;
                      d.settings.pageColor = th.page;
                    })
                  }
                  className={`overflow-hidden rounded-2xl border-2 text-start transition ${on ? 'border-ink shadow-card' : 'border-line'}`}
                >
                  <span className="flex h-16" style={{ background: th.page }}>
                    <span className="m-2 flex-1 rounded-xl" style={{ background: th.brand }} />
                    <span className="my-2 me-2 w-6 rounded-lg bg-white" />
                  </span>
                  <span className="block bg-white px-3 py-2 text-[14px] font-medium">{tx(th.name, lang)}</span>
                </button>
              );
            })}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={a('اللون الأساسي (مخصص)', 'Main colour (custom)')}>
              <input type="color" value={s.brandColor} onChange={(e) => set('brandColor', e.target.value)} className="h-12 w-full cursor-pointer rounded-xl border border-line bg-white p-1" />
            </Field>
            <Field label={a('لون الخلفية (مخصص)', 'Page colour (custom)')}>
              <input type="color" value={s.pageColor} onChange={(e) => set('pageColor', e.target.value)} className="h-12 w-full cursor-pointer rounded-xl border border-line bg-white p-1" />
            </Field>
          </div>
        </Card>

        <Card title={a('الأسعار والضريبة', 'Prices & tax')}>
          <TextPair label={a('العملة', 'Currency')} value={s.currency} onChange={(v) => set('currency', v)} />
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={a('الكسور العشرية', 'Decimals')}>
              <select className={inputCls} value={s.decimals} onChange={(e) => set('decimals', Number(e.target.value) as 0 | 2)}>
                <option value={2}>45.00</option>
                <option value={0}>45</option>
              </select>
            </Field>
            <Field label={a('ضريبة القيمة المضافة', 'VAT')}>
              <NumberInput value={s.vatPct} step={0.5} suffix="%" onChange={(v) => set('vatPct', v ?? 0)} />
            </Field>
            <Field label={a('رسوم الخدمة', 'Service fee')}>
              <NumberInput value={s.serviceFeePct} step={0.5} suffix="%" onChange={(v) => set('serviceFeePct', v ?? 0)} />
            </Field>
          </div>
          <Toggle label={a('الأسعار تشمل الضريبة', 'Prices include VAT')} checked={s.pricesIncludeVat} onChange={(v) => set('pricesIncludeVat', v)} />
        </Card>
      </div>

      <Card title={a('ساعات العمل', 'Opening hours')}>
        <p className="text-[13px] text-muted">{a('إذا كان الإغلاق بعد منتصف الليل اكتب مثلاً 02:00.', 'If you close after midnight, enter e.g. 02:00.')}</p>
        <ul className="divide-y divide-line">
          {s.hours.map((h, i) => (
            <li key={i} className="flex flex-wrap items-center gap-3 py-2">
              <span className="w-24 text-[15px] font-medium">{days[i]}</span>
              <label className="flex items-center gap-2 text-[14px]">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-[var(--brand)]"
                  checked={!h.closed}
                  onChange={(e) => update((d) => void (d.settings.hours[i].closed = !e.target.checked))}
                />
                {h.closed ? a('مغلق', 'Closed') : a('مفتوح', 'Open')}
              </label>
              {!h.closed && (
                <span className="flex flex-1 items-center gap-2" dir="ltr">
                  <input type="time" className="h-12 rounded-xl border border-line bg-white px-3 text-[16px] outline-none focus:border-brand" value={h.open} onChange={(e) => update((d) => void (d.settings.hours[i].open = e.target.value), `h${i}o`)} />
                  –
                  <input type="time" className="h-12 rounded-xl border border-line bg-white px-3 text-[16px] outline-none focus:border-brand" value={h.close} onChange={(e) => update((d) => void (d.settings.hours[i].close = e.target.value), `h${i}c`)} />
                </span>
              )}
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="h-10 rounded-full border border-line px-4 text-[14px]"
          onClick={() => update((d) => d.settings.hours.forEach((h) => Object.assign(h, d.settings.hours[0])))}
        >
          {a('نسخ أوقات الأحد لكل الأيام', 'Copy Sunday to every day')}
        </button>
      </Card>

      <Card title={a('التواصل والحسابات', 'Contact & social')}>
        <div className="grid gap-4 sm:grid-cols-2">
          {text('phone', a('الهاتف', 'Phone'), '+971 4 000 0000')}
          {text('whatsapp', a('واتساب لاستقبال الطلبات', 'WhatsApp for orders'), '9715XXXXXXXX')}
          {text('instagram', 'Instagram', '@yourplace')}
          {text('facebook', 'Facebook', 'yourplace')}
          {text('tiktok', 'TikTok', '@yourplace')}
          {text('snapchat', 'Snapchat', 'yourplace')}
          {text('website', a('الموقع الإلكتروني', 'Website'), 'yourplace.ae')}
          {text('mapsUrl', a('رابط الموقع على الخريطة', 'Map link'), 'https://maps.google.com/…')}
        </div>
        {text('reviewUrl', a('رابط التقييم (Google)', 'Review link (Google)'), 'https://g.page/r/…/review')}
        <p className="text-[13px] text-muted">{a('رقم واتساب بالصيغة الدولية بدون + أو أصفار، مثل 971501234567. اتركه فارغاً لإخفاء زر واتساب.', 'WhatsApp in international form without + or leading zeros, e.g. 971501234567. Leave empty to hide the WhatsApp button.')}</p>
      </Card>

      <Card title={a('معلومات مهمة (أسفل المنيو)', 'Good to know (menu footer)')}>
        <TextPair label={a('النص', 'Text')} value={s.goodToKnow} onChange={(v) => set('goodToKnow', v)} multiline />
      </Card>

      <Card title={a('الطلب وهذا الجهاز', 'Ordering & this device')}>
        <Field label={a('طريقة عمل المنيو', 'Menu mode')}>
          <select className={inputCls} value={s.orderMode} onChange={(e) => set('orderMode', e.target.value as Settings['orderMode'])}>
            <option value="order">{a('الزبون يجهّز طلبه ويعرضه على النادل', 'Guests build an order and show it to the waiter')}</option>
            <option value="browse">{a('عرض فقط بدون طلب', 'Browse only, no ordering')}</option>
          </select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={a('رقم الطاولة لهذا الآيباد', 'Table for this iPad')} hint={a('اتركه فارغاً ليكتبه الزبون أو النادل في الطلب', 'Leave empty to type it in the order')}>
            <input className={inputCls} value={s.table} onChange={(e) => set('table', e.target.value.slice(0, 8))} placeholder="12" />
          </Field>
          <Field label={a('إعادة الضبط بعد عدم الاستخدام', 'Reset when left alone')} hint={a('دقائق، 0 = أبداً', 'minutes, 0 = never')}>
            <NumberInput value={s.idleMinutes} suffix={a('دقيقة', 'min')} onChange={(v) => set('idleMinutes', v ?? 0)} />
          </Field>
        </div>
        <Field label={a('لغة البداية', 'Start language')}>
          <select className={inputCls} value={s.defaultLang} onChange={(e) => set('defaultLang', e.target.value as Settings['defaultLang'])}>
            <option value="ar">العربية</option>
            <option value="en">English</option>
          </select>
        </Field>
        <Toggle label={a('شاشة ترحيب عند البداية', 'Welcome screen at start')} checked={s.showWelcome} onChange={(v) => set('showWelcome', v)} />
      </Card>

      <Card title={a('رمز قفل الإدارة على هذا الجهاز', 'Admin PIN on this device')}>
        <p className="text-[14px] text-muted">
          {a('يمنع الزبائن من فتح لوحة الإدارة على آيباد المطعم. يُحفظ على هذا الجهاز فقط ولا يُنشر.', 'Keeps guests out of the admin panel on the café iPad. Kept on this device only, never published.')}
          {__CLOUD__ && ` ${a('داخل Claude، التعديل أصلاً مسموح لمالك الحساب وحده.', 'Inside Claude, only the account owner can edit anyway.')}`}
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <Field label={a('رمز جديد (4 أرقام أو أكثر)', 'New PIN (4+ digits)')} className="flex-1">
            <input className={inputCls} inputMode="numeric" dir="ltr" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))} />
          </Field>
          <button
            type="button"
            className="h-12 rounded-full bg-ink px-5 text-white disabled:opacity-30"
            disabled={pin.length < 4}
            onClick={() => {
              setPinMsg(storePin(pin) ? a('تم تغيير الرمز على هذا الجهاز', 'PIN changed on this device') : a('تعذّر حفظ الرمز على هذا الجهاز', 'Could not save the PIN on this device'));
              setPin('');
            }}
          >
            {a('تغيير', 'Change')}
          </button>
        </div>
        {pinMsg && <p className="text-[14px] text-brand">{pinMsg}</p>}
      </Card>

      {server && (
        <Card title={a('مفتاح المالك على هذا الجهاز', 'Owner key on this device')}>
          <p className="text-[14px] text-muted">
            {a(
              'حفظ التعديلات على السيرفر ونشرها للزبائن يحتاجان مفتاح المالك الذي أنشأه السيرفر. يُكتب مرة واحدة ويُحفظ على هذا الجهاز فقط. احذفه من هنا إذا كان الجهاز مشتركاً.',
              'Saving changes on the server and publishing them to guests need the owner key the server made. It is typed once and kept on this device only. Remove it here if the device is shared.',
            )}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <span data-testid="owner-key-state" className="text-[15px] font-medium">
              {keySaved ? a('المفتاح محفوظ على هذا الجهاز ✓', 'The key is kept on this device ✓') : a('غير محفوظ: سيُطلب عند فتح الإدارة أو النشر', 'Not kept: it is asked for when you open the panel or publish')}
            </span>
            {keySaved && (
              <button
                type="button"
                onClick={() => {
                  ownerKey.clear();
                  setCleared(true);
                  syncServer();
                }}
                className="h-10 rounded-full border border-line px-4 text-[14px]"
              >
                {a('احذف المفتاح من هذا الجهاز', 'Remove the key from this device')}
              </button>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
