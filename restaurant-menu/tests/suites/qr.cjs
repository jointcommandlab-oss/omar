// The QR tab: sharing state, default link, codes, and the files it saves (PNG card, PDF sheet).
// usage: node t-qr.js <outDir>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const APP = path.resolve(__dirname, '..', '..');
const [out] = process.argv.slice(2);
const mock = fs.readFileSync(path.join(__dirname, 'mock-claude.js'), 'utf8');
const LINK = 'https://claude.ai/artifact/RrndcSxHeqQDVzqepTfugE';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const errors = [];
(async () => {
  const b = await chromium.launch();
  const cloud = async (cfg, w = 1180, h = 820) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    await ctx.addInitScript(`window.__mockCfg = ${JSON.stringify(cfg)};\n${mock}`);
    await ctx.route('**/_blob/**', (r) => r.fulfill({ path: path.join(APP, 'public/photos/espresso-t.jpg'), contentType: 'image/jpeg' }));
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    p.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    return p;
  };
  const savedFile = (p, i, to) => p.evaluate(async (k) => {
    const s = window.__saved[k];
    const buf = new Uint8Array(await s.data.arrayBuffer());
    let bin = ''; for (let j = 0; j < buf.length; j += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(j, j + 0x8000));
    return { filename: s.filename, b64: btoa(bin) };
  }, i).then((r) => { fs.writeFileSync(path.join(out, to), Buffer.from(r.b64, 'base64')); return r.filename; });

  // ---- owner inside Claude, link still private ----
  let p = await cloud({ owner: true, signedIn: true, ai: true, access: 'owner' });
  await p.goto('http://127.0.0.1:4180/#admin', { waitUntil: 'networkidle' });
  await p.waitForTimeout(400);
  for (const d of '1234') await p.getByRole('button', { name: d, exact: true }).click();
  await p.waitForTimeout(500);
  await p.getByRole('button', { name: 'رموز QR' }).click();
  const st = p.getByTestId('share-state');
  await st.waitFor();
  await p.waitForFunction(() => document.querySelector('[data-testid=share-state]').dataset.access === 'owner');
  ok((await st.innerText()).includes('خاص بك'), 'owner is told the menu is still private');
  ok(await p.locator('[data-testid=share-state] claude-share').count() === 1, 'share button sits beside the notice');
  ok((await p.locator('input[dir=ltr]').first().inputValue()) === LINK, 'menu link is already filled in');
  ok(await p.locator('.qr-card').count() === 13, 'one general code and tables 1-12');
  const labels = await p.locator('.qr-card svg[role=img]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  ok(labels[0] === LINK && labels[7] === LINK + '#table-7' && labels[12] === LINK + '#table-12', 'codes carry the link and the table number');
  ok(await p.getByRole('button', { name: /طباعة الرموز/ }).count() === 0, 'no browser-print button inside Claude');
  await p.screenshot({ path: path.join(out, 'q01-qr-private.png'), fullPage: true });
  await p.getByRole('button', { name: /تنزيل ملف الطباعة/ }).click();
  await p.waitForFunction(() => window.__saved.length === 1, null, { timeout: 60000 });
  ok((await savedFile(p, 0, 'codes.pdf')) === 'off-cafe-qr-codes.pdf', 'PDF saved through Claude as off-cafe-qr-codes.pdf');
  ok((await p.getByRole('status').last().innerText()).includes('off-cafe-qr-codes.pdf'), 'owner sees that the PDF was saved');
  await p.locator('.qr-card').nth(0).getByRole('button').click();
  await p.waitForFunction(() => window.__saved.length === 2, null, { timeout: 30000 });
  ok((await savedFile(p, 1, 'menu.png')) === 'off-cafe-qr-menu.png', 'general code saved as off-cafe-qr-menu.png');
  await p.locator('.qr-card').nth(7).getByRole('button').click();
  await p.waitForFunction(() => window.__saved.length === 3, null, { timeout: 30000 });
  ok((await savedFile(p, 2, 'table-7.png')) === 'off-cafe-qr-table-7.png', 'table 7 code saved as off-cafe-qr-table-7.png');
  // general code only -> one page
  await p.locator('input[type=number]').first().fill('');
  ok(await p.locator('.qr-card').count() === 1, 'empty table range leaves the general code alone');
  await p.context().close();

  // ---- owner, link public ----
  p = await cloud({ owner: true, signedIn: true, ai: true, access: 'public' });
  await p.goto('http://127.0.0.1:4180/#admin', { waitUntil: 'networkidle' });
  await p.waitForTimeout(400);
  for (const d of '1234') await p.getByRole('button', { name: d, exact: true }).click();
  await p.waitForTimeout(500);
  await p.getByRole('button', { name: 'رموز QR' }).click();
  await p.waitForFunction(() => document.querySelector('[data-testid=share-state]')?.dataset.access === 'public');
  ok((await p.getByTestId('share-state').innerText()).includes('مفتوح للجميع'), 'owner is told the menu is open to everyone');
  await p.screenshot({ path: path.join(out, 'q02-qr-public.png') });
  await p.context().close();

  // ---- a guest who scanned the table 7 code, not signed in ----
  p = await cloud({ signedIn: false }, 390, 844);
  await p.goto('http://127.0.0.1:4180/#table-7', { waitUntil: 'networkidle' });
  await p.waitForTimeout(800);
  ok((await p.locator('body').innerText()).includes('طاولة 7'), 'signed-out guest from the table 7 code sees «طاولة 7»');
  await p.getByRole('button', { name: 'عرض المنيو' }).click();
  await p.waitForTimeout(600);
  ok(await p.locator('article').count() > 0, 'signed-out guest sees the dishes');
  ok(await p.locator('article img').first().evaluate((i) => i.complete && i.naturalWidth > 0), 'signed-out guest sees the photos');
  await p.screenshot({ path: path.join(out, 'q03-guest-table7.png') });
  await p.context().close();

  // ---- the self-hosted build ----
  const ctx = await b.newContext({ viewport: { width: 1180, height: 820 }, acceptDownloads: true });
  p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push('local pageerror: ' + e.message));
  await p.goto('http://127.0.0.1:4173/#admin', { waitUntil: 'networkidle' });
  for (const d of '1234') await p.getByRole('button', { name: d, exact: true }).click();
  await p.waitForTimeout(400);
  await p.getByRole('button', { name: 'رموز QR' }).click();
  ok(await p.getByTestId('share-state').count() === 0, 'no Claude sharing notice on a self-hosted site');
  ok(await p.locator('.qr-card').count() === 0, 'no codes until an address is entered (localhost is not a public address)');
  await p.locator('input[dir=ltr]').first().fill('menu.offcafe.example');
  ok(await p.locator('.qr-card').count() === 13, 'codes appear once the address is entered');
  ok(await p.getByRole('button', { name: /طباعة الرموز/ }).count() === 1, 'browser-print button on a self-hosted site');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('.qr-card').nth(3).getByRole('button').click()]);
  ok(dl.suggestedFilename() === 'off-cafe-qr-table-3.png', 'self-hosted: table 3 code downloads as a file');
  await dl.saveAs(path.join(out, 'local-table-3.png'));
  const [dl2] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /تنزيل ملف الطباعة/ }).click()]);
  ok(dl2.suggestedFilename() === 'off-cafe-qr-codes.pdf', 'self-hosted: PDF downloads as a file');
  await dl2.saveAs(path.join(out, 'local-codes.pdf'));
  await ctx.close();

  console.log('ERRORS', JSON.stringify(errors, null, 1));
  console.log(fails || errors.length ? `${fails} FAILED` : 'ALL PASSED');
  await b.close();
  process.exit(fails || errors.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
