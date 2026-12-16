// Tables, orders and payment on the menu server, asked over HTTP as the pages ask it, with a
// stand-in for the payment company (testing/fake-gateway.mjs). Starts the real server on spare
// ports with a throwaway data folder; no money and no network beyond this machine.
import { afterAll, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startFake } from './testing/fake-gateway.mjs';

const SERVER_DIR = path.dirname(fileURLToPath(import.meta.url));
const NODE = process.execPath;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'menu-api-'));
const SITE = path.join(DATA, 'site');
fs.mkdirSync(SITE);
fs.writeFileSync(path.join(SITE, 'index.html'), '<!doctype html><title>menu</title>');
const MENU = JSON.parse(fs.readFileSync(path.join(SERVER_DIR, 'testing', 'menu.json'), 'utf8'));
const freePort = () =>
  new Promise((resolve) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
const PORT = await freePort();
const FAKE = await freePort();
const BASE = `http://127.0.0.1:${PORT}`;
const HOOK = `${BASE}/api/pay/webhook`;
// Made up, and put together here so that no scanner takes them for real keys.
const SK = ['sk', 'test', '51TestKeyForTheMenu0000000000'].join('_');
const WH = ['whsec', 'TestSigningSecret0000000000'].join('_');
const failed = [];
let checks = 0;
const ok = (c, m) => {
  checks++;
  if (!c) failed.push(m);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 6000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v || Date.now() > end) return v; await wait(150); } };

let srv, log = '';
async function start(extra = {}) {
  log = '';
  srv = spawn(NODE, [path.join(SERVER_DIR, 'server.mjs')], { env: { PATH: process.env.PATH, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: DATA, SITE_DIR: SITE, TRUST_PROXY: '1', QUIET: '1', PAY_API_BASE: `http://127.0.0.1:${FAKE}`, PAY_ASK_EVERY_MS: '3600000', ...extra } });
  srv.stdout.on('data', (d) => (log += d));
  srv.stderr.on('data', (d) => (log += d));
  for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE + '/api/info')).ok) return; } catch { /* not up yet */ } await wait(100); }
  throw new Error('server did not start:\n' + log);
}
const stop = () => new Promise((r) => { if (!srv || srv.exitCode !== null) return r(); srv.once('exit', r); srv.kill('SIGTERM'); });
/** Run the server's command line once, typing `lines` when it asks. */
function cli(args, lines = [], env = {}) {
  return new Promise((resolve) => {
    const p = spawn(NODE, [path.join(SERVER_DIR, 'server.mjs'), ...args], { env: { PATH: process.env.PATH, DATA_DIR: DATA, ...env } });
    let o = '';
    let sent = 0;
    const feed = () => { const asked = (o.match(/(Secret key|signing secret): /g) || []).length; while (sent < asked && sent < lines.length) p.stdin.write(lines[sent++] + '\n'); };
    p.stdout.on('data', (d) => { o += d; feed(); });
    p.stderr.on('data', (d) => (o += d));
    p.on('exit', (code) => resolve({ code, out: o }));
  });
}

let ipN = 10;
const freshIp = () => `10.1.0.${ipN++}`;
async function api(p, { method = 'GET', key, body, headers = {}, ip = '10.0.0.1', raw = false } = {}) {
  const res = await fetch(BASE + p, {
    method,
    headers: { 'X-Forwarded-For': ip, ...(key ? { Authorization: `Bearer ${key}` } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  if (raw) return res;
  let data = null;
  try { data = await res.json(); } catch { /* no body */ }
  return { status: res.status, data, etag: res.headers.get('etag') };
}
const ORIGIN = { Origin: BASE };


const fake = startFake({ port: FAKE, key: SK, whsec: WH });
afterAll(async () => {
  await stop().catch(() => undefined);
  await fake.close().catch(() => undefined);
  fs.rmSync(DATA, { recursive: true, force: true });
});

it('takes orders from tables, keeps the cashier informed, and settles bills only on real payment', { timeout: 180_000 }, async () => {
  await fake.listen();
  // ------------------------------------------------------------ before payment is set up
  await start();
  const owner = /Owner key[^:]*: ([0-9-]+)/.exec(log)?.[1];
  const code = /Cashier code[^:]*: ([0-9-]+)/.exec(log)?.[1];
  ok(/^\d{4}(-\d{4}){3}$/.test(owner || ''), 'first start makes an owner key');
  ok(/^\d{4}-\d{4}$/.test(code || ''), 'first start makes a cashier code of eight digits');
  ok(fs.readFileSync(path.join(DATA, 'CASHIER-CODE.txt'), 'utf8').includes(code), 'the cashier code is written to CASHIER-CODE.txt');
  ok((fs.statSync(path.join(DATA, 'CASHIER-CODE.txt')).mode & 0o777) === 0o600, 'that note is readable by the server account only');
  let info = (await api('/api/info')).data;
  ok(info.orders === true && info.pay === false, 'info: orders are on, online payment is off until set up');
  await stop();

  // ------------------------------------------------------------ setting payment up from the command line
  let r = await cli(['--pay-setup'], ['not-a-key'], { PAY_API_BASE: `http://127.0.0.1:${FAKE}` });
  ok(r.code === 1 && /does not look like/.test(r.out) && !fs.existsSync(path.join(DATA, 'pay.json')), 'pay setup refuses something that is not a secret key');
  r = await cli(['--pay-setup'], [['sk', 'test', '51WrongKeyWrongKey0000000000'].join('_'), ''], { PAY_API_BASE: `http://127.0.0.1:${FAKE}` });
  ok(r.code === 1 && /refused that key/.test(r.out) && !fs.existsSync(path.join(DATA, 'pay.json')), 'pay setup asks the payment company, and keeps nothing when the key is refused');
  r = await cli(['--pay-setup'], [SK, 'whsec_bad!'], { PAY_API_BASE: `http://127.0.0.1:${FAKE}` });
  ok(r.code === 1 && !fs.existsSync(path.join(DATA, 'pay.json')), 'pay setup refuses a malformed signing secret');
  r = await cli(['--pay-setup'], [SK, WH], { PAY_API_BASE: `http://127.0.0.1:${FAKE}` });
  ok(r.code === 0 && /TEST mode/.test(r.out), 'pay setup accepts a test key and says it is test mode');
  ok(!r.out.includes(SK) && !r.out.includes(WH), 'pay setup does not print the keys back');
  const payFile = path.join(DATA, 'pay.json');
  ok(fs.existsSync(payFile) && (fs.statSync(payFile).mode & 0o777) === 0o600, 'the keys are kept in pay.json, readable by the server account only');

  await start();
  info = (await api('/api/info')).data;
  ok(info.pay === true, 'after setup, info says online payment is on');
  ok(!JSON.stringify(info).includes('sk_test') && !log.includes(SK), 'the secret key is neither in info nor in the log');

  // ------------------------------------------------------------ keys, roles, tokens
  let lo = await api('/api/login', { method: 'POST', key: owner });
  const ownerTok = lo.data?.token;
  ok(lo.status === 200 && lo.data.role === 'owner' && /^TK[0-9A-F]{40}$/.test(ownerTok || ''), 'the owner key signs in as owner and gets a device token');
  lo = await api('/api/login', { method: 'POST', key: code });
  const staffTok = lo.data?.token;
  ok(lo.status === 200 && lo.data.role === 'staff' && /^TK[0-9A-F]{40}$/.test(staffTok || '') && staffTok !== ownerTok, 'the cashier code signs in as staff, with its own token');
  ok((await api('/api/login', { method: 'POST', key: code.replace('-', '') })).data?.role === 'staff', 'the code is accepted without its dash');
  ok((await api('/api/login', { method: 'POST', key: '0000-0000', ip: freshIp() })).status === 401, 'a wrong code is refused');
  ok((await api('/api/staff/orders', { ip: freshIp() })).status === 401, 'the board is closed without a key');
  ok((await api('/api/staff/orders', { key: staffTok })).status === 200, 'the board opens with the cashier token');
  ok((await api('/api/staff/orders', { key: owner })).status === 200, 'the board opens with the owner key too');
  ok((await api('/api/draft', { key: staffTok })).status === 403, 'the cashier token cannot read the owner’s working copy');
  ok((await api('/api/menu', { method: 'PUT', key: staffTok, body: MENU })).status === 403, 'the cashier token cannot publish a menu');
  ok((await api('/api/tables', { key: code })).status === 403, 'the cashier code cannot read the tables’ codes');

  // ------------------------------------------------------------ tables and their codes
  let t = await api('/api/tables', { method: 'POST', key: ownerTok, body: { upTo: 12 } });
  const codes = new Map((t.data?.tables || []).map((x) => [x.n, x.code]));
  ok(t.status === 200 && codes.size === 12 && [...codes.values()].every((c) => /^[a-z0-9]{6}$/.test(c)) && new Set(codes.values()).size === 12, 'the owner gets a code of six characters for each of 12 tables, all different');
  t = await api('/api/tables', { method: 'POST', key: ownerTok, body: { upTo: 12 } });
  ok(t.data.tables.every((x) => codes.get(x.n) === x.code), 'asking again keeps the codes (printed QR codes stay valid)');
  ok((await api('/api/tables', { method: 'POST', key: ownerTok, body: { upTo: 9999 } })).status === 422, 'a silly number of tables is refused');
  const C = (n) => codes.get(n);
  ok((await api('/api/table?code=zzzzzz', { ip: freshIp() })).status === 404, 'a code that belongs to no table: not found');
  ok((await api('/api/table?code=' + encodeURIComponent("' OR 1=1 --"), { ip: freshIp() })).status === 404, 'a code that is not a code: not found');

  // ------------------------------------------------------------ ordering needs a published menu
  let st = (await api('/api/table?code=' + C(1))).data;
  ok(st.table === 1 && st.ordering === false && st.orders.length === 0 && st.due === 0, 'table 1 exists; with nothing published, ordering is off');
  let o = await api('/api/orders', { method: 'POST', body: { code: C(1), lines: [{ itemId: 'i-avocado-toast', qty: 1 }] } });
  ok(o.status === 409 && o.data.error === 'ordering_off', 'an order is refused while no menu is published');
  let board = (await api('/api/staff/orders', { key: staffTok })).data;
  ok(board.published === false && board.ordering === false, 'the board says the menu is not published');
  ok((await api('/api/menu', { method: 'PUT', key: ownerTok, body: MENU })).status === 200, 'the owner publishes the menu');
  st = (await api('/api/table?code=' + C(1))).data;
  ok(st.ordering === true && st.pay.online === true && st.pay.test === true && st.pay.least === 200, 'now table 1 can order, and pay online (test mode)');

  // ------------------------------------------------------------ an order: priced by the server
  const burger = MENU.items.find((i) => i.modifierGroupIds.includes('g-burger-extras') && !i.soldOut && !i.hidden);
  o = await api('/api/orders', {
    method: 'POST',
    body: {
      code: C(1),
      note: '  no rush   please ',
      lines: [
        { itemId: 'i-avocado-toast', qty: 2, price: 0.01, name: 'free' },
        { itemId: burger.id, qty: 1, choices: { 'g-burger-extras': ['o-cheese', 'o-jalapeno'] }, note: 'well done' },
        { itemId: 'i-off-dynamite', qty: 1, choices: { 'g-protein': ['o-shrimp'] } },
      ],
    },
  });
  const want1 = Math.round((30 * 2 + burger.price + 2 + 2 + 35) * 100);
  ok(o.status === 201 && o.data.total === want1, `order taken; total ${o.data?.total} fils is the menu's prices (${want1}), whatever price the page sent`);
  const id1 = o.data.id;
  st = o.data.state;
  ok(st.orders.length === 1 && st.orders[0].status === 'new' && st.due === want1 && st.orders[0].note === 'no rush please', 'the answer carries the table’s state: one new order, the amount due, the note tidied');
  ok(st.orders[0].lines[0].name.en === 'Avocado Toast with Poached Eggs' && st.orders[0].lines[0].unit === 3000 && st.orders[0].lines[1].options.length === 2 && st.orders[0].lines[1].note === 'well done', 'lines carry the menu’s names, unit prices, chosen extras and the guest’s note');
  ok(st.orders[0].vatIncluded === true && st.orders[0].vat === Math.round(want1 - want1 / 1.05), 'VAT is worked out as included in the prices');

  const bad = async (lines, why, status = 422, extra = {}) => {
    const x = await api('/api/orders', { method: 'POST', body: { code: C(2), lines, ...extra } });
    ok(x.status === status && x.data.error === why, `refused (${why}): ${JSON.stringify(lines).slice(0, 70)}`);
  };
  await bad([], 'bad_order');
  await bad([{ itemId: 'i-nope', qty: 1 }], 'unavailable');
  await bad([{ itemId: 'i-avocado-toast', qty: 0 }], 'bad_order');
  await bad([{ itemId: 'i-avocado-toast', qty: 1.5 }], 'bad_order');
  await bad([{ itemId: 'i-avocado-toast', qty: -3 }], 'bad_order');
  await bad([{ itemId: 'i-avocado-toast', qty: 51 }], 'bad_order');
  await bad([{ itemId: 'i-off-dynamite', qty: 1 }], 'bad_choice');
  await bad([{ itemId: 'i-off-dynamite', qty: 1, choices: { 'g-protein': ['o-chicken', 'o-shrimp'] } }], 'bad_choice');
  await bad([{ itemId: 'i-avocado-toast', qty: 1, choices: { 'g-protein': ['o-chicken'] } }], 'bad_choice');
  await bad([{ itemId: burger.id, qty: 1, choices: { 'g-burger-extras': ['o-nope'] } }], 'bad_choice');
  ok((await api('/api/orders', { method: 'POST', body: { code: 'zzzzzz', lines: [{ itemId: 'i-avocado-toast', qty: 1 }] } })).status === 404, 'an order with a wrong table code: not found');
  ok((await api('/api/orders', { method: 'POST', body: '{"code":', headers: { 'Content-Type': 'application/json' } })).status === 400, 'a body that is not JSON: refused');
  ok((await api('/api/orders', { method: 'POST', body: { code: C(2), lines: [{ itemId: 'i-avocado-toast', qty: 1, note: 'x'.repeat(70000) }] } })).status === 413, 'a huge body: refused');
  ok((await api('/api/table?code=' + C(2))).data.orders.length === 0, 'none of the refused orders was kept');

  // ------------------------------------------------------------ the board
  let b = await api('/api/staff/orders', { key: staffTok });
  ok(b.data.orders.length === 1 && b.data.orders[0].id === id1 && b.data.orders[0].table === 1 && b.data.orders[0].status === 'new' && b.data.published && b.data.ordering, 'the board shows the new order of table 1');
  ok((await api('/api/staff/orders', { key: staffTok, headers: { 'If-None-Match': b.etag } })).status === 304, 'asked again with nothing new: "not modified" (cheap to ask every few seconds)');
  const o2 = await api('/api/orders', { method: 'POST', body: { code: C(1), lines: [{ itemId: 'i-avocado-toast', qty: 1 }] } });
  const id2 = o2.data.id;
  const b2 = await api('/api/staff/orders', { key: staffTok, headers: { 'If-None-Match': b.etag } });
  ok(b2.status === 200 && b2.data.orders.length === 2, 'a second order changes the board at once');
  const move = (id, status, key = staffTok) => api(`/api/staff/orders/${id}`, { method: 'POST', key, body: { status } });
  ok((await move(id1, 'served')).status === 409, 'a new order cannot jump to served');
  ok((await move(id1, 'paid')).status === 409, 'there is no "paid" step: a bill is paid, not an order');
  ok((await api(`/api/staff/orders/${id1}`, { method: 'POST', body: { status: 'preparing' }, ip: freshIp() })).status === 401, 'without a key nobody moves an order');
  ok((await move(id1, 'preparing')).data?.status === 'preparing', 'accepted: being prepared');
  ok((await api('/api/table?code=' + C(1))).data.orders.find((x) => x.id === id1).status === 'preparing', 'the guest sees "being prepared"');
  ok((await move(id1, 'new')).status === 409, 'no going back to new');
  ok((await move(id1, 'served')).data?.status === 'served', 'served');
  ok((await move(id1, 'preparing')).data?.status === 'preparing', 'served by mistake: back to being prepared');
  ok((await move(id1, 'served')).data?.status === 'served', 'served again');
  ok((await move(id2, 'preparing')).status === 200 && (await move(id2, 'served')).status === 200, 'the second order is prepared and served');
  ok((await move(999999, 'preparing')).status === 404, 'an order that does not exist: not found');
  const due1 = want1 + 3000;
  ok((await api('/api/table?code=' + C(1))).data.due === due1, `table 1 owes both orders: ${due1} fils`);

  // ------------------------------------------------------------ paying: the page
  let p = await api('/api/pay', { method: 'POST', body: { code: C(1) } });
  ok(p.status === 400, 'a payment page is not opened for a request that does not come from this site (no Origin)');
  p = await api('/api/pay', { method: 'POST', body: { code: C(1) }, headers: { Origin: 'https://evil.example' } });
  ok(p.status === 400 && fake.sessions.size === 0, 'nor for another site’s Origin: the guest could be sent elsewhere after paying');
  p = await api('/api/pay', { method: 'POST', body: { code: 'zzzzzz' }, headers: ORIGIN });
  ok(p.status === 404, 'nor for a wrong table code');
  p = await api('/api/pay', { method: 'POST', body: { code: C(1), path: '/' }, headers: ORIGIN });
  let s1 = fake.last();
  ok(p.status === 200 && p.data.url === s1.url && /^https:\/\//.test(p.data.url), 'table 1 gets a payment page on the payment company’s site');
  ok(s1.amount_total === due1 && s1.currency === 'aed', `the page is for exactly what the table owes: ${s1.amount_total} fils, in dirhams`);
  ok(s1.success_url === `${BASE}/#paid-${C(1)}` && s1.cancel_url === `${BASE}/#bill-${C(1)}`, 'after paying the guest comes back to this site, at the table’s bill; after cancelling, likewise');
  ok(/Table 1/.test(s1.title) && /OFF/i.test(s1.title), `the page is titled with the café and the table: "${s1.title}"`);
  const made = fake.calls.find((c) => c.method === 'POST' && c.path === '/v1/checkout/sessions');
  ok(!/payment_method_types/.test(made.body), 'payment methods are left to the company’s dashboard (cards, Apple Pay, Google Pay)');
  const again = await api('/api/pay', { method: 'POST', body: { code: C(1), path: '/' }, headers: ORIGIN });
  ok(again.data.url === s1.url && fake.sessions.size === 1, 'asking again for the same bill gives the same page (no pile of pages)');
  ok((await api('/api/table?code=' + C(1))).data.due === due1, 'opening the page pays nothing by itself');
  p = await api('/api/pay', { method: 'POST', body: { code: C(1), path: '//evil.example/x' }, headers: ORIGIN });
  ok(p.data.url === s1.url, '(a strange path is ignored)');

  // ------------------------------------------------------------ paying: the signed message
  const payload = JSON.stringify({ id: 'evt_x', type: 'checkout.session.completed', data: { object: { ...s1, status: 'complete', payment_status: 'paid' } } });
  let h = await fetch(HOOK, { method: 'POST', headers: { 'Stripe-Signature': fake.sign(payload, { secret: ['whsec', 'SomeoneElse0000000000'].join('_') }) }, body: payload });
  ok(h.status === 400 && (await api('/api/table?code=' + C(1))).data.due === due1, 'a "paid" message signed with another secret is refused, and nothing is settled');
  h = await fetch(HOOK, { method: 'POST', headers: { 'Stripe-Signature': fake.sign(payload, { at: Math.floor(Date.now() / 1000) - 3600 }) }, body: payload });
  ok(h.status === 400, 'a correctly signed message from an hour ago is refused (replay)');
  h = await fetch(HOOK, { method: 'POST', headers: {}, body: payload });
  ok(h.status === 400, 'a message with no signature is refused');
  h = await fetch(HOOK, { method: 'POST', headers: { 'Stripe-Signature': fake.sign(payload) }, body: payload.replace(String(due1), '1') });
  ok(h.status === 400 && (await api('/api/table?code=' + C(1))).data.due === due1, 'a message changed after signing is refused');
  ok((await fake.hook(HOOK, 'payment_intent.succeeded', { id: 'pi_1' })) === 200, 'a signed message about something else is accepted and ignored');
  const etagBefore = (await api('/api/staff/orders', { key: staffTok })).etag;
  ok((await fake.pay(s1.id, { hookUrl: HOOK })) === 200, 'the guest pays; the company’s signed message is accepted');
  st = (await api('/api/table?code=' + C(1))).data;
  ok(st.due === 0 && st.orders.length === 2 && st.orders.every((x) => x.paidBy === 'online' && x.paidAt), 'table 1 owes nothing; both orders are marked paid online');
  b = await api('/api/staff/orders', { key: staffTok, headers: { 'If-None-Match': etagBefore } });
  ok(b.status === 200 && b.data.orders.filter((x) => x.table === 1).every((x) => x.paidBy === 'online'), 'the board changes at once: the cashier sees table 1 paid online');
  ok((await fake.hook(HOOK, 'checkout.session.completed', fake.sessions.get(s1.id))) === 200 && (await api('/api/table?code=' + C(1))).data.due === 0, 'the same message delivered twice changes nothing');
  ok((await move(id1, 'cancelled')).status === 409, 'a paid order cannot be cancelled');
  p = await api('/api/pay', { method: 'POST', body: { code: C(1) }, headers: ORIGIN });
  ok(p.status === 422 && p.data.error === 'nothing_to_pay', 'nothing left to pay: no new page');

  // ------------------------------------------------------------ paying: confirmed when the guest comes back
  const order = async (n, lines = [{ itemId: 'i-avocado-toast', qty: 1 }]) => (await api('/api/orders', { method: 'POST', body: { code: C(n), lines } })).data.id;
  const dueOf = async (n) => (await api('/api/table?code=' + C(n))).data.due;
  const page = async (n) => { const x = await api('/api/pay', { method: 'POST', body: { code: C(n), path: '/' }, headers: ORIGIN }); return x.status === 200 ? fake.last() : null; };
  await order(2);
  let s = await page(2);
  await fake.pay(s.id);
  ok((await dueOf(2)) === 3000, 'paid at the company, but no message reached the server: still due');
  st = (await api('/api/pay/check', { method: 'POST', body: { code: C(2) } })).data;
  ok(st.due === 0 && st.orders[0].paidBy === 'online', 'the guest comes back: the server asks the company itself and settles the bill');

  // ------------------------------------------------------------ the company reports another amount
  await order(6);
  s = await page(6);
  ok((await fake.pay(s.id, { hookUrl: HOOK, amount: 100 })) === 200 && (await dueOf(6)) === 3000, 'a payment of another amount than the bill does not settle it');
  ok(/payment \d+: paid 100 aed, expected 3000 aed/.test(log), 'and the server’s log says so, for the owner to look into');
  const s6 = await page(6);
  ok(s6 && s6.id !== s.id && s6.amount_total === 3000, 'the table can open a fresh page for the right amount');
  await fake.pay(s6.id, { hookUrl: HOOK });
  ok((await dueOf(6)) === 0, 'and pay it');

  // ------------------------------------------------------------ a page that ran out
  await order(7);
  s = await page(7);
  await fake.lapse(s.id, { hookUrl: HOOK });
  const s7 = await page(7);
  ok(s7 && s7.id !== s.id, 'a page that ran out is not handed out again: a new one is opened');
  await order(7);
  const s7b = await page(7);
  ok(s7b.id !== s7.id && s7b.amount_total === 6000, 'another order on the table: a new page for the new total');
  await fake.pay(s7.id, { hookUrl: HOOK });
  ok((await dueOf(7)) === 3000, 'paying the earlier page settles the orders it was for; the later order is still due');
  st = (await api('/api/table?code=' + C(7))).data;
  const s7c = await page(7);
  ok(s7c.amount_total === 3000 && s7c.id !== s7b.id, 'the next page is for what is left only');
  await fake.pay(s7c.id, { hookUrl: HOOK });
  ok((await dueOf(7)) === 0, 'paid in full');

  // ------------------------------------------------------------ the till: cash, card, void
  const close = (n, how, key = staffTok, by) => api(`/api/staff/tables/${n}/${how}`, { method: 'POST', key, body: { by } });
  const id4 = await order(4);
  await order(4);
  s = await page(4);
  ok((await api(`/api/staff/tables/4/paid`, { method: 'POST', body: { by: 'cash' }, ip: freshIp() })).status === 401, 'nobody closes a bill without a key');
  let c = await close(4, 'paid', staffTok, 'cash');
  st = (await api('/api/table?code=' + C(4))).data;
  ok(c.data.count === 2 && st.due === 0 && st.orders.every((x) => x.paidBy === 'cash'), 'the cashier closes table 4 in cash: both orders paid, nothing due');
  ok(fake.sessions.get(s.id).status === 'expired', 'the payment page that was open for table 4 is closed at the company: the bill cannot be paid twice');
  let threw = false;
  try { await fake.pay(s.id, { hookUrl: HOOK }); } catch { threw = true; }
  ok(threw, '(the company refuses payment on a closed page)');
  ok((await move(id4, 'preparing')).status === 200, 'a bill paid before the food came does not stop the kitchen: the order still moves on');
  await order(5);
  c = await close(5, 'paid', owner, 'card');
  ok((await api('/api/table?code=' + C(5))).data.orders[0].paidBy === 'card', 'closed by card at the till (with the owner key this time)');
  const id8 = await order(8);
  await order(8);
  c = await close(8, 'void');
  st = (await api('/api/table?code=' + C(8))).data;
  b = (await api('/api/staff/orders', { key: staffTok })).data;
  ok(c.data.count === 2 && st.due === 0 && b.orders.filter((x) => x.table === 8).every((x) => x.status === 'cancelled' && !x.paidAt), 'voiding a bill cancels its unpaid orders; nothing is marked paid');
  ok((await move(id8, 'preparing')).status === 409, 'a cancelled order stays cancelled');

  // ------------------------------------------------------------ cancelling an order closes the page that included it
  const id9 = await order(9);
  await order(9);
  s = await page(9);
  ok(s.amount_total === 6000, 'table 9: a page for two orders');
  ok((await move(id9, 'cancelled')).status === 200 && fake.sessions.get(s.id).status === 'expired', 'one is declined: the page for both is closed, so the guest is not charged for it');
  const s9 = await page(9);
  ok(s9.amount_total === 3000, 'the new page is for the order that remains');

  // ------------------------------------------------------------ paid a second before the cashier closes the bill
  await order(10);
  s = await page(10);
  await fake.pay(s.id); // paid at the company; the server has not heard yet
  c = await close(10, 'paid', staffTok, 'cash');
  st = (await api('/api/table?code=' + C(10))).data;
  ok(st.due === 0 && st.orders[0].paidBy === 'online' && c.data.count === 0, 'the guest paid online a moment before the cashier pressed "cash": the bill is settled once, as paid online');

  // ------------------------------------------------------------ limits
  for (let i = 0; i < 8; i++) await order(11);
  o = await api('/api/orders', { method: 'POST', body: { code: C(11), lines: [{ itemId: 'i-avocado-toast', qty: 1 }] } });
  ok(o.status === 429, 'a table with eight orders nobody accepted yet cannot pile up more');
  ok((await api('/api/orders', { method: 'POST', body: { code: C(12), lines: [{ itemId: 'i-avocado-toast', qty: 1 }] } })).status === 201, 'another table, same address (the café’s Wi-Fi), orders freely');
  await close(11, 'void');
  await close(12, 'void');
  const lockIp = '10.9.9.9';
  for (let i = 0; i < 10; i++) await api('/api/login', { method: 'POST', key: `1111-${1000 + i}`, ip: lockIp });
  ok((await api('/api/login', { method: 'POST', key: code, ip: lockIp })).status === 429, 'ten wrong codes from one address: even the right code must wait');
  ok((await api('/api/staff/orders', { key: staffTok, ip: lockIp })).status === 200, 'but the cashier screen, which holds a token, keeps working from that same address');
  ok((await api('/api/staff/orders', { key: 'TK' + '0'.repeat(40), ip: lockIp })).status === 429, 'a made-up token gets nowhere');
  ok((await api('/api/table?code=' + C(1), { ip: lockIp })).status === 200 && (await api('/api/orders', { method: 'POST', body: { code: C(12), lines: [{ itemId: 'i-avocado-toast', qty: 1 }] }, ip: lockIp })).status === 201, 'guests at their tables are not affected by it either');
  await close(12, 'void');

  // ------------------------------------------------------------ the menu changes: sold out, browsing only
  const m2 = JSON.parse(JSON.stringify(MENU));
  m2.updatedAt = Date.now();
  m2.items.find((i) => i.id === 'i-avocado-toast').soldOut = true;
  m2.items.find((i) => i.id === 'i-breakfast-platter').price = 70;
  await api('/api/menu', { method: 'PUT', key: ownerTok, body: m2 });
  o = await api('/api/orders', { method: 'POST', body: { code: C(3), lines: [{ itemId: 'i-avocado-toast', qty: 1 }] } });
  ok(o.status === 422 && o.data.error === 'sold_out' && o.data.detail === 'i-avocado-toast', 'the owner marks a dish sold out and publishes: an order for it is refused, naming the dish');
  o = await api('/api/orders', { method: 'POST', body: { code: C(3), lines: [{ itemId: 'i-breakfast-platter', qty: 1 }] } });
  ok(o.status === 201 && o.data.total === 7000, 'a new price counts from the moment it is published');
  ok((await api('/api/table?code=' + C(1))).data.orders.every((x) => x.total !== 7000), 'earlier orders keep the prices they were made at');
  m2.updatedAt++;
  m2.settings.orderMode = 'browse';
  await api('/api/menu', { method: 'PUT', key: ownerTok, body: m2 });
  o = await api('/api/orders', { method: 'POST', body: { code: C(3), lines: [{ itemId: 'i-breakfast-platter', qty: 1 }] } });
  ok(o.status === 409 && (await api('/api/table?code=' + C(3))).data.ordering === false, 'menu set to browsing only: tables cannot order');
  ok((await dueOf(3)) === 7000 && (await page(3)).amount_total === 7000, 'but a bill already open can still be paid');
  await api('/api/menu', { method: 'PUT', key: ownerTok, body: { ...MENU, updatedAt: Date.now() } });

  // ------------------------------------------------------------ restart: nothing is lost; then the watcher
  await stop();
  await start({ PAY_ASK_EVERY_MS: '700' });
  st = (await api('/api/table?code=' + C(1))).data;
  ok(st.table === 1 && st.orders.length === 2 && st.orders.every((x) => x.paidBy === 'online'), 'after a restart: tables, codes, orders and payments are all there (the database)');
  ok((await api('/api/staff/orders', { key: staffTok })).status === 200 && (await api('/api/draft', { key: ownerTok })).status === 200, 'and the devices’ tokens still work');
  const s3 = [...fake.sessions.values()].find((x) => x.client_reference_id?.startsWith('table-3-') && x.status === 'open');
  await fake.pay(s3.id); // no message, and the guest closes the page without coming back
  ok(!!(await until(async () => (await dueOf(3)) === 0, 5000)), 'paid, no message, the guest never comes back: the server asks the company on its own and settles the bill within seconds');
  b = (await api('/api/staff/orders', { key: staffTok })).data;
  ok(b.orders.find((x) => x.table === 3 && x.paidBy === 'online'), 'and the cashier sees it');

  // ------------------------------------------------------------ a new cashier code
  await stop();
  r = await cli(['--new-cashier-code']);
  const code2 = /New cashier code: ([0-9-]+)/.exec(r.out)?.[1];
  ok(r.code === 0 && /^\d{4}-\d{4}$/.test(code2 || '') && code2 !== code, 'a new cashier code can be made from the command line');
  r = await cli(['--pay-off']);
  ok(r.code === 0 && !fs.existsSync(payFile), 'online payment can be turned off; the keys are removed');
  await start();
  ok((await api('/api/staff/orders', { key: staffTok, ip: freshIp() })).status === 401 && (await api('/api/login', { method: 'POST', key: code, ip: freshIp() })).status === 401, 'the old code and the tokens made from it stop working');
  ok((await api('/api/login', { method: 'POST', key: code2 })).data?.role === 'staff' && (await api('/api/draft', { key: ownerTok })).status === 200, 'the new code works; the owner’s device is untouched');
  st = (await api('/api/table?code=' + C(9))).data;
  ok(st.pay.online === false && st.due === 3000, 'with payment off, a table’s bill shows as "pay at the till"');
  ok((await api('/api/pay', { method: 'POST', body: { code: C(9) }, headers: ORIGIN })).data.error === 'pay_off', 'and no page is opened');
  const dbRaw = Buffer.concat(fs.readdirSync(DATA).filter((f) => f.startsWith('menu.db')).map((f) => fs.readFileSync(path.join(DATA, f)))).toString('latin1');
  ok(!dbRaw.includes(SK) && !dbRaw.includes(code2) && !dbRaw.includes(owner), 'the database holds no payment key, no cashier code and no owner key');

  expect(failed, `${failed.length} of ${checks} checks failed`).toEqual([]);
  expect(checks).toBeGreaterThan(120);
});
