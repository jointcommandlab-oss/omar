// The cashier link where there is no menu server (Claude's page, a plain static host): a clear notice, no errors.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const mock = fs.readFileSync(path.join(__dirname, 'mock-claude.js'), 'utf8');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  for (const [name, base, cloud] of [['Claude page', 'http://127.0.0.1:4180/', true], ['static site', 'http://127.0.0.1:4173/', false]]) {
    const ctx = await b.newContext({ viewport: { width: 1024, height: 768 } });
    if (cloud) await ctx.addInitScript(`window.__mockCfg = ${JSON.stringify({ role: 'viewer' })};\n${mock}`);
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(base + '#cashier', { waitUntil: 'load' });
    await p.getByText('شاشة الكاشير').first().waitFor({ timeout: 10000 });
    ok((await p.getByText('تعمل هذه الشاشة عندما يكون المنيو على سيرفر المطعم').count()) === 1, `${name}: #cashier explains it needs the restaurant's server`);
    ok((await p.getByTestId('cashier-gate').count()) === 0, `${name}: no code is asked for where there is nothing to sign in to`);
    await p.getByRole('link', { name: 'رجوع إلى المنيو' }).click();
    await p.waitForTimeout(800);
    ok((await p.getByText('شاشة الكاشير').count()) === 0, `${name}: "back to the menu" leaves the screen`);
    // A table link with a code, where no server answers: the menu works as before.
    const t = await ctx.newPage();
    t.on('pageerror', (e) => errors.push(e.message));
    await t.goto(base + '#table-4-abcdef', { waitUntil: 'load' });
    await t.waitForTimeout(1500);
    ok((await t.getByText('طاولة 4').count()) > 0 && (await t.getByTestId('welcome-pay').count()) === 0, `${name}: a table link with a code still opens the menu at table 4`);
    ok(errors.length === 0, `${name}: no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
    await ctx.close();
  }
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})();
