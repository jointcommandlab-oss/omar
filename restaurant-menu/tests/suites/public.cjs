// The self-hosted build as guests reach it on a public address: no Claude anywhere,
// the assistant for everyone, the staff entrance out of sight.
// usage: node t-public.js <outDir>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const APP = path.resolve(__dirname, '..', '..');
const [out] = process.argv.slice(2);
const DIST = path.join(APP, 'dist');
const HOST = 'http://menu.offcafe.example';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const errors = [];
const outside = [];
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== HOST) {
      // Fonts are the only thing the page may fetch from elsewhere.
      if (!/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) outside.push(u.href);
      return route.continue();
    }
    const file = path.join(DIST, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
    if (!file.startsWith(DIST) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
    return route.fulfill({ path: file, contentType: TYPES[path.extname(file)] || 'application/octet-stream' });
  });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/menu\.json|404/.test(m.text())) errors.push('console: ' + m.text()); });

  await p.goto(HOST + '/#table-4', { waitUntil: 'networkidle' });
  await p.waitForTimeout(3800);
  ok((await p.getByTestId('greeting').getAttribute('aria-label')) === 'مرحبا، نوّرت أوف كافيه', 'public site: the welcome line is written');
  ok(await p.getByText('طاولة 4').count() > 0, 'public site: table number from the code');
  ok(await p.locator('a[href="#admin"]').count() === 0, 'public site: no staff entrance on the welcome screen');
  ok(await p.getByText(/مساعد ذكي/).count() > 0, 'public site: welcome mentions the assistant');
  ok(!(await p.evaluate(() => 'claude' in window)), 'public site: nothing of Claude in the page');
  await p.screenshot({ path: path.join(out, 'p01-welcome.png') });
  await p.getByRole('button', { name: 'عرض المنيو' }).click();
  await p.waitForTimeout(500);
  ok(await p.locator('a[href="#admin"]').count() === 0, 'public site: no staff link in the footer');
  await p.getByRole('button', { name: 'اسأل المساعد' }).first().click();
  const bot = p.getByRole('dialog');
  await bot.getByRole('textbox', { name: 'سؤالك' }).fill('شي حلو مع القهوة');
  await bot.getByRole('button', { name: 'إرسال' }).click();
  await p.waitForTimeout(2500);
  ok(await bot.getByRole('button', { name: /^أضف إلى الطلب: / }).count() >= 3, 'public site: the assistant answers every guest');
  ok(await bot.locator('img').first().evaluate((i) => i.complete && i.naturalWidth > 0), 'public site: photos load from the site itself');
  await p.screenshot({ path: path.join(out, 'p02-assistant.png') });
  await p.keyboard.press('Escape');

  ok((await p.locator('meta[name="color-scheme"]').getAttribute('content')) === 'only light', 'public site: the page keeps its own colours when a browser forces dark mode');
  // The owner's way in on a device that has no lock yet: five quick taps on the © line.
  const line = p.getByText(/^© \d{4} أوف كافيه$/);
  await line.scrollIntoViewIfNeeded();
  for (let i = 0; i < 4; i++) await line.click();
  ok(!(await p.evaluate(() => location.hash)).includes('admin'), 'public site: four taps on the © line do nothing');
  await line.click();
  await p.waitForTimeout(500);
  ok(await p.getByText('أدخل رمز القفل').count() > 0, 'public site: five taps on the © line open the lock');
  await p.goto(HOST + '/#menu', { waitUntil: 'networkidle' });

  // Or the owner adds #admin to the address.
  await p.goto(HOST + '/#admin', { waitUntil: 'networkidle' });
  await p.waitForTimeout(400);
  ok(await p.getByText('أدخل رمز القفل').count() > 0, 'public site: #admin asks for the PIN');
  ok(await p.getByText(/الرمز الافتراضي/).count() === 0, 'public site: the default PIN is not printed on the lock');
  for (const d of '1234') await p.getByRole('button', { name: d, exact: true }).click();
  await p.waitForTimeout(500);
  await p.getByRole('button', { name: 'رموز QR' }).click();
  ok((await p.locator('input[dir=ltr]').first().inputValue()) === HOST + '/', 'public site: QR codes use the site’s own address');
  ok(await p.locator('.qr-card').count() === 13, 'public site: codes are ready');
  ok(outside.length === 0, 'public site: nothing is fetched from another site besides fonts (' + outside.slice(0, 3).join(', ') + ')');
  // A device that has opened the panel is the owner's: from now on it shows the staff entrance.
  await p.goto(HOST + '/#menu', { waitUntil: 'networkidle' });
  await p.waitForTimeout(400);
  ok(await p.locator('a[href="#admin"]').count() === 1, 'owner’s device: the staff entrance shows in the footer after the first visit to the panel');
  await p.evaluate(() => sessionStorage.clear());
  await p.goto(HOST + '/', { waitUntil: 'networkidle' });
  await p.waitForTimeout(600);
  ok(await p.locator('a[href="#admin"]').count() >= 1, 'owner’s device: the lock shows on the welcome screen too');
  await p.screenshot({ path: path.join(out, 'p03-owner-device.png') });
  // Another visitor's phone still shows none.
  const other = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  await other.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== HOST) return route.continue();
    const file = path.join(DIST, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
    return fs.existsSync(file) ? route.fulfill({ path: file, contentType: TYPES[path.extname(file)] || 'application/octet-stream' }) : route.fulfill({ status: 404, body: 'not found' });
  });
  await other.goto(HOST + '/', { waitUntil: 'networkidle' });
  await other.waitForTimeout(600);
  ok(await other.locator('a[href="#admin"]').count() === 0, 'another visitor’s phone still shows no staff entrance');
  await ctx.close();
  console.log('ERRORS', JSON.stringify(errors, null, 1));
  console.log(fails || errors.length ? `${fails} FAILED` : 'ALL PASSED');
  await b.close();
  process.exit(fails || errors.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
