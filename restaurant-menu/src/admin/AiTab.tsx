import { useEffect, useRef, useState } from 'react';
import { Camera, Check, ImagePlus, Loader2, Sparkles, Wand2, X } from 'lucide-react';
import { useData } from '../lib/store';
import { useA, useLang } from '../lib/i18n';
import { AI_GONE, aiErrorText, applyProposals, improveMany, readMenuPhotos, useAI, type NewCategory, type NewMenu, type Proposal } from '../lib/ai';
import { errCode } from '../lib/claude';
import { resizeToBlob } from '../lib/image';
import { price, tx, uid } from '../lib/format';
import { ALLERGENS } from '../lib/icons';
import { Confirm } from '../components/ui';
import { Card, inputCls, NumberInput, Toggle } from './fields';

type Review = { kind: 'import' | 'polish'; items: Proposal[]; newCategories: NewCategory[]; newMenus: NewMenu[]; unreadable: string[] };

/** Photos go to Claude a little smaller: faster, and well within its limits. */
const shrink = (f: File) => resizeToBlob(f, 2000, 0.85);

export default function AiTab() {
  const { data, update } = useData();
  const { sample, images, disable, askLimits } = useAI();
  const a = useA();
  const { lang, tl } = useLang();
  const file = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([]);
  const [busy, setBusy] = useState<'' | 'import' | 'polish'>('');
  const [progress, setProgress] = useState(0);
  const [err, setErr] = useState('');
  const [done, setDone] = useState('');
  const [review, setReview] = useState<Review | null>(null);
  const [replaceAll, setReplaceAll] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const ctl = useRef<AbortController | null>(null);
  useEffect(() => askLimits(), [askLimits]);

  if (!sample) {
    return (
      <Card title={a('الذكاء الاصطناعي', 'AI tools')}>
        <p className="text-muted">
          {a('أدوات الذكاء الاصطناعي تعمل عند فتح المنيو داخل Claude وأنت مسجّل الدخول.', 'AI tools work when the menu is opened inside Claude while you are signed in.')}
        </p>
      </Card>
    );
  }

  const fail = (e: unknown) => {
    if (errCode(e) === 'cancelled') return;
    setErr(aiErrorText(e, lang));
    if (AI_GONE.has(errCode(e))) disable();
  };

  const addPhotos = (list: FileList | null) => {
    if (!list) return;
    const next = [...photos, ...Array.from(list).filter((f) => f.type.startsWith('image/')).map((f) => ({ file: f, url: URL.createObjectURL(f) }))].slice(0, 8);
    setPhotos(next);
    if (file.current) file.current.value = '';
  };

  const runImport = async () => {
    if (!photos.length) return;
    setBusy('import');
    setErr('');
    setDone('');
    setProgress(0);
    const c = new AbortController();
    ctl.current = c;
    try {
      const blobs = await Promise.all(photos.map((p) => shrink(p.file)));
      const r = await readMenuPhotos(sample, data, blobs, c.signal, (t) => setProgress((t.match(/"name"\s*:/g) ?? []).length));
      if (!r.items.length) setErr(a('لم أجد أصنافاً في الصور. جرّب صوراً أوضح أو أقرب.', 'No items found in the photos. Try clearer, closer photos.'));
      else setReview({ kind: 'import', ...r });
    } catch (e) {
      fail(e);
    } finally {
      setBusy('');
      ctl.current = null;
    }
  };

  const needsPolish = data.items.filter((i) => !i.name.en.trim() || !i.name.ar.trim() || !i.description.ar.trim() || !i.description.en.trim());
  const runPolish = async (all: boolean) => {
    const list = (all ? data.items : needsPolish).slice(0, 25);
    if (!list.length) return;
    setBusy('polish');
    setErr('');
    setDone('');
    const c = new AbortController();
    ctl.current = c;
    try {
      const items = await improveMany(sample, data, list, c.signal);
      if (!items.length) setErr(a('لم يصل اقتراح. جرّب مرة أخرى.', 'No suggestions came back. Please try again.'));
      else setReview({ kind: 'polish', items, newCategories: [], newMenus: [], unreadable: [] });
    } catch (e) {
      fail(e);
    } finally {
      setBusy('');
      ctl.current = null;
    }
  };

  const apply = () => {
    if (!review) return;
    let n = 0;
    update((d) => {
      if (review.kind === 'import' && replaceAll) {
        d.items = [];
      }
      n = applyProposals(d, review.items, review.newCategories, review.newMenus, () => uid('').slice(1));
      if (review.kind === 'import' && replaceAll) {
        // Drop the empty sample sections left behind.
        const used = new Set(d.items.map((i) => i.categoryId));
        d.categories = d.categories.filter((c) => used.has(c.id));
        d.menus.forEach((m) => (m.categoryIds = m.categoryIds.filter((id) => used.has(id))));
        d.menus = d.menus.filter((m) => m.categoryIds.length > 0);
      }
    });
    setDone(review.kind === 'import' ? a(`تم تحديث المنيو: ${n} صنف ✓`, `Menu updated: ${n} items ✓`) : a(`تم تحسين ${n} صنف ✓`, `${n} items polished ✓`));
    setReview(null);
    setPhotos([]);
    setReplaceAll(false);
  };

  const catName = (id: string) => {
    if (id.startsWith('new:')) {
      const nc = review?.newCategories.find((c) => `new:${c.key}` === id);
      return nc ? `${tx(nc.name, lang)} ${a('(قسم جديد)', '(new)')}` : id;
    }
    return tl(data.categories.find((c) => c.id === id)?.name);
  };

  if (review) {
    const picked = review.items.filter((p) => p.include).length;
    const setP = (key: string, patch: Partial<Proposal>) => setReview((r) => r && { ...r, items: r.items.map((p) => (p.key === key ? { ...p, ...patch } : p)) });
    const groups = [...new Set(review.items.map((p) => p.categoryId))];
    return (
      <div className="space-y-5">
        <Card title={review.kind === 'import' ? a('راجع الأصناف قبل الإضافة', 'Review before adding') : a('راجع التحسينات', 'Review the changes')}>
          <p className="text-[15px] text-muted">
            {review.kind === 'import'
              ? a('قرأ الذكاء الاصطناعي هذه الأصناف من صورك ووزّعها على الأقسام. صحّح أي سعر أو قسم، وألغِ تحديد ما لا تريده.', 'AI read these items from your photos and sorted them. Fix any price or section, and untick what you don’t want.')
              : a('هذه الأسماء والأوصاف المقترحة. ألغِ تحديد ما لا تريده.', 'These are the suggested names and descriptions. Untick what you don’t want.')}
          </p>
          {review.unreadable.length > 0 && (
            <ul className="rounded-2xl bg-[#fff3cd] px-4 py-3 text-[14px] text-[#7a5a00]">
              {review.unreadable.map((u, i) => (
                <li key={i}>• {u}</li>
              ))}
            </ul>
          )}
          {review.kind === 'import' && (
            <label className="flex items-center gap-3 rounded-2xl border border-line p-3 text-[15px]">
              <input type="checkbox" className="h-5 w-5 accent-[var(--brand)]" checked={replaceAll} onChange={(e) => setReplaceAll(e.target.checked)} />
              <span>
                <span className="block font-medium">{a('استبدل كل الأصناف الحالية', 'Replace every current item')}</span>
                <span className="block text-[13px] text-muted">{a('مناسب لاستبدال المنيو التجريبي بمنيو المطعم. الإضافات والإعدادات تبقى.', 'Good for swapping the sample menu for yours. Add-ons and settings stay.')}</span>
              </span>
            </label>
          )}
        </Card>

        {groups.map((g) => (
          <section key={g}>
            <h3 className="mb-2 font-display text-[22px] font-semibold text-brand">{catName(g)}</h3>
            <ul className="space-y-2">
              {review.items
                .filter((p) => p.categoryId === g)
                .map((p) => (
                  <li key={p.key} className={`rounded-2xl border bg-white p-4 shadow-card transition ${p.include ? 'border-line' : 'border-line opacity-50'}`}>
                    <div className="flex items-start gap-3">
                      <input type="checkbox" aria-label={tx(p.name, lang)} className="mt-1 h-5 w-5 shrink-0 accent-[var(--brand)]" checked={p.include} onChange={(e) => setP(p.key, { include: e.target.checked })} />
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="font-semibold">
                          {p.name.ar} <span className="text-muted">·</span> <span lang="en">{p.name.en}</span>
                          {review.kind === 'import' && p.itemId && !replaceAll && (
                            <span className="ms-2 inline-block rounded-full bg-brand-soft px-2 py-0.5 align-middle text-[12px] font-medium text-brand">{a('موجود — سيتحدّث', 'On the menu — will update')}</span>
                          )}
                        </p>
                        <p className="text-[14px] text-muted">{p.description.ar}</p>
                        <p className="text-[14px] text-muted" lang="en" dir="ltr">
                          {p.description.en}
                        </p>
                        {p.allergens.length > 0 && (
                          <p className="text-[13px] text-muted">
                            {a('يحتوي على: ', 'Contains: ')}
                            {p.allergens.map((x) => tl(ALLERGENS.find((al) => al.id === x)?.name)).join('، ')}
                          </p>
                        )}
                      </div>
                      {review.kind === 'import' ? (
                        <div className="w-28 shrink-0 space-y-2 sm:w-44">
                          <NumberInput value={p.price} step={0.5} onChange={(v) => setP(p.key, { price: v ?? 0 })} suffix={tl(data.settings.currency)} />
                          <select className={`${inputCls} hidden sm:block`} value={p.categoryId} onChange={(e) => setP(p.key, { categoryId: e.target.value })} aria-label={a('القسم', 'Section')}>
                            {data.categories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {tl(c.name)}
                              </option>
                            ))}
                            {review.newCategories.map((c) => (
                              <option key={c.key} value={`new:${c.key}`}>
                                {tx(c.name, lang)} {a('(جديد)', '(new)')}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <span className="shrink-0 text-[15px] font-semibold text-brand tabular-nums">{price(p.price, data.settings, lang)}</span>
                      )}
                    </div>
                  </li>
                ))}
            </ul>
          </section>
        ))}

        <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-3 border-t border-line bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
          <button
            type="button"
            disabled={!picked}
            onClick={() => (review.kind === 'import' && replaceAll ? setConfirmReplace(true) : apply())}
            className="flex h-12 items-center gap-2 rounded-full bg-brand px-6 text-[16px] font-medium text-brand-ink disabled:opacity-40"
          >
            <Check size={18} />
            {review.kind === 'import' ? a(`أضف ${picked} صنف`, `Add ${picked} items`) : a(`اعتمد ${picked}`, `Apply ${picked}`)}
          </button>
          <button type="button" onClick={() => setReview(null)} className="h-12 rounded-full border border-line px-5">
            {a('إلغاء', 'Cancel')}
          </button>
        </div>
        {confirmReplace && (
          <Confirm
            text={a('سيتم حذف كل الأصناف الحالية ووضع الأصناف الجديدة مكانها. متأكد؟', 'Every current item will be removed and replaced by the new ones. Sure?')}
            yes={a('استبدال', 'Replace')}
            onNo={() => setConfirmReplace(false)}
            onYes={() => {
              setConfirmReplace(false);
              apply();
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {done && <p className="anim-rise rounded-2xl bg-brand-soft px-4 py-3 text-[15px] font-medium text-brand lg:col-span-2" role="status">{done}</p>}
      {err && <p className="rounded-2xl bg-[#fbe9e7] px-4 py-3 text-[15px] text-[#8c2b1f] lg:col-span-2" role="alert">{err}</p>}

      <div className="lg:col-span-2">
        <Card title={a('مساعد الزبائن', 'The guests’ assistant')}>
          <p className="text-[15px] leading-relaxed text-muted">
            {a(
              'المساعد الذكي يعمل عند كل زبون يفتح المنيو، بدون حساب وبدون أي خدمة خارجية: يجيب من أصنافك وأسعارك مباشرة.',
              'The assistant works for every guest who opens the menu, with no account and no outside service: it answers from your own dishes and prices.',
            )}
          </p>
          <Toggle
            label={a('استخدم ذكاء Claude حيث يتوفر', 'Let Claude answer where it can')}
            hint={a(
              'مغلق: الجميع يستخدم المساعد المدمج. مفتوح: من فتح المنيو وهو مسجّل الدخول في Claude (مثل آيباد المطعم) يجيبه Claude بدل المساعد المدمج.',
              'Off: everyone gets the built-in assistant. On: a guest who is signed in to Claude (the café’s iPad, say) is answered by Claude instead.',
            )}
            checked={!!data.settings.claudeAssistant}
            onChange={(v) =>
              update((d) => {
                d.settings.claudeAssistant = v;
              }, 'settings.claudeAssistant')
            }
          />
        </Card>
      </div>

      <Card title={a('أضف المنيو من الصور', 'Add your menu from photos')}>
        <p className="text-[15px] leading-relaxed text-muted">
          {a(
            'صوّر المنيو الحالي (المطبوع أو المكتوب) وارفع الصور هنا. الذكاء الاصطناعي يقرأ الأصناف والأسعار، يوزّعها على الأقسام (الريوق، الساندويتشات، البرجر، القهوة، العصائر…)، ويكتب أسماء وأوصافاً مرتبة بالعربي والإنجليزي. تراجعها قبل الإضافة.',
            'Photograph your current menu (printed or handwritten) and upload the photos. AI reads the items and prices, sorts them into sections (breakfast, sandwiches, burgers, coffee, juices…) and writes neat Arabic and English names and descriptions. You review them before anything is added.',
          )}
        </p>
        {images ? (
          <>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {photos.map((p, i) => (
                <div key={p.url} className="relative aspect-[3/4] overflow-hidden rounded-xl border border-line">
                  <img src={p.url} alt="" className="h-full w-full object-cover" />
                  <button
                    type="button"
                    aria-label={a('إزالة', 'Remove')}
                    onClick={() => setPhotos((ps) => ps.filter((_, k) => k !== i))}
                    className="absolute end-1 top-1 grid h-8 w-8 place-items-center rounded-full bg-white/90 shadow"
                  >
                    <X size={15} />
                  </button>
                </div>
              ))}
              {photos.length < 8 && (
                <button
                  type="button"
                  onClick={() => file.current?.click()}
                  className="grid aspect-[3/4] place-items-center rounded-xl border-2 border-dashed border-line bg-page text-muted"
                >
                  <span className="flex flex-col items-center gap-1 text-[13px]">
                    {photos.length ? <ImagePlus size={24} /> : <Camera size={24} />}
                    {a('أضف صورة', 'Add photo')}
                  </span>
                </button>
              )}
            </div>
            <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => addPhotos(e.target.files)} />
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={!photos.length || !!busy}
                onClick={runImport}
                className="flex h-12 items-center gap-2 rounded-full bg-brand px-5 text-[16px] font-medium text-brand-ink disabled:opacity-40"
              >
                {busy === 'import' ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={18} />}
                {busy === 'import' ? a('يقرأ المنيو…', 'Reading the menu…') : a('اقرأ الصور ووزّع الأصناف', 'Read and sort the items')}
              </button>
              {busy === 'import' && (
                <>
                  <span className="text-[14px] text-muted tabular-nums">{progress > 0 ? a(`وجد ${progress} صنف حتى الآن…`, `${progress} found so far…`) : a('قد يستغرق دقيقة أو اثنتين', 'This can take a minute or two')}</span>
                  <button type="button" onClick={() => ctl.current?.abort()} className="h-10 rounded-full border border-line px-4 text-[14px]">
                    {a('إيقاف', 'Stop')}
                  </button>
                </>
              )}
            </div>
          </>
        ) : (
          <p className="rounded-2xl bg-page px-4 py-3 text-[14px] text-muted">{a('إرسال الصور للذكاء الاصطناعي غير متاح في هذا العرض.', 'Sending photos to AI is not available in this view.')}</p>
        )}
      </Card>

      <Card title={a('حسّن كلام المنيو', 'Polish the menu wording')}>
        <p className="text-[15px] leading-relaxed text-muted">
          {a(
            'يكتب الذكاء الاصطناعي أسماء وأوصافاً مرتبة بالعربي والإنجليزي، يكمل الترجمة الناقصة، ويقترح مسببات الحساسية. مثلاً «برجر» تصبح «برجر لحم كلاسيك» مع وصف قصير.',
            'AI writes neat names and descriptions in Arabic and English, fills in missing translations and suggests allergens. “Burger” becomes “Classic beef burger” with a short description.',
          )}
        </p>
        <p className="text-[14px]">
          {needsPolish.length > 0
            ? a(`${needsPolish.length} صنف ينقصه وصف أو ترجمة.`, `${needsPolish.length} items miss a description or translation.`)
            : a('كل الأصناف لها أسماء وأوصاف باللغتين.', 'Every item has names and descriptions in both languages.')}
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={!needsPolish.length || !!busy}
            onClick={() => runPolish(false)}
            className="flex h-12 items-center gap-2 rounded-full bg-brand px-5 text-[16px] font-medium text-brand-ink disabled:opacity-40"
          >
            {busy === 'polish' ? <Loader2 size={18} className="animate-spin" /> : <Wand2 size={18} />}
            {a('أكمل الناقص', 'Fill in what’s missing')}
          </button>
          <button type="button" disabled={!!busy || !data.items.length} onClick={() => runPolish(true)} className="flex h-12 items-center gap-2 rounded-full border border-line bg-white px-5 disabled:opacity-40">
            <Sparkles size={18} />
            {a('حسّن أول 25 صنف', 'Polish the first 25 items')}
          </button>
          {busy === 'polish' && (
            <button type="button" onClick={() => ctl.current?.abort()} className="h-12 rounded-full px-4 text-[14px] text-muted">
              {a('إيقاف', 'Stop')}
            </button>
          )}
        </div>
        <p className="text-[13px] text-muted">{a('لتحسين صنف واحد: افتحه من «الأصناف» واضغط «حسّن بالذكاء الاصطناعي».', 'To polish one item: open it under Dishes and tap “Improve with AI”.')}</p>
      </Card>

      <Card title={a('المساعد الذكي للزبائن', 'AI barista for guests')}>
        <p className="text-[15px] leading-relaxed text-muted">
          {a(
            'زر «اسأل المساعد» يظهر للزبائن في أعلى المنيو. يقترح أصنافاً من منيوك فقط، ويضيفها للطلب بلمسة. يعمل على الأجهزة المسجّلة الدخول في Claude (مثل آيباد المطعم)، ويستخدم رصيد حسابك. أول مرة يطلب Claude موافقتك.',
            'An “Ask AI” button shows at the top of the menu. It suggests items from your menu only and adds them to the order in one tap. It works on devices signed in to Claude (like the café iPad) and uses your account’s allowance. The first time, Claude asks for your permission.',
          )}
        </p>
      </Card>
    </div>
  );
}
