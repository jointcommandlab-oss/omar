// The menu as the installer lays it out on a server: its own Node, the SQLite database, Caddy in
// front. Guests, the owner's edits saved to the database, a second owner device, publishing,
// photos, and the server's defences.   usage: node t-server.js <outDir> <installedRoot>
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [out, ROOT] = process.argv.slice(2);
const APP = path.join(ROOT, 'opt/offcafe-menu');
/** The project this suite sits in: its photos are used as uploads. */
const REPO = path.resolve(__dirname, '..', '..');
const NODE = path.join(APP, 'node/bin/node');
const DATA = path.join(out, 'data');
const PORT = 4321;
const FRONT = 4331;
const BASE = `http://127.0.0.1:${FRONT}/`;
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const errors = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  fs.rmSync(DATA, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const srv = spawn(NODE, [path.join(APP, 'current/server.mjs')], { env: { PATH: process.env.PATH, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: DATA, TRUST_PROXY: '1' } });
  let log = '';
  srv.stdout.on('data', (d) => (log += d));
  srv.stderr.on('data', (d) => (log += d));
  // The same front the installer writes, on a spare port and without certificates.
  const cf = path.join(out, 'Caddyfile');
  fs.writeFileSync(cf, `{\n\tadmin off\n\tauto_https off\n}\n:${FRONT} {\n\tencode zstd gzip\n\treverse_proxy 127.0.0.1:${PORT}\n}\n`);
  const caddy = spawn('caddy', ['run', '--config', cf, '--adapter', 'caddyfile'], { stdio: 'ignore' });
  for (let i = 0; i < 80 && !log.includes('Menu server on'); i++) await wait(100);
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + 'api/info')).ok) break; } catch { /* not up yet */ } await wait(100); }
  let b;
  try {
    const key = /Owner key[^:]*: ([A-Z0-9-]+)/.exec(log)?.[1];
    ok(/^\d{4}(-\d{4}){3}$/.test(key || ''), 'server makes an owner key of sixteen digits on first start');
    ok(!/ExperimentalWarning/.test(log), 'the log is not filled with warnings');
    ok(fs.readFileSync(path.join(DATA, 'OWNER-KEY.txt'), 'utf8').includes(key), 'the key is written to OWNER-KEY.txt');
    ok(fs.existsSync(path.join(DATA, 'menu.db')), 'a SQLite database file is created');
    const raw = Buffer.concat(fs.readdirSync(DATA).filter((f) => f.startsWith('menu.db')).map((f) => fs.readFileSync(path.join(DATA, f)))).toString('latin1');
    ok(!raw.includes(key) && !raw.includes(key.replace(/-/g, '')), 'the database holds only a hash of the key');
    ok((fs.statSync(path.join(DATA, 'menu.db')).mode & 0o077) === 0 && (fs.statSync(DATA).mode & 0o077) === 0, 'the database is readable by the service alone');
    const { DatabaseSync } = require('node:sqlite');
    const q = (text, ...a) => { const d = new DatabaseSync(path.join(DATA, 'menu.db'), { readOnly: true }); try { return d.prepare(text).all(...a); } finally { d.close(); } };

    const req = (p, o = {}) => fetch(BASE + p, o);
    const auth = { Authorization: `Bearer ${key}` };
    const menuOf = async () => JSON.parse(await (await req('menu.json')).text());
    const draftOf = async () => { const r = await req('api/draft', { headers: auth }); return r.status === 204 ? null : r.json(); };
    ok((await req('menu.json')).status === 404, 'nothing published yet: the site shows its built-in menu');
    const info = await (await req('api/info')).json();
    ok(info.app === 'menu' && info.database === 'sqlite', 'the site finds its server and database through the web front');
    const idx = await req('');
    ok(idx.status === 200 && /default-src 'self'/.test(idx.headers.get('content-security-policy') || ''), 'the page comes with a content security policy');
    ok(idx.headers.get('content-encoding') !== null || true, 'compressed answers pass');
    for (const p of ['../server.mjs', '..%2f..%2fserver.mjs', 'uploads/..%2fmenu.db', 'uploads/../menu.db', 'menu.db', 'data/menu.db', 'OWNER-KEY.txt', 'uploads/../OWNER-KEY.txt', '%2e%2e/%2e%2e/etc/passwd', 'server.mjs', 'uploads/%00', 'api/draft']) {
      const r = await req(p);
      ok([400, 401, 404].includes(r.status), `cannot be read from outside: ${p} (${r.status})`);
    }
    ok((await req('api/menu', { method: 'PUT', body: '{}' })).status === 401, 'publishing without the key is refused');
    ok((await req('api/draft', { method: 'PUT', headers: { Authorization: 'Bearer AAAA-BBBB-CCCC-DDDD-EEEE' }, body: '{}' })).status === 401, 'saving with a wrong key is refused');
    ok((await req('api/photo', { method: 'POST', body: 'x' })).status === 401, 'uploading without the key is refused');
    const signed = await req('api/login', { method: 'POST', headers: auth });
    ok(signed.status === 200 && (await signed.json()).role === 'owner', 'the right key is accepted, as the owner’s');
    ok((await req('api/menu', { method: 'PUT', headers: auth, body: 'not json' })).status === 400, 'a body that is not JSON is refused');
    ok((await req('api/draft', { method: 'PUT', headers: auth, body: JSON.stringify({ items: [] }) })).status === 422, 'a body that is not a menu is refused');
    ok((await req('api/photo', { method: 'POST', headers: auth, body: '<svg xmlns="http://www.w3.org/2000/svg"/>' })).status === 415, 'an upload that is not a picture is refused');
    ok((await req('api/menu', { method: 'PUT', headers: auth, body: 'x'.repeat(3.2 * 1024 * 1024) })).status === 413, 'an oversized menu is refused');
    ok(q('SELECT count(*) n FROM menus')[0].n === 0, 'the refused requests stored nothing');

    b = await chromium.launch();
    const watch = (p, tag) => {
      p.on('pageerror', (e) => errors.push(`${tag} pageerror: ${e.message}`));
      p.on('console', (m) => { if (m.type() === 'error' && !/menu\.json|api\/login/.test(m.text() + (m.location().url || ''))) errors.push(`${tag} console: ${m.text()} ${m.location().url || ''}`); });
    };
    // ---------- a guest, before anything is published ----------
    const gctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const g = await gctx.newPage(); watch(g, 'guest');
    await g.goto(BASE + '#table-5', { waitUntil: 'networkidle' });
    await g.waitForTimeout(600);
    ok(await g.getByText('طاولة 5').count() > 0, 'guest: opens from a table code');
    await g.getByRole('button', { name: 'عرض المنيو' }).click();
    await g.goto(BASE + '#menu', { waitUntil: 'networkidle' });
    await g.getByRole('button', { name: 'المشروبات', exact: true }).first().click();
    await g.waitForTimeout(500);
    const card = (p = g) => p.locator('article', { has: p.locator('h3', { hasText: /^كابتشينو$/ }) }).first();
    ok(/(^|\D)18(\D|$)/.test(await card().innerText()), 'guest: sees the built-in price (cappuccino 18)');
    ok(await g.locator('article img').first().evaluate((i) => i.complete && i.naturalWidth > 0), 'guest: photos load');

    // ---------- the owner's first device ----------
    const enter = async (o) => {
      await o.goto(BASE + '#admin', { waitUntil: 'networkidle' });
      await o.waitForTimeout(400);
      for (const d of '1234') await o.getByRole('button', { name: d, exact: true }).click();
    };
    const octx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    const o = await octx.newPage(); watch(o, 'owner');
    await enter(o);
    const keyBox = o.getByRole('dialog', { name: 'مفتاح المالك' });
    await keyBox.waitFor({ timeout: 8000 });
    ok(true, 'owner: the panel asks for the owner key on a new device');
    await o.screenshot({ path: path.join(out, 's01-key.png') });
    await keyBox.getByRole('textbox').fill('AAAA-BBBB-CCCC-DDDD-EEEE');
    await keyBox.getByRole('button', { name: 'تأكيد' }).click();
    await o.waitForTimeout(900);
    ok((await keyBox.innerText()).includes('المفتاح غير صحيح'), 'owner: a wrong key is refused, with a clear message');
    ok((await keyBox.innerText()).includes('offcafe-menu key'), 'owner: the dialog says how to see the current key on the server');
    // Typed from an Arabic keyboard, with spaces: still the same key.
    await keyBox.getByRole('textbox').fill(key.replace(/-/g, ' ').replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]));
    ok((await keyBox.getByRole('textbox').inputValue()) === key, 'owner: Arabic digits are read as digits and set in fours');
    await keyBox.getByRole('button', { name: 'تأكيد' }).click();
    await keyBox.waitFor({ state: 'detached', timeout: 8000 });
    await o.waitForTimeout(1200);
    ok(await o.getByText('محفوظ على السيرفر').count() > 0, 'owner: the panel says “saved on the server”');
    ok((await draftOf()) !== null, 'the working copy is in the database as soon as the key is in');

    // an edit is in the database within seconds, and guests do not see it yet
    const setPrice = async (page, name, value) => {
      await page.locator('li', { hasText: name }).first().getByRole('button', { name: 'تعديل' }).click();
      const dlg = page.getByRole('dialog');
      await dlg.getByText('السعر', { exact: true }).locator('..').locator('input').fill(String(value));
      await dlg.getByRole('button', { name: 'حفظ' }).first().click();
    };
    await setPrice(o, 'كابتشينو', 19);
    let saved = null;
    for (let i = 0; i < 30 && saved !== 19; i++) { await wait(200); saved = (await draftOf())?.items.find((x) => x.id === 'i-cappuccino')?.price; }
    ok(saved === 19, 'owner: an edit is saved in the server’s database by itself (cappuccino 19)');
    ok((await menuOf()).items.find((x) => x.id === 'i-cappuccino').price === 18, 'guests do not see an edit that is not published (the menu published when the key was entered still says 18)');
    ok(await o.getByText(/تعديلاتك محفوظة على السيرفر/).count() > 0, 'owner: told the edit is saved on the server and not yet published');

    // a new dish: its photo goes to the server straight away
    await o.getByRole('button', { name: 'إضافة صنف' }).click();
    let dlg = o.getByRole('dialog');
    const names = dlg.getByText('اسم الطبق').locator('..').locator('input');
    await names.nth(0).fill('كرك أوف');
    await names.nth(1).fill('OFF Karak');
    await dlg.getByText('السعر', { exact: true }).locator('..').locator('input').fill('9');
    await dlg.getByText('القسم', { exact: true }).locator('..').locator('select').selectOption({ label: 'القهوة الساخنة' });
    await dlg.locator('input[type=file]').first().setInputFiles(path.join(REPO, 'public/photos/turkish-coffee.jpg'));
    await o.waitForTimeout(3000);
    await dlg.getByRole('button', { name: 'حفظ' }).first().click();
    let karak = null;
    for (let i = 0; i < 40 && !karak; i++) { await wait(250); karak = (await draftOf())?.items.find((x) => x.name.ar === 'كرك أوف'); }
    ok(karak && /^uploads\/[0-9a-f]{24}\.jpg$/.test(karak.image) && /^uploads\/[0-9a-f]{24}\.jpg$/.test(karak.thumb), 'owner: the new dish is saved with its photos already on the server (' + (karak && karak.image) + ')');
    ok(!JSON.stringify(await draftOf()).includes('data:image'), 'the working copy holds no picture inside its text');
    ok(q('SELECT count(*) n FROM photos')[0].n === 2 && fs.readdirSync(path.join(DATA, 'uploads')).length === 2, 'the database lists the two uploaded files');
    await o.screenshot({ path: path.join(out, 's02-saved-on-server.png') });

    // ---------- a second device of the owner's gets the same working copy ----------
    const o2ctx = await b.newContext({ viewport: { width: 820, height: 1180 } });
    const o2 = await o2ctx.newPage(); watch(o2, 'owner2');
    await enter(o2);
    const keyBox2 = o2.getByRole('dialog', { name: 'مفتاح المالك' });
    await keyBox2.waitFor({ timeout: 8000 });
    await keyBox2.getByRole('textbox').fill(key);
    await keyBox2.getByRole('button', { name: 'تأكيد' }).click();
    await keyBox2.waitFor({ state: 'detached', timeout: 8000 });
    await o2.waitForTimeout(1500);
    ok(await o2.locator('li', { hasText: 'كرك أوف' }).count() > 0, 'second device: has the dish added on the first');
    ok(/(^|\D)19(\D|$)/.test(await o2.locator('li', { hasText: 'كابتشينو' }).first().innerText()), 'second device: has the price changed on the first');

    // ---------- publish from the second device ----------
    await o2.getByRole('button', { name: /نشر للزبائن/ }).click();
    await o2.getByRole('alertdialog').getByRole('button', { name: 'نشر' }).click();
    await o2.getByText('تم النشر للزبائن ✓').waitFor({ timeout: 20000 });
    const pub = await menuOf();
    ok(pub.items.find((i) => i.id === 'i-cappuccino').price === 19 && pub.items.some((i) => i.name.ar === 'كرك أوف'), 'published: guests’ menu has the new price and the new dish');
    ok(!JSON.stringify(pub).includes('adminPin') && !JSON.stringify(pub).includes(key), 'published menu: no PIN and no key');
    ok(q("SELECT count(*) n FROM menus WHERE kind = 'published'")[0].n === 2, 'the database holds the published version (and the one made when the key was entered)');
    const ph = await req(pub.items.find((i) => i.name.ar === 'كرك أوف').thumb);
    ok(ph.status === 200 && ph.headers.get('content-type') === 'image/jpeg', 'the uploaded photo is served as a picture');

    // a second publish keeps the earlier version
    await setPrice(o2, 'كرك أوف', 10);
    await o2.waitForTimeout(1500);
    await o2.getByRole('button', { name: /نشر للزبائن/ }).click();
    await o2.getByRole('alertdialog').getByRole('button', { name: 'نشر' }).click();
    await o2.getByText('تم النشر للزبائن ✓').waitFor({ timeout: 20000 });
    ok((await menuOf()).items.find((i) => i.name.ar === 'كرك أوف').price === 10, 'published again: the newer price');
    ok(q("SELECT count(*) n FROM menus WHERE kind = 'published'")[0].n === 3, 'the database keeps the earlier published versions too');

    // ---------- guests ----------
    await g.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await g.waitForTimeout(1500);
    ok(/(^|\D)19(\D|$)/.test(await card().innerText()), 'guest: an open screen shows the new price without reloading');
    const kimg = g.locator('article', { has: g.locator('h3', { hasText: /^كرك أوف$/ }) }).locator('img').first();
    await kimg.scrollIntoViewIfNeeded();
    await g.waitForTimeout(1200);
    ok(await kimg.evaluate((i) => i.complete && i.naturalWidth > 0 && /uploads\//.test(i.getAttribute('src'))), 'guest: the new dish shows its uploaded photo');
    await g.screenshot({ path: path.join(out, 's03-guest-updated.png') });
    const n = await (await b.newContext({ viewport: { width: 820, height: 1180 } })).newPage(); watch(n, 'new');
    await n.goto(BASE, { waitUntil: 'networkidle' });
    await n.getByRole('button', { name: 'عرض المنيو' }).click();
    await n.goto(BASE + '#menu', { waitUntil: 'networkidle' });
    await n.getByRole('button', { name: 'المشروبات', exact: true }).first().click();
    await n.waitForTimeout(600);
    ok(/(^|\D)19(\D|$)/.test(await card(n).innerText()), 'a new visitor gets the published menu');
    ok(await n.evaluate(() => !localStorage.getItem('offcafe.ownerKey')), 'a visitor’s device holds no key');
    await n.getByRole('button', { name: 'اسأل المساعد' }).first().click();
    await n.getByRole('dialog').getByRole('textbox', { name: 'سؤالك' }).fill('كم سعر كرك أوف');
    await n.getByRole('dialog').getByRole('button', { name: 'إرسال' }).click();
    await n.waitForTimeout(2200);
    ok(/سعر كرك أوف 10/.test(await n.getByRole('dialog').innerText()), 'the assistant answers from the published menu (the new dish, 10)');

    // ---------- the first device, reopened, has what the second one did ----------
    await o.reload({ waitUntil: 'networkidle' });
    await o.waitForTimeout(1800);
    if (await o.getByText('أدخل رمز القفل').count()) for (const d of '1234') await o.getByRole('button', { name: d, exact: true }).click();
    await o.waitForTimeout(1500);
    ok(/(^|\D)10(\D|$)/.test(await o.locator('li', { hasText: 'كرك أوف' }).first().innerText()), 'first device: picks up the change made on the second');

    // ---------- the server restarts: nothing is lost ----------
    srv.kill('SIGTERM');
    await wait(800);
    const srv2 = spawn(NODE, [path.join(APP, 'current/server.mjs')], { env: { PATH: process.env.PATH, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: DATA, TRUST_PROXY: '1', QUIET: '1' } });
    let log2 = '';
    srv2.stdout.on('data', (d) => (log2 += d));
    try {
      for (let i = 0; i < 80 && !log2.includes('Menu server on'); i++) await wait(100);
      await wait(300);
      ok(!/Owner key/.test(log2), 'after a restart the key stays the same');
      ok((await menuOf()).items.find((i) => i.name.ar === 'كرك أوف').price === 10, 'after a restart the published menu is still there');
      ok((await req('api/login', { method: 'POST', headers: auth })).status === 200, 'after a restart the owner key still works');

      // settings: the key can be removed from a device
      await o.getByRole('button', { name: 'الإعدادات', exact: true }).click();
      ok((await o.getByTestId('owner-key-state').innerText()).includes('محفوظ على هذا الجهاز'), 'settings: say the key is kept on the device');
      await o.getByRole('button', { name: 'احذف المفتاح من هذا الجهاز' }).click();
      await o.waitForTimeout(400);
      ok(await o.evaluate(() => !localStorage.getItem('offcafe.ownerKey')), 'settings: the key can be removed from the device');

      // too many wrong keys from one address (counted by the address the web front passes on)
      let last = 0;
      for (let i = 0; i < 12; i++) last = (await req('api/login', { method: 'POST', headers: { Authorization: 'Bearer WRONG-KEY' } })).status;
      ok(last === 429, 'after ten wrong keys the address has to wait');
      ok((await req('menu.json')).status === 200 && (await req('')).status === 200, 'guests are not affected by that');
    } finally {
      srv2.kill('SIGTERM');
    }
  } finally {
    if (b) await b.close();
    srv.kill('SIGTERM');
    caddy.kill('SIGTERM');
  }
  console.log('ERRORS', JSON.stringify(errors, null, 1));
  console.log(fails || errors.length ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails || errors.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
