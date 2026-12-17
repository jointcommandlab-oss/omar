// The whole evening in browsers: the owner prints table codes, the cashier's iPad waits, a guest
// at a table orders from a phone, the cashier accepts and serves, the guest scans again and pays
// (card page of a stand-in payment company), another table pays cash, a third is declined.
// Needs Playwright with Chromium, and a built site:
//   npm run build && node tests/e2e/table-ordering.cjs <outDir for screenshots> [siteDir] [serverDir]
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const APP = path.resolve(__dirname, '..', '..');
const [out = path.join(APP, 'test-results', 'table-ordering'), SITE = path.join(APP, 'dist'), SERVER_DIR = path.join(APP, 'server')] = process.argv.slice(2);
const NODE = process.env.MENU_NODE || process.execPath;
const DATA = path.join(out, 'data');
const PORT = 4351;
const FAKE = 4352;
// MENU_E2E_FRONT=https plays the same evening as a tunnel would serve it: browsers come in over
// HTTPS through a front on this machine (Caddy with its own local certificate), the server
// listens to that front only and takes the visitor's address from the header the front sets.
const HTTPS = process.env.MENU_E2E_FRONT === 'https';
const FRONT = 4353;
/** Where this script itself talks to the server. */
const API = `http://127.0.0.1:${PORT}/`;
/** Where the browsers open the menu. */
const BASE = HTTPS ? `https://localhost:${FRONT}/` : API;
const HOOK = `${API}api/pay/webhook`;
// Made up, and put together here so that no scanner takes them for real keys.
const SK = ['sk', 'test', '51TestKeyForTheMenu0000000000'].join('_');
const WH = ['whsec', 'TestSigningSecret0000000000'].join('_');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
const shot = (p, name) => p.screenshot({ path: path.join(out, name) });
/** Open a page and let it settle. A font from outside that is slow to come must not hold the test up. */
const go = async (p, url) => {
  await p.goto(url, { waitUntil: 'load' });
  await p.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => undefined);
};
/** The number in a price, whatever currency is written beside it. */
const num = (text) => Number((/\d[\d,]*(?:\.\d+)?/.exec(String(text)) || ['NaN'])[0].replace(/,/g, ''));
const MENU = JSON.parse(fs.readFileSync(path.join(APP, 'server', 'testing', 'menu.json'), 'utf8'));

(async () => {
  fs.rmSync(DATA, { recursive: true, force: true });
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(path.join(DATA, 'pay.json'), JSON.stringify({ provider: 'stripe', secretKey: SK, webhookSecret: WH }), { mode: 0o600 });
  const { startFake } = await import(pathToFileURL(path.join(APP, 'server', 'testing', 'fake-gateway.mjs')).href);
  const fake = startFake({ port: FAKE, key: SK, whsec: WH });
  await fake.listen();
  const srv = spawn(NODE, [path.join(SERVER_DIR, 'server.mjs')], { env: { PATH: process.env.PATH, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: DATA, SITE_DIR: SITE, TRUST_PROXY: HTTPS ? 'cf' : '0', QUIET: '1', PAY_API_BASE: `http://127.0.0.1:${FAKE}`, PAY_ASK_EVERY_MS: '1500' } });
  let log = '';
  srv.stdout.on('data', (d) => (log += d));
  srv.stderr.on('data', (d) => (log += d));
  for (let i = 0; i < 80; i++) { try { if ((await fetch(API + 'api/info')).ok) break; } catch { /* not up yet */ } await wait(100); }
  let front = null;
  let startFront = () => undefined;
  if (HTTPS) {
    const cf = path.join(out, 'Caddyfile');
    fs.writeFileSync(cf, `{\n\tadmin off\n\tlocal_certs\n\tskip_install_trust\n\tauto_https disable_redirects\n}\nhttps://localhost:${FRONT} {\n\tencode zstd gzip\n\treverse_proxy 127.0.0.1:${PORT} {\n\t\theader_up CF-Connecting-IP {remote_host}\n\t}\n}\n`);
    startFront = () => {
      front = spawn('caddy', ['run', '--config', cf, '--adapter', 'caddyfile'], { stdio: 'ignore', env: { ...process.env, XDG_DATA_HOME: path.join(out, 'caddy-data'), XDG_CONFIG_HOME: path.join(out, 'caddy-config') } });
    };
    startFront();
    await wait(2500);
  }
  const owner = /Owner key[^:]*: ([0-9-]+)/.exec(log)?.[1];
  const code = /Cashier code[^:]*: ([0-9-]+)/.exec(log)?.[1];
  let b;
  try {
    // The front's certificate is its own: the browser is told to take it, so that the page's offline
    // worker (which only runs over HTTPS) starts as it does on the real address.
    b = await chromium.launch({ args: HTTPS ? ['--ignore-certificate-errors'] : [] });
    const newCtx = (opts = {}) => b.newContext({ ...opts, ignoreHTTPSErrors: HTTPS });
    const watch = (p, tag) => {
      p.on('pageerror', (e) => errors.push(`${tag} pageerror: ${e.message}`));
      p.on('console', (m) => { if (m.type() === 'error' && !/menu\.json|api\/(login|table|staff|draft)/.test(m.text() + (m.location().url || ''))) errors.push(`${tag} console: ${m.text()} ${m.location().url || ''}`); });
    };
    // The payment company's page, as far as a test needs it: the amount, a button that pays, one that goes back.
    const checkout = async (ctx, { hook = true } = {}) => {
      await ctx.route('https://checkout.stripe.test/**', async (route) => {
        const url = new URL(route.request().url());
        const id = url.pathname.split('/').pop();
        const s = fake.sessions.get(id);
        if (!s) return route.fulfill({ status: 404, body: 'no such page' });
        if (url.searchParams.get('do') === 'pay') {
          await fake.pay(id, hook ? { hookUrl: HOOK } : {});
          return route.fulfill({ status: 200, contentType: 'text/html', body: `<script>location.replace(${JSON.stringify(s.success_url)})</script>` });
        }
        return route.fulfill({
          status: 200,
          contentType: 'text/html',
          body: `<!doctype html><meta charset="utf-8"><title>Pay</title><body style="font:20px system-ui;padding:40px"><h1 id="title">${s.title}</h1><p id="amount">${(s.amount_total / 100).toFixed(2)} ${s.currency.toUpperCase()}</p><p><a id="pay" href="${url.pathname}?do=pay">Pay</a></p><p><a id="back" href="${s.cancel_url}">Back</a></p></body>`,
        });
      });
    };

    // ============================================================ the owner
    const octx = await newCtx({ viewport: { width: 1180, height: 820 } });
    const o = await octx.newPage(); watch(o, 'owner');
    ok((await fetch(API + 'menu.json')).status === 404, 'a fresh server has no published menu');
    await go(o, BASE + '#admin');
    await o.waitForTimeout(400);
    for (const d of '1234') await o.getByRole('button', { name: d, exact: true }).click();
    const keyBox = o.getByRole('dialog', { name: 'مفتاح المالك' });
    await keyBox.waitFor({ timeout: 8000 });
    await keyBox.getByRole('textbox').fill(code);
    await keyBox.getByRole('button', { name: 'تأكيد' }).click();
    await o.waitForTimeout(900);
    ok((await keyBox.innerText()).includes('المفتاح غير صحيح'), 'owner: the cashier code does not open the admin panel');
    await keyBox.getByRole('textbox').fill(owner);
    await keyBox.getByRole('button', { name: 'تأكيد' }).click();
    await keyBox.waitFor({ state: 'detached', timeout: 8000 });
    let pub = 0;
    for (let i = 0; i < 40 && pub !== 200; i++) { pub = (await fetch(API + 'menu.json')).status; await wait(200); }
    ok(pub === 200, 'owner: entering the key on a fresh server publishes the menu as it stands, so tables can order');
    await o.getByRole('button', { name: 'رموز QR', exact: true }).click();
    const cards = o.getByTestId('qr-card');
    await o.waitForFunction(() => [...document.querySelectorAll('[data-testid="qr-card"]')].some((c) => /\/table\/1\/[a-z0-9]{10}$/.test(c.dataset.url || '')), null, { timeout: 8000 });
    const urls = await cards.evaluateAll((els) => els.map((e) => e.dataset.url));
    const linkOf = (n) => urls.find((u) => new RegExp(`/table/${n}/[a-z0-9]{10}$`).test(u));
    /** The whole menu, on the page a table's link led to. */
    const MENU_PAGE = `${BASE}#menu`;
    ok(urls.length === 13 && urls[0] === BASE.replace(/\/$/, '/') && [1, 2, 3, 12].every(linkOf), `owner: QR tab shows a general code and 12 table codes, each table's link carrying its own code (${linkOf(1)})`);
    ok(new Set(urls).size === 13, 'owner: every code is different');
    ok((await o.getByTestId('table-ordering').innerText()).includes('يرسل طلبها إلى شاشة الكاشير'), 'owner: the tab says these codes send orders to the cashier screen');
    ok((await o.getByTestId('cashier-link').innerText()).trim() === `${BASE}cashier` && (await o.getByTestId('admin-link').innerText()).trim() === `${BASE}admin`, 'owner: the tab gives a link of its own for the cashier screen and for the admin panel');
    ok(urls.slice(1).every((u, i) => u.startsWith(`${BASE}table/${i + 1}/`)), `owner: each table’s link names the table, so they are told apart at a glance (${linkOf(7)})`);
    await o.getByTestId('cashier-link').scrollIntoViewIfNeeded();
    await shot(o, 't01-owner-qr.png');
    // A new code for one table: its old link stops ordering.
    const old12 = linkOf(12);
    await cards.nth(12).getByRole('button', { name: 'رمز جديد لهذه الطاولة' }).click();
    await o.getByRole('alertdialog').getByRole('button', { name: 'رمز جديد' }).click();
    await o.waitForFunction((was) => document.querySelectorAll('[data-testid="qr-card"]')[12].dataset.url !== was, old12, { timeout: 8000 });
    const new12 = await cards.nth(12).getAttribute('data-url');
    ok(/\/table\/12\/[a-z0-9]{10}$/.test(new12) && new12 !== old12, 'owner: a table can be given a new code');
    ok((await fetch(`${API}api/table?code=${old12.split('/').pop()}`)).status === 404 && (await fetch(`${API}api/table?code=${new12.split('/').pop()}`)).status === 200, 'owner: the old code of that table no longer works, the new one does');

    // ============================================================ the cashier's iPad
    const cctx = await newCtx({ viewport: { width: 1180, height: 820 }, hasTouch: true });
    const c = await cctx.newPage(); watch(c, 'cashier');
    await go(c, BASE + 'cashier');
    ok(c.url() === BASE + '#cashier', 'cashier: the cashier link (…/cashier) leads to the cashier screen');
    const gate = c.getByTestId('cashier-gate');
    await gate.waitFor({ timeout: 8000 });
    ok(true, 'cashier: the screen asks for the cashier code');
    await shot(c, 't02-cashier-gate.png');
    await gate.getByRole('textbox').fill('1234-5678');
    await gate.getByRole('button', { name: 'دخول' }).click();
    await c.getByText('الرمز غير صحيح').waitFor({ timeout: 5000 });
    ok(true, 'cashier: a wrong code is refused');
    await gate.getByRole('textbox').fill(code.replace('-', '').replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]));
    ok((await gate.getByRole('textbox').inputValue()) === code, 'cashier: Arabic digits are read as digits, set in fours');
    await gate.getByRole('button', { name: 'دخول' }).click();
    const board = c.getByTestId('cashier');
    await board.waitFor({ timeout: 8000 });
    await c.getByText('لا توجد طلبات الآن').waitFor({ timeout: 8000 });
    ok(true, 'cashier: the board opens, empty');
    const kept = await c.evaluate(() => localStorage.getItem('offcafe.cashierCode'));
    ok(/^TK[0-9A-F]{40}$/.test(kept || '') && !kept.includes(code.replace('-', '')), 'cashier: the iPad keeps a token, not the code that was typed');
    ok((await c.getByText('وضع تجريبي').count()) > 0, 'cashier: the footer says online payment is in test mode');
    ok((await c.getByText('اضغط هنا مرة واحدة لتفعيل صوت التنبيه').count()) === 0, 'cashier: the bell is ready (the tap on "Open" allowed sound)');
    await shot(c, 't03-cashier-empty.png');

    // ============================================================ a guest at table 1
    const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
    const gctx = await newCtx(phone);
    await checkout(gctx);
    const g = await gctx.newPage(); watch(g, 'guest1');
    await go(g, linkOf(1));
    await g.waitForTimeout(500);
    ok((await g.getByText('طاولة 1').count()) > 0, 'guest: the table’s QR opens the menu with "Table 1"');
    ok((await g.getByTestId('welcome-pay').count()) === 0, 'guest: no bill to pay before ordering');
    await g.getByRole('button', { name: 'عرض المنيو' }).click();
    await go(g, MENU_PAGE);
    await g.waitForTimeout(500);
    const add = async (page, name) => {
      const btn = page.getByRole('button', { name: `أضف إلى الطلب: ${name}`, exact: true }).first();
      await btn.scrollIntoViewIfNeeded();
      await btn.click();
      await page.waitForTimeout(350);
    };
    const first = await g.locator('button[aria-label^="أضف إلى الطلب: "]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label').replace('أضف إلى الطلب: ', '')));
    const plain = [];
    for (const name of first) {
      if (plain.length === 2) break;
      await add(g, name);
      // A dish with choices opens its page instead: close it and take another.
      if (await g.getByRole('dialog').count()) { await g.keyboard.press('Escape'); await g.waitForTimeout(300); continue; }
      plain.push(name);
    }
    ok(plain.length === 2, `guest: adds two dishes with one tap each (${plain.join(' + ')})`);
    await g.getByRole('button', { name: /عرض الطلب/ }).first().click();
    const drawer = g.getByRole('dialog', { name: 'طلبك' });
    await drawer.waitFor();
    const send = g.getByTestId('send-order');
    ok((await send.innerText()).includes('تأكيد الطلب وإرساله'), 'guest: the order sheet offers "Confirm and send the order"');
    ok((await drawer.getByText('اعرض الطلب على النادل').count()) === 0, 'guest: "show to the waiter" is replaced by sending');
    await drawer.locator('textarea').fill('بدون بصل لو سمحت');
    const totalText = (await drawer.locator('dl').innerText()).split('\n').filter(Boolean).pop();
    await g.waitForTimeout(1500);
    await shot(g, 't04-guest-order.png');
    const ringsBefore = Number(await board.getAttribute('data-rings'));
    await send.click();
    await g.getByText('وصل طلبك للكاشير').waitFor({ timeout: 8000 });
    ok(true, 'guest: after sending, "your order reached the cashier"');
    const sheet = g.getByRole('dialog', { name: 'طلبات الطاولة' });
    ok((await sheet.innerText()).includes('وصل للكاشير') && (await sheet.innerText()).includes(plain[0]), 'guest: the sheet lists the order as received, with its dishes');
    const dueText = (await g.getByTestId('due').innerText()).trim();
    ok(num(dueText) > 0 && num(dueText) === num(totalText), `guest: the amount to pay (${dueText}) is the order’s total (${totalText})`);
    ok((await g.getByRole('button', { name: 'ادفع الآن' }).count()) === 1 && (await sheet.innerText()).includes('Apple Pay'), 'guest: "Pay now" is offered (Apple Pay or card)');
    await g.waitForTimeout(1900);
    await shot(g, 't05-guest-sent.png');

    // ============================================================ the cashier hears it
    const newCol = c.getByTestId('col-new');
    await newCol.getByTestId('order').first().waitFor({ timeout: 6000 });
    ok(true, 'cashier: the order appears within seconds, without touching the iPad');
    const card1 = newCol.getByTestId('order').first();
    const cardText = await card1.innerText();
    ok((await card1.getAttribute('data-table')) === '1' && cardText.includes('طاولة 1') && plain.every((n) => cardText.includes(n)), 'cashier: it says Table 1 and lists the dishes');
    ok(cardText.includes('بدون بصل لو سمحت'), 'cashier: the guest’s note is on the order');
    await c.getByTestId('note-order').waitFor({ timeout: 4000 });
    ok((await c.getByTestId('note-order').innerText()).includes('طلب جديد · طاولة 1'), 'cashier: a notice pops up: "New order · Table 1"');
    ok(Number(await board.getAttribute('data-rings')) > ringsBefore, 'cashier: the bell rings');
    ok(/^\(1\)/.test(await c.title()), `cashier: the tab’s title counts waiting orders ("${await c.title()}")`);
    const audible = await c.evaluate(() => new Promise((res) => { const AC = window.AudioContext || window.webkitAudioContext; const x = new AC(); res(x.state); x.close(); }));
    ok(audible === 'running', 'cashier: the browser allows the page to make sound');
    await shot(c, 't06-cashier-new.png');
    const r1 = Number(await board.getAttribute('data-rings'));
    await c.waitForTimeout(8600);
    ok(Number(await board.getAttribute('data-rings')) > r1, 'cashier: an order nobody accepted keeps ringing');
    await card1.getByRole('button', { name: 'قبول وبدء التحضير' }).click();
    await c.getByTestId('col-preparing').getByTestId('order').first().waitFor({ timeout: 5000 });
    ok((await newCol.getByTestId('order').count()) === 0, 'cashier: accepted: the order moves to "being prepared"');
    const r2 = Number(await board.getAttribute('data-rings'));
    await c.waitForTimeout(8600);
    ok(Number(await board.getAttribute('data-rings')) === r2 && !/^\(/.test(await c.title()), 'cashier: and the bell stops');
    await g.getByText('قيد التحضير').waitFor({ timeout: 12000 });
    ok(true, 'guest: the sheet now says "being prepared", by itself');
    await c.getByTestId('col-preparing').getByRole('button', { name: 'قُدّم على الطاولة' }).click();
    const bill1 = c.getByTestId('col-bills').locator('[data-testid="bill"][data-table="1"]');
    await bill1.waitFor({ timeout: 5000 });
    await c.waitForFunction(() => !document.querySelector('[data-testid="col-preparing"] [data-testid="order"]'), null, { timeout: 5000 });
    ok(num(await bill1.getByTestId('bill-due').innerText()) === num(dueText), 'cashier: served: table 1’s bill is open, with the same amount the guest sees');
    ok((await c.getByText('قُدّم طلب طاولة 1').count()) > 0 && (await c.getByRole('button', { name: 'تراجع' }).count()) === 1, 'cashier: "served" can be undone for a few seconds');
    ok((await board.getAttribute('data-role')) === 'staff' && (await bill1.getByRole('button', { name: 'إلغاء الفاتورة' }).count()) === 0 && (await bill1.getByRole('button', { name: 'دُفع نقداً' }).count()) === 1, 'cashier: can close table 1’s bill as paid, but has no way to strike it off');
    await bill1.getByRole('button', { name: 'تفاصيل الفاتورة' }).click();
    const billText = await bill1.innerText();
    ok(plain.every((n) => billText.includes(n)), 'cashier: the bill opens to show its dishes');
    await shot(c, 't07-cashier-bill.png');
    await g.getByText('تم التقديم').waitFor({ timeout: 12000 });
    ok(true, 'guest: the sheet says "served"');

    // ============================================================ the guest scans again, and pays
    const g2 = await gctx.newPage(); watch(g2, 'guest1-again');
    await go(g2, linkOf(1));
    const wp = g2.getByTestId('welcome-pay');
    await wp.waitFor({ timeout: 6000 });
    ok((await wp.innerText()).includes('ادفع الفاتورة') && num(await wp.innerText()) === num(dueText), `guest: scanning the table’s code again shows "Pay the bill" with the amount (${(await wp.innerText()).replace(/\s+/g, ' ')})`);
    await g2.waitForTimeout(1200);
    await shot(g2, 't08-guest-welcome-pay.png');
    await wp.click();
    await g2.getByRole('button', { name: 'ادفع الآن' }).click();
    await g2.waitForURL('https://checkout.stripe.test/**', { timeout: 8000 });
    const s1 = fake.last();
    ok((await g2.locator('#amount').innerText()) === `${(s1.amount_total / 100).toFixed(2)} AED` && s1.amount_total === Math.round(num(dueText) * 100), `guest: "Pay now" opens the payment company’s page for exactly the bill (${await g2.locator('#amount').innerText()})`);
    ok((await g2.locator('#title').innerText()).includes('Table 1'), 'guest: the payment page names the café and the table');
    // Changed their mind: back to the bill, nothing paid.
    await g2.locator('#back').click();
    await g2.getByRole('dialog', { name: 'طلبات الطاولة' }).waitFor({ timeout: 8000 });
    ok(!g2.url().includes('#bill') && (await g2.getByTestId('due').count()) === 1 && (await g2.getByTestId('paid').count()) === 0, 'guest: going back from the payment page returns to the bill, still to pay');
    await g2.getByRole('button', { name: 'ادفع الآن' }).click();
    await g2.waitForURL('https://checkout.stripe.test/**', { timeout: 8000 });
    ok(fake.sessions.size === 1, 'guest: the same payment page is used again');
    await g2.locator('#pay').click();
    await g2.getByTestId('paid').waitFor({ timeout: 15000 });
    ok((await g2.getByTestId('paid').innerText()).includes('تم الدفع'), 'guest: after paying, back on the menu: "Paid. Thank you"');
    ok(!g2.url().includes('#paid') && (await g2.getByTestId('due').count()) === 0, 'guest: nothing is left to pay, and the address is the menu’s own again');
    await g2.waitForTimeout(400);
    await shot(g2, 't09-guest-paid.png');

    // The payment page comes back in another browser than the one that scanned the code: the bill still opens.
    const other = await (await newCtx(phone)).newPage(); watch(other, 'guest1-other-browser');
    await go(other, s1.success_url);
    await other.getByTestId('paid').waitFor({ timeout: 15000 });
    ok((await other.getByRole('dialog', { name: 'طلبات الطاولة' }).innerText()).includes('طاولة 1') && !other.url().includes('paid'), 'guest: even in a browser that never scanned the code, the way back from paying opens table 1’s paid bill');

    // ============================================================ the cashier sees the payment
    await c.getByTestId('note-paid').waitFor({ timeout: 8000 });
    ok((await c.getByTestId('note-paid').innerText()).includes('طاولة 1 دفعت من الجوال'), 'cashier: a notice: "Table 1 paid from the phone", with the amount');
    const row = c.getByTestId('paid-row').first();
    ok((await row.getAttribute('data-how')) === 'online' && (await row.innerText()).includes('طاولة 1'), 'cashier: table 1 is listed under "paid a moment ago", from the phone');
    ok((await c.locator('[data-testid="bill"][data-table="1"]').count()) === 0, 'cashier: its bill is no longer open');
    await shot(c, 't10-cashier-paid.png');

    // ============================================================ table 2: English guest, a dish with choices, cash at the till
    const g3ctx = await newCtx({ ...phone, viewport: { width: 360, height: 740 } });
    const e = await g3ctx.newPage(); watch(e, 'guest2');
    await go(e, linkOf(2));
    await e.getByRole('button', { name: 'English' }).click();
    await e.getByRole('button', { name: 'View menu' }).click();
    await go(e, MENU_PAGE);
    await e.waitForTimeout(500);
    const dyn = MENU.items.find((i) => i.id === 'i-off-dynamite');
    const chosen = dyn.name.en;
    await e.getByRole('button', { name: MENU.menus.find((m) => m.id === 'm-food').name.en, exact: true }).first().click();
    await e.waitForTimeout(500);
    const dynBtn = e.getByRole('button', { name: `Add to order: ${chosen}`, exact: true }).first();
    await dynBtn.scrollIntoViewIfNeeded();
    await dynBtn.click();
    const dish = e.getByRole('dialog');
    await dish.waitFor({ timeout: 5000 });
    ok(true, 'guest (English): a dish with a required choice opens its page instead of going straight into the order');
    await dish.getByRole('radio', { name: /Shrimp/ }).click();
    await dish.locator('textarea').fill('extra spicy');
    await dish.getByRole('button', { name: /Add to order/ }).last().click();
    await e.waitForTimeout(500);
    await e.getByRole('button', { name: /View order/ }).first().click();
    await e.getByTestId('send-order').click();
    await e.getByText('Your order reached the cashier').waitFor({ timeout: 8000 });
    ok(true, `guest (English): table 2 sends an order with a dish that has choices (${chosen})`);
    const over = await e.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(over <= 0, 'guest: nothing spills sideways on a small phone (360 px)');
    await shot(e, 't11-guest2-sent.png');
    const due2 = num(await e.getByTestId('due').innerText());
    ok(due2 === dyn.price, `guest: the bill is the dish’s price (${due2})`);
    const card2 = newCol.locator('[data-testid="order"][data-table="2"]');
    await card2.waitFor({ timeout: 6000 });
    await c.getByRole('button', { name: 'English' }).click();
    ok((await card2.innerText()).includes('Table 2') && (await c.getByRole('heading', { name: 'New orders' }).count()) > 0, 'cashier: the screen switches to English for staff who read it');
    ok((await card2.innerText()).includes(chosen) && (await card2.innerText()).includes('Shrimp') && (await card2.innerText()).includes('extra spicy'), 'cashier: the dish, the choice made and the note for the kitchen are on the order');
    await card2.getByRole('button', { name: 'Accept and prepare' }).click();
    await c.getByTestId('col-preparing').locator('[data-testid="order"][data-table="2"]').waitFor({ timeout: 5000 });
    ok((await c.getByTestId('col-preparing').locator('[data-testid="order"][data-table="2"]').getByRole('button', { name: 'Cancel the order' }).count()) === 0, 'cashier: an accepted order cannot be cancelled from the cashier’s screen');
    await c.getByRole('button', { name: 'العربية' }).click();
    const bill2 = c.locator('[data-testid="bill"][data-table="2"]');
    await bill2.getByRole('button', { name: 'دُفع نقداً' }).click();
    const sure = c.getByRole('alertdialog');
    ok((await sure.innerText()).includes('نقداً') && (await sure.innerText()).includes('طاولة 2'), 'cashier: closing in cash asks first, naming the amount and the table');
    await sure.getByRole('button', { name: 'تم الاستلام' }).click();
    await c.locator('[data-testid="paid-row"][data-how="cash"]').waitFor({ timeout: 6000 });
    ok((await c.locator('[data-testid="bill"][data-table="2"]').count()) === 0, 'cashier: table 2 paid cash at the till: its bill closes');
    ok((await c.getByTestId('col-preparing').locator('[data-testid="order"][data-table="2"]').innerText()).includes('مدفوع'), 'cashier: the order still being prepared is marked paid');
    await e.getByTestId('paid').waitFor({ timeout: 12000 });
    ok(true, `guest: table 2’s phone shows the bill (${due2}) as paid, by itself`);

    // ============================================================ table 3: declined
    const g4ctx = await newCtx(phone);
    const d = await g4ctx.newPage(); watch(d, 'guest3');
    await go(d, linkOf(3));
    await d.getByRole('button', { name: 'عرض المنيو' }).click();
    await go(d, MENU_PAGE);
    await d.waitForTimeout(400);
    await add(d, plain[0]);
    await d.getByRole('button', { name: /عرض الطلب/ }).first().click();
    await d.getByTestId('send-order').click();
    await d.getByText('وصل طلبك للكاشير').waitFor({ timeout: 8000 });
    const card3 = newCol.locator('[data-testid="order"][data-table="3"]');
    await card3.waitFor({ timeout: 6000 });
    await card3.getByRole('button', { name: 'رفض' }).click();
    await c.getByRole('alertdialog').getByRole('button', { name: 'إلغاء الطلب' }).click();
    await c.waitForFunction(() => !document.querySelector('[data-testid="order"][data-table="3"]'), null, { timeout: 6000 });
    ok((await c.locator('[data-testid="bill"][data-table="3"]').count()) === 0, 'cashier: a declined order leaves the board and opens no bill');
    await d.getByText('أُلغي', { exact: true }).waitFor({ timeout: 12000 });
    ok((await d.getByTestId('due').count()) === 0 && (await d.getByText('لن يُحسب عليكم').count()) === 1, 'guest: table 3 sees the order was not taken, with nothing to pay');
    await shot(d, 't13-guest-declined.png');

    // ============================================================ a stale or wrong code; no code at all
    const g5 = await (await newCtx(phone)).newPage(); watch(g5, 'guest-stale');
    await go(g5, old12);
    await g5.getByRole('button', { name: 'عرض المنيو' }).click();
    await go(g5, MENU_PAGE);
    await g5.waitForTimeout(400);
    await add(g5, plain[0]);
    await g5.getByRole('button', { name: /عرض الطلب/ }).first().click();
    ok((await g5.getByTestId('send-order').count()) === 0 && (await g5.getByText('اعرض الطلب على النادل').count()) === 1, 'guest: with a code that no longer exists, the menu still works and falls back to "show the order to the waiter"');
    const g6 = await (await newCtx(phone)).newPage(); watch(g6, 'guest-general');
    await go(g6, BASE);
    await g6.getByRole('button', { name: 'عرض المنيو' }).click();
    await go(g6, BASE + '#menu');
    await g6.waitForTimeout(400);
    await add(g6, plain[0]);
    await g6.getByRole('button', { name: /عرض الطلب/ }).first().click();
    ok((await g6.getByTestId('send-order').count()) === 0 && (await g6.getByText('اعرض الطلب على النادل').count()) === 1, 'guest: the general code (no table) keeps the earlier way: show the order to the waiter');

    // ============================================================ the cashier's other tab: the menu and the tables' codes
    const draftNow = async () => (await fetch(`${API}api/draft`, { headers: { Authorization: `Bearer ${owner}` } })).json();
    const liveNow = async () => (await fetch(`${API}menu.json`)).json();
    const priceOf = (m, id) => m.items.find((i) => i.id === id).price;
    const waitFor = async (fn, ms = 8000) => { const end = Date.now() + ms; for (;;) { if (await fn()) return true; if (Date.now() > end) return false; await wait(200); } };
    const setPrice = async (page, name, value) => {
      await page.locator('li', { hasText: name }).first().getByRole('button', { name: 'تعديل' }).click();
      const dlg = page.getByRole('dialog');
      await dlg.getByText('السعر', { exact: true }).locator('..').locator('input').fill(String(value));
      await dlg.getByRole('button', { name: 'حفظ' }).first().click();
    };
    const toast = MENU.items.find((i) => i.id === 'i-avocado-toast');
    const platter = MENU.items.find((i) => i.id === 'i-breakfast-platter');
    await c.getByRole('tab', { name: 'المنيو والرموز' }).click();
    const panel = c.getByTestId('menu-panel');
    await panel.waitFor({ timeout: 10000 });
    await panel.getByRole('button', { name: 'الأصناف' }).waitFor();
    const tabsSeen = await panel.locator('nav button').evaluateAll((els) => els.map((x) => x.textContent.replace(/\d+/g, '').trim()));
    ok((await panel.getAttribute('data-role')) === 'staff' && ['الأصناف', 'الأقسام', 'القوائم', 'الإضافات', 'رموز QR'].every((t) => tabsSeen.includes(t)) && !tabsSeen.some((t) => /الإعدادات|النسخ/.test(t)), `cashier: the second tab holds the dishes, sections, add-ons and codes, and no settings or backup (${tabsSeen.join(' · ')})`);
    await setPrice(c, toast.name.ar, 33);
    ok(await waitFor(async () => priceOf(await draftNow(), toast.id) === 33), 'cashier: changes a price; it is saved on the server by itself');
    ok(priceOf(await liveNow(), toast.id) === toast.price, 'cashier: guests still see the old price');
    await shot(c, 't15-cashier-menu.png');
    await c.getByRole('button', { name: /نشر للزبائن|انشر الآن/ }).first().click();
    await c.getByRole('alertdialog').getByRole('button', { name: 'نشر' }).click();
    ok(await waitFor(async () => priceOf(await liveNow(), toast.id) === 33), 'cashier: publishes; guests now get the new price');
    ok((await liveNow()).settings.name.en === MENU.settings.name.en, 'cashier: the café’s settings are as they were');
    // An order arrives while the cashier is in the menu: it must not go unnoticed.
    const ringsAtMenu = Number(await board.getAttribute('data-rings'));
    await fetch(`${API}api/orders`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: linkOf(5).split('/').pop(), lines: [{ itemId: toast.id, qty: 1 }] }) });
    await c.getByTestId('note-order').waitFor({ timeout: 8000 });
    ok(Number(await board.getAttribute('data-rings')) > ringsAtMenu && (await c.getByRole('tab', { name: /الطلبات/ }).innerText()).includes('1'), 'cashier: while in the menu, a new order still rings, pops up, and is counted on the Orders tab');
    ok((await fetch(`${API}api/table?code=${linkOf(5).split('/').pop()}`).then((r) => r.json())).orders[0].total === 3300, 'the order was priced at what the cashier published');
    // The tables' codes, from the cashier's screen.
    await panel.getByRole('button', { name: 'رموز QR' }).click();
    await c.waitForFunction(() => [...document.querySelectorAll('[data-testid="qr-card"]')].some((x) => /\/table\/1\/[a-z0-9]{10}$/.test(x.dataset.url || '')), null, { timeout: 8000 });
    const cUrls = await c.getByTestId('qr-card').evaluateAll((els) => els.map((x) => x.dataset.url));
    ok(cUrls.length === 13 && cUrls[1] === linkOf(1) && cUrls[12] === new12, 'cashier: sees and can print every table’s code, the same ones the owner has');
    ok((await c.getByRole('button', { name: 'رمز جديد لهذه الطاولة' }).count()) === 0 && (await c.getByTestId('admin-link').count()) === 0 && (await panel.locator('input[dir="ltr"]').first().evaluate((x) => x.readOnly)), 'cashier: cannot give a table a new code, change the menu’s address, or see the admin link');
    ok((await c.getByRole('button', { name: /تنزيل ملف الطباعة/ }).isEnabled()), 'cashier: the print file is offered');
    await shot(c, 't16-cashier-codes.png');
    // The owner changes a price from their own device; the cashier's screen takes it up by itself.
    await o.reload({ waitUntil: 'load' });
    await o.getByRole('button', { name: 'الأصناف' }).first().click();
    await o.waitForTimeout(1200);
    await setPrice(o, platter.name.ar, 77);
    ok(await waitFor(async () => priceOf(await draftNow(), platter.id) === 77), 'owner: saves a price from their own device');
    await panel.getByRole('button', { name: 'الأصناف' }).click();
    const platterRow = c.locator('li', { hasText: platter.name.ar }).first();
    ok(await waitFor(async () => /(^|\D)77(\D|$)/.test(await platterRow.innerText()), 16000), 'cashier: the owner’s new price shows on the cashier’s screen within seconds, without a reload');
    // Two devices at the same moment: the cashier is typing a price when another device saves a different change.
    await c.locator('li', { hasText: toast.name.ar }).first().getByRole('button', { name: 'تعديل' }).click();
    const editing = c.getByRole('dialog');
    await editing.getByText('السعر', { exact: true }).locator('..').locator('input').fill('34');
    const before = await draftNow();
    const theirs = JSON.parse(JSON.stringify(before));
    theirs.items.find((i) => i.id === 'i-off-dynamite').price = 36;
    theirs.updatedAt = Math.max(Date.now(), before.updatedAt + 1);
    await fetch(`${API}api/draft`, { method: 'PUT', headers: { Authorization: `Bearer ${owner}`, 'Content-Type': 'application/json', 'X-Base-Updated': String(before.updatedAt) }, body: JSON.stringify(theirs) });
    await editing.getByRole('button', { name: 'حفظ' }).first().click();
    await c.getByTestId('save-conflict').waitFor({ timeout: 10000 });
    const standing = await draftNow();
    ok(priceOf(standing, 'i-off-dynamite') === 36 && priceOf(standing, platter.id) === 77 && priceOf(standing, toast.id) === 33, 'cashier: a change made on the older copy is not allowed to undo the other device’s: theirs stands, and the screen says another device saved first');
    await c.getByTestId('save-conflict').getByRole('button', { name: 'فهمت' }).click();
    await setPrice(c, toast.name.ar, 34);
    ok(await waitFor(async () => { const m = await draftNow(); return priceOf(m, 'i-off-dynamite') === 36 && priceOf(m, platter.id) === 77 && priceOf(m, toast.id) === 34; }), 'cashier: made again on the newer copy, it is saved, and every change is there');
    await c.getByRole('tab', { name: /الطلبات/ }).click();
    await newCol.locator('[data-testid="order"][data-table="5"]').waitFor({ timeout: 6000 });
    await newCol.locator('[data-testid="order"][data-table="5"]').getByRole('button', { name: 'رفض' }).click();
    await c.getByRole('alertdialog').getByRole('button', { name: 'إلغاء الطلب' }).click();
    await c.waitForFunction(() => !document.querySelector('[data-testid="order"][data-table="5"]'), null, { timeout: 6000 });
    ok(true, 'cashier: back on Orders, the order that arrived meanwhile is there, and a new order can still be turned down');

    // ============================================================ a payment that needs the owner's eye
    // Table 4 orders and opens a payment page; the cashier declines the order while the payment
    // company cannot be reached to close that page; the guest pays it anyway.
    const code4 = linkOf(4).split('/').pop();
    const first4 = MENU.items.find((i) => i.id === 'i-avocado-toast');
    await fetch(`${API}api/orders`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: code4, lines: [{ itemId: first4.id, qty: 1 }] }) });
    await fetch(`${API}api/pay`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE.replace(/\/$/, '') }, body: JSON.stringify({ code: code4 }) });
    const s4 = fake.last();
    const paid4 = (await (await fetch(`${API}api/table?code=${code4}`)).json()).orders[0].total / 100;
    ok(s4.title.includes('Table 4') && s4.success_url.startsWith(BASE), 'a payment page is open for table 4, returning to this site');
    fake.knobs.failExpire = true;
    const card4 = newCol.locator('[data-testid="order"][data-table="4"]');
    await card4.waitFor({ timeout: 6000 });
    await card4.getByRole('button', { name: 'رفض' }).click();
    await c.getByRole('alertdialog').getByRole('button', { name: 'إلغاء الطلب' }).click();
    await c.waitForFunction(() => !document.querySelector('[data-testid="order"][data-table="4"]'), null, { timeout: 15000 });
    await fake.pay(s4.id, { hookUrl: HOOK });
    fake.knobs.failExpire = false;
    const alert4 = c.getByTestId('pay-alert');
    await alert4.waitFor({ timeout: 8000 });
    ok((await alert4.getAttribute('data-kind')) === 'refund' && (await alert4.innerText()).includes('طاولة 4') && num(await alert4.innerText().then((t) => t.split('الجوال')[1])) === paid4, 'cashier: told in red that table 4 paid for an order that was declined, and how much to give back');
    await shot(c, 't14-cashier-refund-alert.png');
    await alert4.getByRole('button', { name: 'تم الاطلاع' }).click();
    ok((await c.getByTestId('pay-alert').count()) === 0, 'cashier: the notice goes once someone says they have seen it');

    // ============================================================ the iPad the other way up; reload; lock
    await c.setViewportSize({ width: 820, height: 1180 });
    await c.waitForTimeout(400);
    ok((await c.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, 'cashier: the board fits an iPad held upright');
    await shot(c, 't12-cashier-portrait.png');
    await c.setViewportSize({ width: 1180, height: 820 });
    await c.reload({ waitUntil: 'load' });
    await board.waitFor({ timeout: 8000 });
    ok((await c.getByTestId('cashier-gate').count()) === 0 && (await c.getByTestId('paid-row').count()) >= 2, 'cashier: after a reload the iPad is still signed in and the board is as it was');
    ok((await c.getByTestId('pay-alert').count()) === 0, 'cashier: a notice already seen does not come back after a reload');
    ok(Number(await board.getAttribute('data-rings')) === 0, 'cashier: a reload does not ring for orders already handled');
    if (HTTPS) {
      // Over HTTPS the page keeps an offline copy of the menu. That copy must never stand in for the
      // live board: when the way to the server is cut, the cashier has to be told.
      ok(await c.evaluate(() => !!navigator.serviceWorker?.controller), 'cashier (HTTPS): the page’s offline worker is running, as on the real address');
      front.kill('SIGTERM');
      const cut = await c.getByText('انقطع الاتصال').waitFor({ timeout: 15000 }).then(() => true, () => false);
      ok(cut, 'cashier (HTTPS): the way to the server is cut: the screen says "connection lost" instead of showing a kept copy as if it were live');
      // A phone that opened the menu once (the general code, earlier) reloads with the connection cut.
      await g6.reload({ waitUntil: 'load' }).catch(() => undefined);
      const stillThere = await g6.locator('article h3').first().waitFor({ timeout: 12000 }).then(() => true, () => false);
      ok(stillThere, 'guest (HTTPS): with the connection cut, a phone that had opened the menu once still shows it after a reload');
      startFront();
      const backOn = await c.getByText('متصل · تصل الطلبات مباشرة').waitFor({ timeout: 20000 }).then(() => true, () => false);
      ok(backOn, 'cashier (HTTPS): and says "connected" again once it is back');
      const kept = await c.evaluate(async () => (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname + new URL(r.url).search)))).flat());
      ok(kept.length > 0 && !kept.some((u) => u.includes('/api/')), `cashier (HTTPS): nothing the server said in confidence is kept in the offline copy (${kept.filter((u) => u.includes('/api/')).slice(0, 3).join(', ') || 'no api answers'} among ${kept.length} kept files)`);
    }
    await c.getByRole('button', { name: 'قفل الشاشة' }).click();
    await c.getByTestId('cashier-gate').waitFor({ timeout: 5000 });
    ok((await c.evaluate(() => localStorage.getItem('offcafe.cashierCode'))) === null, 'cashier: locking the screen forgets the token on this iPad');

    // ============================================================ the owner's own device opens the cashier screen without typing
    await fetch(`${API}api/orders`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: linkOf(6).split('/').pop(), lines: [{ itemId: 'i-off-dynamite', qty: 1, choices: { 'g-protein': ['o-chicken'] } }] }) });
    await go(o, BASE + 'cashier');
    await o.getByTestId('cashier').waitFor({ timeout: 8000 });
    const bill6 = o.locator('[data-testid="bill"][data-table="6"]');
    await bill6.waitFor({ timeout: 8000 });
    ok((await o.getByTestId('cashier').getAttribute('data-role')) === 'owner' && (await bill6.getByRole('button', { name: 'إلغاء الفاتورة' }).count()) === 1, 'owner: on the cashier screen the owner, and only the owner, can strike a bill off');
    await bill6.getByRole('button', { name: 'إلغاء الفاتورة' }).click();
    await o.getByRole('alertdialog').getByRole('button', { name: 'إلغاء الفاتورة' }).click();
    await o.waitForFunction(() => !document.querySelector('[data-testid="bill"][data-table="6"]'), null, { timeout: 8000 });
    ok(true, 'owner: strikes table 6’s bill off');
    const adminPage = await octx.newPage(); watch(adminPage, 'owner-admin-link');
    await go(adminPage, BASE + 'admin');
    ok(adminPage.url() === BASE + '#admin', 'owner: the admin link (…/admin) leads to the admin panel');
    ok((await o.getByTestId('cashier-gate').count()) === 0, 'owner: the owner’s device opens the cashier screen with the key it already holds');

    ok(errors.length === 0, `no page errors${errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''}`);
    ok(!/Error|TypeError/.test(log), `the server log is clean${/Error|TypeError/.test(log) ? ':\n' + log : ''}`);
  } catch (err) {
    console.error(err);
    fails++;
  }
  if (b) await b.close();
  if (front) front.kill('SIGTERM');
  srv.kill('SIGTERM');
  await fake.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})();
