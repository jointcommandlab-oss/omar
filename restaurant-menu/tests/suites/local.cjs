const { chromium } = require('playwright');
const path = require('path');
const [out] = process.argv.slice(2);
const URL = 'http://localhost:4173/';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const errors = [];
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 820, height: 1180 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const pin = async (code) => { for (const d of code) await p.getByRole('button', { name: d, exact: true }).click(); };
  await p.goto(URL + '#admin', { waitUntil: 'networkidle' });
  ok(await p.getByText('الرمز الافتراضي: 1234').count() === 1, 'default PIN hint shown');
  await pin('9999');
  await p.waitForTimeout(700);
  ok(await p.getByText('رمز غير صحيح').count() === 1, 'wrong PIN refused');
  await pin('1234');
  await p.waitForTimeout(400);
  ok(await p.getByRole('button', { name: /نشر للزبائن/ }).count() === 0, 'no cloud publish button in local mode');
  ok(await p.getByRole('button', { name: /الذكاء الاصطناعي/ }).count() === 0, 'AI tab hidden without Claude');

  // Theme preset
  await p.getByRole('button', { name: 'الإعدادات', exact: true }).click();
  await p.getByRole('button', { name: /بيج وأبيض/ }).click();
  await p.waitForTimeout(300);
  const brand = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--brand').trim());
  ok(brand === '#8b6a4e', 'theme preset applies the brand colour (' + brand + ')');
  await p.screenshot({ path: path.join(out, 'l01-settings-theme.png') });
  await p.getByRole('button', { name: /عنابي وبيج/ }).click();

  // Change PIN
  const pinField = p.getByText('رمز جديد (4 أرقام أو أكثر)').locator('..').locator('input');
  await pinField.fill('2468');
  await p.getByRole('button', { name: 'تغيير', exact: true }).click();
  await p.waitForTimeout(300);
  ok(await p.evaluate(() => localStorage.getItem('offcafe.pin')) === '2468', 'PIN stored on this device only');

  // New dish
  await p.getByRole('button', { name: /الأصناف/ }).first().click();
  await p.getByRole('button', { name: 'إضافة صنف' }).click();
  await p.waitForTimeout(300);
  const dlg = p.getByRole('dialog');
  const nameInputs = dlg.getByText('اسم الطبق').locator('..').locator('input');
  await nameInputs.nth(0).fill('كرك زعفران مثلّج');
  await nameInputs.nth(1).fill('Iced saffron karak');
  await dlg.getByText('السعر', { exact: true }).locator('..').locator('input').fill('14');
  await dlg.getByText('القسم', { exact: true }).locator('..').locator('select').selectOption({ label: 'القهوة الباردة' }).catch(async () => {
    const opts = await dlg.getByText('القسم', { exact: true }).locator('..').locator('select option').allInnerTexts();
    console.log('options', opts.join('|'));
  });
  await dlg.getByRole('button', { name: 'حفظ' }).first().click();
  await p.waitForTimeout(900);
  ok(await p.getByText('كرك زعفران مثلّج').count() > 0, 'new dish listed in admin');

  // Reload: still there, PIN now 2468
  await p.goto(URL + '#admin', { waitUntil: 'networkidle' });
  await p.reload({ waitUntil: 'networkidle' });
  await p.evaluate(() => sessionStorage.clear());
  await p.reload({ waitUntil: 'networkidle' });
  ok(await p.getByText('الرمز الافتراضي').count() === 0, 'default PIN hint gone after change');
  await pin('2468');
  await p.waitForTimeout(400);
  ok(await p.getByText('كرك زعفران مثلّج').count() > 0, 'new dish kept after reload');

  // Guest sees it
  await p.goto(URL + '#menu', { waitUntil: 'networkidle' });
  await p.getByRole('button', { name: 'المشروبات', exact: true }).click();
  await p.waitForTimeout(400);
  await p.getByRole('button', { name: 'القهوة الباردة' }).first().click();
  await p.waitForTimeout(600);
  ok(await p.getByText('كرك زعفران مثلّج').count() > 0, 'guest menu shows the new dish');
  const newCard = p.locator('article', { hasText: 'كرك زعفران مثلّج' }).first();
  ok(/(^|\D)14(\D|$)/.test(await newCard.innerText()), 'new dish shows its price under the photo');

  // Owner changes a price and the welcome line: guests see both
  await p.goto(URL + '#admin', { waitUntil: 'networkidle' });
  await p.waitForTimeout(300);
  if (await p.getByRole('button', { name: '2', exact: true }).count()) await pin('2468');
  await p.waitForTimeout(300);
  await p.getByRole('button', { name: /الأصناف/ }).first().click();
  const row = p.locator('li', { hasText: 'برجر لحم كلاسيك' }).first();
  await row.getByRole('button', { name: 'تعديل' }).click();
  await p.waitForTimeout(300);
  await p.getByRole('dialog').getByText('السعر', { exact: true }).locator('..').locator('input').fill('31');
  await p.getByRole('dialog').getByRole('button', { name: 'حفظ' }).first().click();
  await p.waitForTimeout(900);
  await p.getByRole('button', { name: 'الإعدادات', exact: true }).click();
  const greet = p.getByText('عبارة الترحيب', { exact: false }).locator('..').locator('input').first();
  await greet.fill('حيّاك الله في أوف كافيه');
  await p.waitForTimeout(900);
  await p.goto(URL + '#menu', { waitUntil: 'networkidle' });
  await p.getByRole('button', { name: 'الأكل', exact: true }).click();
  await p.waitForTimeout(500);
  const burger = p.locator('article', { hasText: 'برجر لحم كلاسيك' }).first();
  ok(/(^|\D)31(\D|$)/.test(await burger.innerText()), 'guest card shows the price the owner just set (31)');
  await p.evaluate(() => sessionStorage.clear());
  await p.goto(URL, { waitUntil: 'networkidle' });
  await p.waitForTimeout(600);
  ok((await p.getByTestId('greeting').getAttribute('aria-label')) === 'حيّاك الله في أوف كافيه', 'welcome line follows the owner\'s setting');
  await p.screenshot({ path: path.join(out, 'l02b-greeting-edited.png') });
  await p.screenshot({ path: path.join(out, 'l02-guest-new-dish.png') });

  // QR tab
  await p.goto(URL + '#admin', { waitUntil: 'networkidle' });
  await pin('2468'); // the session was cleared above to see the welcome again
  await p.waitForTimeout(400);
  await p.getByRole('button', { name: 'رموز QR' }).click();
  await p.waitForTimeout(500);
  ok(await p.locator('svg, img, canvas').count() > 3, 'QR codes render');
  await p.screenshot({ path: path.join(out, 'l03-qr.png') });

  console.log('ERRORS', JSON.stringify(errors, null, 1));
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
