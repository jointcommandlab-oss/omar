import { useEffect, useRef, useState } from 'react';
import { Copy, Download, RotateCcw, Upload } from 'lucide-react';
import { normalize, useData } from '../lib/store';
import { useA } from '../lib/i18n';
import { sampleData } from '../data/sample';
import { Confirm } from '../components/ui';
import { Card } from './fields';
import { errCode, use, type Downloads } from '../lib/claude';

const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);

export default function BackupTab() {
  const { data, replace, published, source, savedAt, saveState, mode } = useData();
  const cloud = mode === 'cloud';
  const a = useA();
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');
  const [pending, setPending] = useState<null | { kind: 'import' | 'sample' | 'published'; run: () => void }>(null);
  const [usage, setUsage] = useState('');
  const json = () => JSON.stringify(data);
  const size = new Blob([json()]).size;

  useEffect(() => {
    navigator.storage
      ?.estimate?.()
      .then((e) => e.usage != null && setUsage(kb(e.usage)))
      .catch(() => {});
  }, [data]);

  const download = async () => {
    const text = JSON.stringify(data, null, 1);
    if (cloud) {
      // Inside Claude a page may not download by itself: the platform asks the owner first.
      const dl = await use<Downloads>('downloads');
      if (!dl) {
        setMsg(a('التنزيل غير متاح هنا. استخدم زر النسخ.', 'Download is not available here. Use Copy instead.'));
        return;
      }
      try {
        await dl.save({ filename: 'menu.json', data: text });
        setMsg(a('تم حفظ menu.json', 'menu.json saved'));
      } catch (e) {
        const c = errCode(e);
        setMsg(c === 'declined' ? '' : a('تعذّر الحفظ. استخدم زر النسخ.', 'Could not save. Use Copy instead.'));
      }
      return;
    }
    try {
      const blob = new Blob([text], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'menu.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      setMsg(a('تم تنزيل menu.json', 'menu.json downloaded'));
    } catch {
      setMsg(a('التنزيل غير متاح هنا. استخدم زر النسخ.', 'Download is blocked here. Use Copy instead.'));
    }
  };

  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(json());
      setMsg(a('نُسخت البيانات. الصقها في ملف باسم menu.json.', 'Copied. Paste it into a file named menu.json.'));
    } catch {
      setMsg(a('تعذّر النسخ في هذا المتصفح.', 'Copy is not available in this browser.'));
    }
  };

  const onImport = async (f?: File | null) => {
    if (!f) return;
    try {
      const next = normalize(JSON.parse(await f.text()));
      if (!next) throw new Error('bad');
      setPending({
        kind: 'import',
        run: () => {
          replace({ ...next, updatedAt: Date.now() });
          setMsg(a(`تم استيراد ${next.items.length} صنف`, `Imported ${next.items.length} dishes`));
        },
      });
    } catch {
      setMsg(a('هذا الملف ليس نسخة منيو صالحة.', 'This file is not a valid menu backup.'));
    } finally {
      if (file.current) file.current.value = '';
    }
  };

  const savedText =
    saveState === 'tooBig'
      ? a('المنيو أكبر من المسموح للحفظ السحابي. قلّل الأوصاف الطويلة جداً.', 'The menu is too large for cloud saving. Shorten very long descriptions.')
      : saveState === 'offline'
        ? a('لا يوجد اتصال بالحفظ السحابي الآن.', 'Cloud saving cannot be reached right now.')
        : saveState === 'readonly'
          ? a('للعرض فقط', 'View only')
          : saveState === 'memory'
      ? a('هذا المتصفح لا يسمح بالحفظ — التعديلات تضيع عند الإغلاق. نزّل نسخة احتياطية.', 'This browser does not allow saving — edits are lost on close. Download a backup.')
      : saveState === 'error'
        ? a('تعذّر الحفظ الأخير. نزّل نسخة احتياطية الآن.', 'The last save failed. Download a backup now.')
        : savedAt
          ? `${a('آخر حفظ', 'Last saved')} ${new Date(savedAt).toLocaleTimeString()}`
          : cloud
            ? a('محفوظ في حسابك', 'Saved to your account')
            : a('محفوظ على هذا الجهاز', 'Saved on this device');

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title={a('أين تُحفظ البيانات؟', 'Where is the menu saved?')}>
        <p className="leading-relaxed text-muted">
          {cloud
            ? a(
                'كل تعديل يُحفظ تلقائياً في حسابك على Claude، ويظهر فوراً على أي جهاز تفتح منه المنيو وأنت مسجّل الدخول (مثل آيباد المطعم). الزبائن الذين يفتحون الرابط العام أو رموز QR يرون آخر نسخة نشرتها بزر «نشر للزبائن».',
                'Every change is saved automatically to your Claude account and shows at once on any device where you are signed in (like the café iPad). Guests on the public link or QR codes see the last version you sent with “Publish to guests”.',
              )
            : a(
                'كل تعديل يُحفظ تلقائياً داخل متصفح هذا الجهاز (الآيباد). الأجهزة الأخرى لا ترى التعديلات حتى تنشر ملف menu.json على موقعك، أو تستورده فيها.',
                'Every change is saved automatically in this device’s browser. Other devices only see it once you publish menu.json on your site, or import it on them.',
              )}
        </p>
        <dl className="grid grid-cols-2 gap-3 text-[15px]">
          <div className="rounded-2xl bg-page p-3">
            <dt className="text-[13px] text-muted">{a('الحالة', 'Status')}</dt>
            <dd className={saveState === 'error' || saveState === 'memory' ? 'text-[#b3261e]' : ''}>{savedText}</dd>
          </div>
          <div className="rounded-2xl bg-page p-3">
            <dt className="text-[13px] text-muted">{a('الحجم', 'Size')}</dt>
            <dd className="tabular-nums">
              {kb(size)}
              {usage && <span className="text-muted"> · {a('المستخدم', 'used')} {usage}</span>}
            </dd>
          </div>
          <div className="rounded-2xl bg-page p-3">
            <dt className="text-[13px] text-muted">{a('الأصناف', 'Dishes')}</dt>
            <dd className="tabular-nums">{data.items.length}</dd>
          </div>
          <div className="rounded-2xl bg-page p-3">
            <dt className="text-[13px] text-muted">{a('المصدر', 'Source')}</dt>
            <dd>
              {source === 'local'
                ? a('هذا الجهاز', 'This device')
                : source === 'cloud'
                  ? a('حسابك على Claude', 'Your Claude account')
                  : source === 'published' || source === 'baked'
                    ? a('النسخة المنشورة', 'Published copy')
                    : a('البيانات التجريبية', 'Sample menu')}
            </dd>
          </div>
        </dl>
      </Card>

      <Card title={a('نسخة احتياطية ونشر', 'Backup & publish')}>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={download} className="flex h-12 items-center gap-2 rounded-full bg-brand px-5 text-brand-ink">
            <Download size={18} />
            {a('تنزيل menu.json', 'Download menu.json')}
          </button>
          <button type="button" onClick={copyAll} className="flex h-12 items-center gap-2 rounded-full border border-line bg-white px-5">
            <Copy size={18} />
            {a('نسخ البيانات', 'Copy data')}
          </button>
          <button type="button" onClick={() => file.current?.click()} className="flex h-12 items-center gap-2 rounded-full border border-line bg-white px-5">
            <Upload size={18} />
            {a('استيراد من ملف', 'Import a file')}
          </button>
          <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => onImport(e.target.files?.[0])} />
        </div>
        {msg && (
          <p className="rounded-2xl bg-brand-soft px-4 py-3 text-[15px] text-brand" role="status">
            {msg}
          </p>
        )}
        <ol className="list-decimal space-y-1.5 ps-5 text-[15px] leading-relaxed text-muted">
          <li>{a('نزّل نسخة (أو انسخ البيانات) بعد أي تعديل كبير واحفظها في مكان آمن.', 'Download a copy (or copy the data) after big changes and keep it safe.')}</li>
          {!cloud && <li>{a('لنشر التعديلات لكل الأجهزة ورموز QR: ضع الملف بجانب index.html على موقعك.', 'To publish to every device and QR code: put the file next to index.html on your site.')}</li>}
          {!cloud && <li>{a('أي جهاز يفتح الموقع يأخذ النسخة الأحدث تلقائياً.', 'Any device that opens the site picks up the newest copy.')}</li>}
        </ol>
        {published && !cloud && (
          <div className="rounded-2xl border border-line p-4 text-[15px]">
            <p>
              {a('يوجد ملف منشور على الموقع', 'A published file is on the site')} — {new Date(published.updatedAt || 0).toLocaleString()}
            </p>
            {published.updatedAt !== data.updatedAt && (
              <button
                type="button"
                className="mt-2 h-10 rounded-full border border-line px-4"
                onClick={() =>
                  setPending({
                    kind: 'published',
                    run: () => {
                      replace(published);
                      setMsg(a('تم تحميل النسخة المنشورة', 'Loaded the published copy'));
                    },
                  })
                }
              >
                {a('استخدم النسخة المنشورة على هذا الجهاز', 'Use the published copy on this device')}
              </button>
            )}
          </div>
        )}
      </Card>

      <Card title={a('البدء من جديد', 'Start over')}>
        <p className="text-muted">{a('يعيد منيو أوف كافيه الأصلي كما سُلِّم لك ويحذف كل تعديلاتك. نزّل نسخة احتياطية أولاً.', 'Brings back the original OFF CAFE menu as delivered and removes your changes. Download a backup first.')}</p>
        <button
          type="button"
          className="flex h-12 items-center gap-2 rounded-full border border-[#e5b8b3] px-5 text-[#b3261e]"
          onClick={() =>
            setPending({
              kind: 'sample',
              run: () => {
                replace({ ...sampleData(), updatedAt: Date.now() });
                setMsg(a('عاد المنيو الأصلي', 'Original menu restored'));
              },
            })
          }
        >
          <RotateCcw size={18} />
          {a('استعادة المنيو الأصلي', 'Restore the original menu')}
        </button>
      </Card>

      {pending && (
        <Confirm
          text={
            pending.kind === 'import'
              ? a('استبدال المنيو الحالي بالملف المستورد؟', 'Replace the current menu with the imported file?')
              : pending.kind === 'published'
                ? a('استبدال المنيو على هذا الجهاز بالنسخة المنشورة؟', 'Replace this device’s menu with the published copy?')
                : a('حذف كل التعديلات والعودة للمنيو التجريبي؟', 'Delete every change and go back to the sample menu?')
          }
          yes={a('استبدال', 'Replace')}
          onNo={() => setPending(null)}
          onYes={() => {
            pending.run();
            setPending(null);
          }}
        />
      )}
    </div>
  );
}
