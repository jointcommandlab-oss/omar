// Guest flow against a built copy of the menu: every dish card, name, price and photo is
// compared with the menu data, in Arabic and in English; every dish page is opened.
// usage: node t-guest.js <outDir> <baseUrl> [photoMode: files|blob]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const [out, BASE = 'http://127.0.0.1:4173/', mode = 'files'] = process.argv.slice(2);
const APP = path.resolve(__dirname, '..', '..');
// The dishes and the menu's structure as the app builds them: written by tests/suites/dump-menu.sh.
const S = path.join(__dirname, 'data') + path.sep;
const items = JSON.parse(fs.readFileSync(S + 'items.json', 'utf8'));
const menu = JSON.parse(fs.readFileSync(S + 'menu.json', 'utf8'));
const URLS = mode === 'blob' ? JSON.parse(fs.readFileSync(path.join(APP, 'src/data/photo-urls.json'), 'utf8')) : null;
const P = path.join(APP, 'public/photos') + path.sep;
const mock = mode === 'blob' ? fs.readFileSync(path.join(__dirname, 'mock-claude.js'), 'utf8') : '';
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log('FAIL ' + m); } };
const errors = [];
const badRequests = [];
const wantThumb = (slug) => (URLS ? URLS[slug][1] : `photos/${slug}-t.jpg`);
const wantFull = (slug) => (URLS ? URLS[slug][0] : `photos/${slug}.jpg`);
const num = (s) => Number(String(s).replace(/[^\d.]/g, ''));

(async () => {
  const b = await chromium.launch();
  const ctxFor = async (w, h) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    if (URLS) {
      await ctx.addInitScript(`window.__mockCfg = ${JSON.stringify({ signedIn: false })};\n${mock}`);
      const BLOB = {};
      for (const [name, [full, thumb]] of Object.entries(URLS)) { BLOB[full] = P + name + '.jpg'; BLOB[thumb] = P + name + '-t.jpg'; }
      await ctx.route('**/_blob/**', (route) => {
        const u = new URL(route.request().url()).pathname;
        return BLOB[u] ? route.fulfill({ path: BLOB[u], contentType: 'image/jpeg' }) : route.fulfill({ status: 404, body: 'no such asset' });
      });
    }
    return ctx;
  };
  const watch = (p, tag) => {
    p.on('pageerror', (e) => errors.push(`${tag} pageerror: ${e.message}`));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag} console: ${m.text()}`); });
    p.on('response', (r) => { if (r.status() >= 400 && !/menu\.json$/.test(r.url())) badRequests.push(`${tag} ${r.status()} ${r.url()}`); });
    p.on('requestfailed', (r) => badRequests.push(`${tag} failed ${r.url()}`));
  };
  const scrollAll = async (p) => {
    const h = await p.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < h; y += 700) { await p.evaluate((yy) => window.scrollTo(0, yy), y); await p.waitForTimeout(60); }
    await p.evaluate(() => Promise.all([...document.images].filter((i) => i.getAttribute('src')).map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; setTimeout(r, 8000); })))));
    await p.waitForTimeout(800); // the last photos fade in over half a second
  };
  const cardsOf = (p) => p.evaluate(() => [...document.querySelectorAll('main section[id^="cat-"]')].map((sec) => ({
    cat: sec.id.slice(4),
    title: sec.querySelector('h2').innerText.trim(),
    cards: [...sec.querySelectorAll('article')].map((a) => {
      const img = a.querySelector('img');
      const priceBox = a.querySelector('h3').parentElement.querySelector('div span');
      return { name: a.querySelector('h3').innerText.trim(), desc: (a.querySelector('p') || {}).innerText || '', price: priceBox ? priceBox.innerText.replace(/\s+/g, ' ').trim() : '', src: img ? img.getAttribute('src') : '', w: img ? img.naturalWidth : 0, h: img ? img.naturalHeight : 0, shown: img ? getComputedStyle(img).opacity : '0', add: !!a.querySelector('button[aria-label^="أضف"],button[aria-label^="Add"]') };
    }),
  })));

  // ---------- iPad, Arabic then English: every card ----------
  const ctx = await ctxFor(820, 1180);
  const p = await ctx.newPage(); watch(p, 'ipad');
  await p.goto(BASE, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  const g = p.getByTestId('greeting');
  ok((await g.getAttribute('aria-label')) === 'مرحبا، نوّرت أوف كافيه', 'welcome line reads «مرحبا، نوّرت أوف كافيه»');
  await p.waitForTimeout(3600);
  const revealed = await p.evaluate(() => [...document.querySelectorAll('.greet-word')].every((w) => { const r = w.getBoundingClientRect(); const c = getComputedStyle(w).clipPath; return r.width > 10 && !/ 100%\)?$/.test(c) && !/100% /.test(c.split(' ').slice(3).join(' ')); }));
  ok(revealed, 'all words of the welcome line are fully written after the animation');
  await p.screenshot({ path: path.join(out, 'g01-welcome-ar.png') });
  await p.getByRole('button', { name: 'English' }).click();
  await p.waitForTimeout(300);
  ok((await p.getByTestId('greeting').getAttribute('aria-label')) === menu.settings.greeting.en, 'welcome line switches to English');
  await p.waitForTimeout(3300);
  await p.screenshot({ path: path.join(out, 'g02-welcome-en.png') });
  await p.getByRole('button', { name: 'العربية' }).click();
  await p.getByRole('button', { name: 'عرض المنيو' }).click();
  await p.waitForTimeout(500);
  await p.screenshot({ path: path.join(out, 'g03-home.png'), fullPage: true });

  for (const lang of ['ar', 'en']) {
    if (lang === 'en') { await p.getByRole('button', { name: /English/ }).first().click(); await p.waitForTimeout(300); }
    let seen = 0;
    for (const m of menu.menus) {
      await p.goto(BASE + '#menu', { waitUntil: 'networkidle' });
      await p.getByRole('button', { name: m.name[lang], exact: true }).first().click();
      await p.waitForTimeout(400);
      await scrollAll(p);
      const secs = await cardsOf(p);
      ok(secs.map((s) => s.cat).join() === m.categoryIds.join(), `[${lang}] ${m.name.en}: sections in order (${secs.map((s) => s.cat).join()})`);
      for (const sec of secs) {
        const want = items.filter((i) => i.cat === sec.cat);
        const cat = menu.categories.find((c) => c.id === sec.cat);
        ok(sec.title === cat.name[lang], `[${lang}] section title ${cat.name.en}: got "${sec.title}"`);
        ok(sec.cards.length === want.length, `[${lang}] ${cat.name.en}: ${sec.cards.length} cards, want ${want.length}`);
        want.forEach((it, k) => {
          const c = sec.cards[k];
          if (!c) return;
          seen++;
          const slug = it.id.slice(2);
          ok(c.name === it[lang], `[${lang}] ${slug}: name "${c.name}" want "${it[lang]}"`);
          ok(num(c.price) === it.price, `[${lang}] ${slug}: price "${c.price}" want ${it.price}`);
          ok(/د\.إ|AED/.test(c.price), `[${lang}] ${slug}: currency in "${c.price}"`);
          ok(!/\.00/.test(c.price), `[${lang}] ${slug}: price has no ".00"`);
          ok(c.src === wantThumb(slug), `[${lang}] ${slug}: photo src ${c.src}`);
          ok(c.w === 640 && c.h === 800, `[${lang}] ${slug}: photo loaded ${c.w}x${c.h}`);
          ok(c.shown === '1', `[${lang}] ${slug}: photo visible`);
          ok(c.desc.trim().length > 5, `[${lang}] ${slug}: description shown`);
          ok(c.add, `[${lang}] ${slug}: add button`);
        });
      }
      if (lang === 'ar') await p.screenshot({ path: path.join(out, `g04-menu-${m.id}.png`) });
    }
    ok(seen === items.length, `[${lang}] all ${items.length} dishes seen as cards (${seen})`);
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(overflow <= 0, `[${lang}] no sideways overflow (${overflow})`);
  }
  await p.getByRole('button', { name: /العربية|عربي/ }).first().click();
  await p.waitForTimeout(300);

  // ---------- Every dish page ----------
  let opened = 0;
  for (const m of menu.menus) {
    await p.goto(BASE + '#menu', { waitUntil: 'networkidle' });
    await p.getByRole('button', { name: m.name.ar, exact: true }).first().click();
    await p.waitForTimeout(300);
    for (const it of items.filter((i) => m.categoryIds.includes(i.cat))) {
      const slug = it.id.slice(2);
      await p.locator('article', { has: p.locator('h3', { hasText: new RegExp('^' + it.ar.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$') }) }).first().locator('button').first().click();
      const dlg = p.getByRole('dialog');
      await dlg.waitFor({ timeout: 5000 });
      const info = await dlg.evaluate(async (d) => {
        const img = [...d.querySelectorAll('img')].find((i) => i.offsetParent !== null && !i.getAttribute('aria-hidden'));
        if (img && !img.complete) await new Promise((r) => { img.onload = img.onerror = r; setTimeout(r, 8000); });
        const h2 = d.querySelector('h2');
        return { name: h2.innerText.trim(), price: h2.nextElementSibling.innerText.replace(/\s+/g, ' ').trim(), src: img ? img.getAttribute('src') : '', w: img ? img.naturalWidth : 0, h: img ? img.naturalHeight : 0, groups: [...d.querySelectorAll('fieldset legend span:first-child')].map((x) => x.innerText.trim()), text: d.innerText };
      });
      ok(info.name === it.ar, `sheet ${slug}: name "${info.name}"`);
      ok(num(info.price) === it.price, `sheet ${slug}: price "${info.price}" want ${it.price}`);
      ok(info.src === wantFull(slug), `sheet ${slug}: photo src ${info.src}`);
      ok(Math.max(info.w, info.h) >= (slug === 'milkshake-strawberry' ? 890 : 1200), `sheet ${slug}: full photo loaded ${info.w}x${info.h}`); // that one source photo was tiny
      ok(info.text.includes(it.dar.slice(0, 20)), `sheet ${slug}: description shown`);
      const wantGroups = it.mods.map((id) => menu.groups.find((x) => x.id === id).name.ar);
      ok(info.groups.join('|') === wantGroups.join('|'), `sheet ${slug}: add-on groups "${info.groups.join('|')}" want "${wantGroups.join('|')}"`);
      if (opened % 16 === 0) await p.screenshot({ path: path.join(out, `g05-sheet-${slug}.png`) });
      await p.keyboard.press('Escape');
      await dlg.waitFor({ state: 'detached', timeout: 5000 });
      opened++;
    }
  }
  ok(opened === items.length, `all ${items.length} dish pages opened (${opened})`);

  // ---------- Ordering ----------
  await p.goto(BASE + '#menu', { waitUntil: 'networkidle' });
  await p.getByRole('button', { name: 'الأكل', exact: true }).first().click();
  await p.waitForTimeout(300);
  await p.getByRole('button', { name: 'أضف إلى الطلب: برجر لحم كلاسيك' }).click();
  let dlg = p.getByRole('dialog');
  await dlg.getByRole('checkbox', { name: /جبن إضافي/ }).click();
  await dlg.getByRole('checkbox', { name: /حلقات بصل/ }).click();
  { const tx33 = await dlg.getByRole('button', { name: /أضف إلى الطلب/ }).last().innerText(); ok(/(^|\D)33(\D|$)/.test(tx33) && !/\.00/.test(tx33), 'burger 28 + cheese 2 + onion rings 3 = 33 ("' + tx33.replace(/\s+/g, ' ') + '")'); }
  await dlg.getByRole('button', { name: /أضف إلى الطلب/ }).last().click();
  await p.waitForTimeout(400);
  await p.getByRole('button', { name: 'أضف إلى الطلب: سي فود أوف مع الأرز' }).click();
  dlg = p.getByRole('dialog');
  await dlg.getByRole('button', { name: /أضف إلى الطلب/ }).last().click();
  await p.waitForTimeout(300);
  ok(await dlg.count() === 1, 'seafood boil: size must be chosen first');
  await dlg.getByRole('radio', { name: /لأربعة أشخاص/ }).click();
  { const tx240 = await dlg.getByRole('button', { name: /أضف إلى الطلب/ }).last().innerText(); ok(/(^|\D)240(\D|$)/.test(tx240) && !/\.00/.test(tx240), 'seafood boil for four = 170 + 70 = 240 ("' + tx240.replace(/\s+/g, ' ') + '")'); }
  await dlg.getByRole('button', { name: /أضف إلى الطلب/ }).last().click();
  await p.waitForTimeout(400);
  await p.getByRole('button', { name: 'أضف إلى الطلب: روبيان ديناميت' }).click();
  await p.waitForTimeout(500);
  await p.getByRole('button', { name: /عرض الطلب/ }).last().click();
  await p.waitForTimeout(500);
  const drawer = await p.getByRole('dialog').innerText();
  ok(/303\.00/.test(drawer), 'order total 33 + 240 + 30 = 303');
  ok(/14\.43/.test(drawer), 'VAT inside the total shown (14.43)');
  await p.screenshot({ path: path.join(out, 'g06-order.png') });
  await p.keyboard.press('Escape');

  // Search
  await p.getByRole('button', { name: /ابحث/ }).first().click();
  await p.getByRole('searchbox').or(p.getByRole('textbox')).first().fill('ماتشا');
  await p.waitForTimeout(500);
  const hits = await p.getByRole('dialog').innerText();
  ok(['ماتشا لاتيه', 'آيس ماتشا لاتيه', 'ماتشا بماء جوز الهند'].every((n) => hits.includes(n)), 'search finds the matcha drinks');
  await p.screenshot({ path: path.join(out, 'g07-search.png') });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);

  // ---------- the assistant: for every guest, answered from the menu in the page ----------
  await p.getByRole('button', { name: 'اسأل المساعد' }).first().click();
  const bot = p.getByRole('dialog');
  await bot.waitFor();
  await bot.getByRole('button', { name: 'أبغى شي بارد ومنعش' }).click();
  await p.waitForTimeout(2500);
  const coldCards = await bot.getByRole('button', { name: /^أضف إلى الطلب: / }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label').replace('أضف إلى الطلب: ', '')));
  const coldSecs = ['c-iced', 'c-matcha', 'c-shakes', 'c-juices', 'c-mojito', 'c-soft'];
  ok(coldCards.length >= 3 && coldCards.every((n) => { const it = items.find((i) => i.ar === n); return it && coldSecs.includes(it.cat); }), 'assistant: «شي بارد ومنعش» answers with cold drinks (' + coldCards.join('، ') + ')');
  ok(!(await bot.innerText()).includes('[['), 'assistant: no raw markers in the answer');
  await bot.getByRole('textbox', { name: 'سؤالك' }).fill('كم سعر برجر لحم كلاسيك');
  await bot.getByRole('button', { name: 'إرسال' }).click();
  await p.waitForTimeout(2200);
  ok(/سعر برجر لحم كلاسيك 28/.test(await bot.innerText()), 'assistant: tells the price of a dish (28)');
  await bot.getByRole('textbox', { name: 'سؤالك' }).fill('عندي حساسية مكسرات وابي حلا');
  await bot.getByRole('button', { name: 'إرسال' }).click();
  await p.waitForTimeout(2600);
  ok((await bot.innerText()).includes('تأكّد من الموظف'), 'assistant: allergy answers say to confirm with staff');
  await p.screenshot({ path: path.join(out, 'g07b-assistant.png') });
  const before = await p.evaluate(() => document.querySelector('header').innerText);
  await bot.getByRole('button', { name: /^أضف إلى الطلب: / }).first().click();
  await p.waitForTimeout(500);
  await p.keyboard.press('Escape');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(400);
  const after = await p.evaluate(() => document.querySelector('header').innerText);
  ok(before !== after, 'assistant: a suggested dish can be added to the order');
  await ctx.close();

  // ---------- Phone ----------
  const pc = await ctxFor(390, 844);
  const ph = await pc.newPage(); watch(ph, 'phone');
  await ph.goto(BASE + '#table-7', { waitUntil: 'networkidle' });
  await ph.waitForTimeout(3600);
  ok(await ph.getByText('طاولة 7').count() > 0, 'phone: table number from the QR link shown');
  await ph.screenshot({ path: path.join(out, 'g08-phone-welcome.png') });
  await ph.getByRole('button', { name: 'عرض المنيو' }).click();
  await ph.waitForTimeout(600);
  await ph.screenshot({ path: path.join(out, 'g09-phone-home.png'), fullPage: true });
  ok(await ph.getByRole('button', { name: 'اسأل المساعد' }).first().isVisible(), 'phone: assistant button in the header');
  ok(await ph.evaluate(() => document.documentElement.scrollWidth - window.innerWidth) <= 0, 'phone: header with the assistant button does not overflow');
  await ph.getByRole('button', { name: 'اسأل المساعد' }).first().click();
  await ph.getByRole('dialog').getByRole('button', { name: 'اقترح لي ريوق' }).click();
  await ph.waitForTimeout(2500);
  ok(await ph.getByRole('dialog').getByRole('button', { name: /^أضف إلى الطلب: / }).count() >= 3, 'phone: assistant suggests breakfast dishes');
  await ph.screenshot({ path: path.join(out, 'g09b-phone-assistant.png') });
  await ph.keyboard.press('Escape');
  await ph.waitForTimeout(300);
  for (const m of menu.menus) {
    await ph.goto(BASE + '#menu', { waitUntil: 'networkidle' });
    await ph.getByRole('button', { name: m.name.ar, exact: true }).first().click();
    await ph.waitForTimeout(300);
    await scrollAll(ph);
    const secs = await cardsOf(ph);
    const n = secs.reduce((a, s) => a + s.cards.length, 0);
    const want = items.filter((i) => m.categoryIds.includes(i.cat)).length;
    ok(n === want, `phone ${m.name.en}: ${n} cards, want ${want}`);
    ok(secs.every((s) => s.cards.every((c) => c.w === 640 && c.shown === '1')), `phone ${m.name.en}: every photo loaded`);
    const geo = await ph.evaluate(() => { const a = [...document.querySelectorAll('article')].slice(0, 2).map((x) => x.getBoundingClientRect()); return { two: a.length === 2 && Math.abs(a[0].top - a[1].top) < 2, over: document.documentElement.scrollWidth - window.innerWidth, clip: [...document.querySelectorAll('article h3')].filter((h) => h.scrollWidth > h.clientWidth + 1).length }; });
    ok(geo.two, `phone ${m.name.en}: two cards per row`);
    ok(geo.over <= 0, `phone ${m.name.en}: no sideways overflow`);
    ok(geo.clip === 0, `phone ${m.name.en}: no name cut off sideways (${geo.clip})`);
    await ph.evaluate(() => window.scrollTo(0, 0));
    await ph.waitForTimeout(150);
    await ph.screenshot({ path: path.join(out, `g10-phone-${m.id}.png`) });
  }
  await ph.locator('article button').first().click();
  await ph.waitForTimeout(700);
  await ph.screenshot({ path: path.join(out, 'g11-phone-sheet.png') });
  await pc.close();

  // ---------- iPad landscape ----------
  const lc = await ctxFor(1180, 820);
  const l = await lc.newPage(); watch(l, 'ipadL');
  await l.goto(BASE + '#menu', { waitUntil: 'networkidle' });
  await l.getByRole('button', { name: 'الأكل', exact: true }).first().click();
  await l.waitForTimeout(500);
  await l.screenshot({ path: path.join(out, 'g12-ipadL-menu.png') });
  await l.getByRole('button', { name: 'برجر تايجر لحم', exact: true }).click();
  await l.waitForTimeout(800);
  await l.screenshot({ path: path.join(out, 'g13-ipadL-sheet.png') });
  await lc.close();

  console.log('ERRORS', JSON.stringify(errors, null, 1));
  console.log('BAD REQUESTS', JSON.stringify([...new Set(badRequests)].slice(0, 20), null, 1));
  if (errors.length || badRequests.length) fails++;
  console.log(`${passes} checks passed, ${fails} failed`);
  console.log(fails ? 'FAILED' : 'ALL PASSED');
  await b.close();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
