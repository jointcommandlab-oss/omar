const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const APP = path.resolve(__dirname, '..', '..');
const [out, img] = process.argv.slice(2);
const URLS = JSON.parse(fs.readFileSync(path.join(APP, 'src/data/photo-urls.json'), 'utf8'));
const BLOB = {};
for (const [name, [full, thumb]] of Object.entries(URLS)) { BLOB[full] = path.join(APP, 'public/photos', `${name}.jpg`); BLOB[thumb] = path.join(APP, 'public/photos', `${name}-t.jpg`); }
const served = new Set();
const BASE = 'http://localhost:4180/';
const mock = fs.readFileSync(path.join(__dirname, 'mock-claude.js'), 'utf8');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const errors = [];
(async () => {
  const b = await chromium.launch();
  const ctxFor = async (cfg, w = 820, h = 1180) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await ctx.addInitScript(`window.__mockCfg = ${JSON.stringify(cfg)};\n${mock}`);
    // The artifact's assets: each /_blob/ url answers with the photo it was uploaded from.
    await ctx.route('**/_blob/**', (route) => {
      const u = new URL(route.request().url()).pathname;
      if (BLOB[u]) { served.add(u); return route.fulfill({ path: BLOB[u], contentType: 'image/jpeg' }); }
      return route.fulfill({ status: 404, body: 'no such asset' });
    });
    return ctx;
  };
  const watch = (p, tag) => {
    p.on('pageerror', (e) => errors.push(`${tag} pageerror: ${e.message}`));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag} console: ${m.text()}`); });
  };
  const shot = (p, n) => p.screenshot({ path: path.join(out, n + '.png') });
  // Enter the PIN when the lock is shown (an unlocked session goes straight in).
  const pin = async (p) => { if (await p.getByText('أدخل رمز القفل').count()) for (const d of '1234') await p.getByRole('button', { name: d, exact: true }).click(); };

  // ---------- Owner, device A ----------
  const owner = await ctxFor({ owner: true });
  const a = await owner.newPage(); watch(a, 'A');
  await a.goto(BASE, { waitUntil: 'networkidle' });
  ok(await a.getByText(/مساعد ذكي/).count() > 0, 'welcome mentions the AI assistant');
  await a.waitForTimeout(400);
  ok(await a.locator('a[href="#admin"]').count() === 1, 'owner sees the staff entrance');
  ok(!(await a.evaluate(() => window.__calls)).some((c) => c[0] === 'sample' || c[0] === 'limits'), 'opening the menu calls Claude for nothing');
  await a.getByRole('button', { name: 'عرض المنيو' }).click();
  await a.waitForTimeout(300);
  ok(await a.getByRole('button', { name: /اسأل المساعد/ }).count() > 0, 'header shows Ask AI');
  await shot(a, 'c01-home');

  // By default the assistant answers from the menu in the page, Claude is not called.
  await a.getByRole('button', { name: /اسأل المساعد/ }).first().click();
  await a.waitForTimeout(300);
  await a.getByRole('button', { name: 'أبغى شي بارد ومنعش' }).click();
  await a.waitForTimeout(2500);
  ok(await a.getByRole('dialog').getByRole('button', { name: /أضف إلى الطلب/ }).count() >= 2, 'built-in assistant answers with dish cards');
  ok(!(await a.evaluate(() => window.__calls)).some((c) => c[0] === 'sample'), 'built-in assistant does not call Claude');
  ok((await a.getByRole('dialog').innerText()).includes('اقتراحات من منيونا'), 'built-in assistant is not labelled as AI');
  await shot(a, 'c02a-guide-reply');
  await a.keyboard.press('Escape');
  // The owner lets Claude answer where it can.
  await a.goto(BASE + '#admin', { waitUntil: 'networkidle' });
  await a.waitForTimeout(400);
  await pin(a);
  await a.waitForTimeout(500);
  await a.getByRole('button', { name: /الذكاء الاصطناعي/ }).click();
  await a.getByText('استخدم ذكاء Claude حيث يتوفر').click();
  await a.waitForTimeout(900);
  await shot(a, 'c02b-claude-switch');
  await a.goto(BASE, { waitUntil: 'networkidle' });
  await a.waitForTimeout(300);
  if (await a.getByRole('button', { name: 'عرض المنيو' }).count()) await a.getByRole('button', { name: 'عرض المنيو' }).click();
  await a.waitForTimeout(300);

  // AI barista
  await a.getByRole('button', { name: /اسأل المساعد/ }).first().click();
  await a.waitForTimeout(300);
  await shot(a, 'c02-barista-empty');
  await a.getByRole('textbox', { name: 'سؤالك' }).fill('وش تنصحني مع الريوق؟');
  await a.getByRole('button', { name: 'إرسال' }).click();
  await a.waitForTimeout(1500);
  await shot(a, 'c03-barista-reply');
  const cards = a.getByRole('dialog').getByRole('button', { name: /أضف إلى الطلب: آيس سبانش لاتيه/ });
  ok(await cards.count() === 1, 'reply shows the suggested Spanish latte as a card');
  ok(await a.getByRole('dialog').getByText('تشيز كيك الفستق').count() > 0, 'second suggestion card shown');
  ok(!(await a.getByRole('dialog').innerText()).includes('[['), 'no raw markers in the reply');
  await cards.click();
  await a.waitForTimeout(400);
  await shot(a, 'c04-barista-add');
  if (await a.getByRole('dialog').getByRole('button', { name: /أضف إلى الطلب/ }).last().isVisible()) {
    // Spanish latte has optional add-ons: the dish sheet may open; add from there.
    const add = a.getByRole('dialog').getByRole('button', { name: /^أضف إلى الطلب/ }).last();
    await add.click().catch(() => {});
  }
  await a.keyboard.press('Escape'); await a.keyboard.press('Escape');
  await a.waitForTimeout(300);
  const calls = await a.evaluate(() => window.__calls);
  ok(calls.some((c) => c[0] === 'sample' && c[2] === 'quick'), 'barista uses the quick model tier');

  // Admin as owner
  await a.goto(BASE + '#admin', { waitUntil: 'networkidle' });
  await a.waitForTimeout(400);
  await shot(a, 'c05-pin');
  await pin(a);
  await a.waitForTimeout(500);
  ok(await a.getByText('مالك الحساب').count() > 0, 'owner badge shown in admin');
  ok(await a.getByRole('button', { name: /نشر للزبائن/ }).count() === 1, 'publish button shown');
  await a.getByRole('button', { name: /الأصناف/ }).first().click(); // the panel reopens on the tab used last
  await a.waitForTimeout(300);
  await shot(a, 'c06-admin');

  // Change a price
  const row = a.locator('li', { hasText: 'آيس سبانش لاتيه' }).first();
  await row.getByRole('button', { name: 'تعديل' }).click();
  await a.waitForTimeout(300);
  const price = a.getByRole('dialog').getByText('السعر', { exact: true }).locator('..').locator('input');
  await price.fill('21');
  await a.getByRole('dialog').getByRole('button', { name: 'حفظ' }).first().click();
  await a.waitForTimeout(1600);
  const items = await a.evaluate(() => JSON.parse(localStorage.getItem('mockdb:menu/items')));
  ok(items && items.items.find((i) => i.name.ar === 'آيس سبانش لاتيه').price === 21, 'price change saved to the database');
  const core = await a.evaluate(() => localStorage.getItem('mockdb:menu/core'));
  ok(core && !core.includes('adminPin'), 'core document saved without any PIN');
  ok(await a.getByText('تعديلاتك محفوظة').count() > 0, 'unpublished-changes banner shown');
  await shot(a, 'c07-saved');

  // Device B (same account) sees it live
  const b2 = await owner.newPage(); watch(b2, 'B');
  await b2.goto(BASE + '#menu', { waitUntil: 'networkidle' });
  await b2.waitForTimeout(500);
  await b2.getByRole('button', { name: 'المشروبات', exact: true }).click();
  await b2.waitForTimeout(400);
  const latteCard = b2.locator('article', { hasText: 'آيس سبانش لاتيه' }).first();
  ok(/(^|\D)21(\D|$)/.test(await latteCard.innerText()), 'second device shows the new price');
  // live update while B is open
  await row.getByRole('button', { name: 'تعديل' }).click();
  await a.waitForTimeout(300);
  await a.getByRole('dialog').getByText('السعر', { exact: true }).locator('..').locator('input').fill('22');
  await a.getByRole('dialog').getByRole('button', { name: 'حفظ' }).first().click();
  await a.waitForTimeout(1800);
  ok(/(^|\D)22(\D|$)/.test(await latteCard.innerText()), 'second device updates live without reload');

  // Photo upload goes to assets
  await row.getByRole('button', { name: 'تعديل' }).click();
  await a.waitForTimeout(300);
  await a.getByRole('dialog').locator('input[type=file]').first().setInputFiles(img);
  await a.waitForTimeout(1200);
  await a.getByRole('dialog').getByRole('button', { name: 'حفظ' }).first().click();
  await a.waitForTimeout(1600);
  const c2 = await a.evaluate(() => window.__calls);
  ok(c2.some((c) => c[0] === 'upload'), 'dish photo uploaded to assets');
  const items2 = await a.evaluate(() => localStorage.getItem('mockdb:menu/items'));
  ok(!items2.includes('data:image'), 'no embedded photos in the database');

  // Improve one item with AI
  const brow = a.locator('li', { hasText: 'برجر لحم كلاسيك' }).first();
  await brow.getByRole('button', { name: 'تعديل' }).click();
  await a.waitForTimeout(300);
  await a.getByRole('button', { name: 'حسّن بالذكاء الاصطناعي' }).click();
  await a.waitForTimeout(600);
  await shot(a, 'c08-improve');
  await a.getByRole('button', { name: 'اعتمد' }).click();
  await a.waitForTimeout(200);
  await a.getByRole('dialog').getByRole('button', { name: 'حفظ' }).first().click();
  await a.waitForTimeout(1500);
  ok(await a.getByText('برجر لحم بالجبن').count() > 0, 'AI wording applied to the dish');

  // AI tab: import from photos
  await a.getByRole('button', { name: /الذكاء الاصطناعي/ }).first().click();
  await a.waitForTimeout(400);
  await shot(a, 'c09-ai-tab');
  await a.locator('input[type=file]').first().setInputFiles([img, img]);
  await a.waitForTimeout(800);
  await a.getByRole('button', { name: 'اقرأ الصور ووزّع الأصناف' }).click();
  await a.waitForTimeout(1200);
  await shot(a, 'c10-review');
  ok(await a.getByText('موجود — سيتحدّث').count() === 1, 'existing dish recognised in the photos');
  ok(await a.getByText(/البيتزا/).count() > 0, 'new pizza section proposed');
  await a.getByRole('button', { name: /أضف 2 صنف/ }).click();
  await a.waitForTimeout(1600);
  const items3 = await a.evaluate(() => JSON.parse(localStorage.getItem('mockdb:menu/items')).items);
  ok(items3.some((i) => i.name.en === 'Margherita pizza'), 'imported dish saved');
  ok(items3.find((i) => i.name.ar === 'آيس سبانش لاتيه').price === 19, 'imported price updated the existing dish');
  const core3 = await a.evaluate(() => JSON.parse(localStorage.getItem('mockdb:menu/core')));
  ok(core3.categories.some((c) => c.name.en === 'Pizza') && core3.menus.find((m) => m.id === 'm-food').categoryIds.length > 0, 'new section added to the food menu');

  // Publish
  await a.getByRole('button', { name: /نشر للزبائن/ }).click();
  await a.waitForTimeout(300);
  await shot(a, 'c11-publish-confirm');
  await a.getByRole('button', { name: 'نشر', exact: true }).click();
  await a.waitForTimeout(1200);
  const html = await a.evaluate(() => window.__publishedHtml);
  ok(html && html.startsWith('<!DOCTYPE html>'), 'published a full page');
  ok(html && html.includes('Margherita pizza') && !html.includes('"adminPin"') && !html.includes('data:image/jpeg'), 'published page holds the new menu, no PIN, no inline photos');
  fs.writeFileSync(path.join(out, 'published.html'), html || '');
  fs.copyFileSync(path.join(out, 'published.html'), path.join(APP, 'dist-artifact/published.html'));

  // Backup download goes through the downloads capability
  await a.getByRole('button', { name: 'الحفظ والنسخ' }).click();
  await a.waitForTimeout(300);
  await a.getByRole('button', { name: /تنزيل menu.json/ }).click();
  await a.waitForTimeout(300);
  const dl = (await a.evaluate(() => window.__calls)).find((c) => c[0] === 'download');
  ok(dl && dl[1] === 'menu.json' && dl[2] > 1000, 'backup saved through the downloads capability');
  await shot(a, 'c11b-backup');

  // ---------- Guest, signed out, on the published page ----------
  const guest = await ctxFor({ signedIn: false }, 390, 844);
  const g = await guest.newPage(); watch(g, 'G');
  await g.goto(BASE + 'published.html#table-7', { waitUntil: 'networkidle' });
  await g.waitForTimeout(600);
  await shot(g, 'c12-guest-table7');
  ok(await g.getByText('طاولة 7').count() > 0, 'table number shown on the welcome screen');
  ok(await g.locator('a[href="#admin"]').count() === 0, 'signed-out guest sees no staff entrance');
  await g.goto(BASE + 'published.html#menu', { waitUntil: 'networkidle' });
  await g.waitForTimeout(400);
  await g.getByRole('button', { name: 'الأكل', exact: true }).click();
  await g.waitForTimeout(400);
  ok(await g.getByText('بيتزا مارغريتا').count() > 0, 'signed-out guest sees the published new dish');
  ok(await g.getByRole('button', { name: /اسأل المساعد/ }).count() > 0, 'signed-out guest has the assistant button');
  await g.getByRole('button', { name: /اسأل المساعد/ }).first().click();
  await g.waitForTimeout(300);
  await g.getByRole('textbox', { name: 'سؤالك' }).fill('ابي برجر دجاج');
  await g.getByRole('button', { name: 'إرسال' }).click();
  await g.waitForTimeout(2500);
  ok(await g.getByRole('dialog').getByText('برجر دجاج كلاسيك').count() > 0, 'signed-out guest is answered by the built-in assistant');
  await shot(g, 'c12b-guest-assistant');
  await g.keyboard.press('Escape');
  await g.goto(BASE + 'published.html#admin', { waitUntil: 'networkidle' });
  await g.waitForTimeout(500);
  ok(await g.getByText('الإدارة لمالك الحساب فقط').count() > 0, 'signed-out guest cannot open admin');
  await shot(g, 'c13-guest-admin');

  // ---------- Signed-in viewer who is not the owner ----------
  const viewer = await ctxFor({ owner: false, ai: false });
  const v = await viewer.newPage(); watch(v, 'V');
  await v.goto(BASE + '#admin', { waitUntil: 'networkidle' });
  await v.waitForTimeout(500);
  ok(await v.getByText('الإدارة لمالك الحساب فقط').count() > 0, 'non-owner cannot open admin');

  console.log('ERRORS', JSON.stringify(errors, null, 1));
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
