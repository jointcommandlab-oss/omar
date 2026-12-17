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
  ok((await api('/api/draft', { ip: freshIp() })).status === 401 && (await api('/api/tables', { ip: freshIp() })).status === 401, 'the working copy and the tables’ codes are closed without a key');

  // ------------------------------------------------------------ tables and their codes
  let t = await api('/api/tables', { method: 'POST', key: ownerTok, body: { upTo: 24, base: `${BASE}/` } });
  const codes = new Map((t.data?.tables || []).map((x) => [x.n, x.code]));
  const C = (n) => codes.get(n);
  ok(t.status === 200 && codes.size === 24 && [...codes.values()].every((c) => /^[a-z0-9]{10}$/.test(c)) && new Set(codes.values()).size === 24, 'the owner gets a code of ten characters for each of 24 tables, all different');
  t = await api('/api/tables', { method: 'POST', key: ownerTok, body: { upTo: 24, base: `${BASE}/` } });
  ok(t.data.tables.every((x) => codes.get(x.n) === x.code), 'asking again keeps the codes (printed QR codes stay valid)');
  ok((await api('/api/tables', { method: 'POST', key: ownerTok, body: { upTo: 9999 } })).status === 422, 'a silly number of tables is refused');
  ok((await api('/api/tables', { key: staffTok })).data.tables.length === 24, 'the cashier may read the tables’ codes, to print them');
  ok((await api('/api/tables/3/code', { method: 'POST', key: staffTok, body: {} })).status === 403 && (await api('/api/tables', { key: ownerTok })).data.tables.find((x) => x.n === 3).code === C(3), 'but a new code for a table is the owner’s alone');
  ok((await api('/api/table?code=zzzzzzzzzz', { ip: freshIp() })).status === 404, 'a code that belongs to no table: not found');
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
  ok((await api('/api/orders', { method: 'POST', body: { code: 'zzzzzzzzzz', lines: [{ itemId: 'i-avocado-toast', qty: 1 }] } })).status === 404, 'an order with a wrong table code: not found');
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
  let p = await api('/api/pay', { method: 'POST', body: { code: 'zzzzzzzzzz' }, headers: ORIGIN });
  ok(p.status === 404 && fake.sessions.size === 0, 'no payment page for a wrong table code');
  p = await api('/api/pay', { method: 'POST', body: { code: C(1) }, headers: { Origin: 'https://evil.example' } });
  let s1 = fake.last();
  ok(
    p.status === 200 && s1.success_url === `${BASE}/?paid=${C(1)}#paid-${C(1)}` && s1.cancel_url === `${BASE}/?bill=${C(1)}#bill-${C(1)}`,
    'whatever address a request claims to come from, the guest is sent back to this site’s own address (the one the owner’s QR page gave), at the table’s bill',
  );
  p = await api('/api/pay', { method: 'POST', body: { code: C(1) }, headers: { Origin: 'http://a:99999' } });
  ok(p.status === 200 && p.data.url === s1.url, 'a nonsense Origin does no harm');
  p = await api('/api/pay', { method: 'POST', body: { code: C(1) }, headers: ORIGIN });
  ok(p.status === 200 && p.data.url === s1.url && /^https:\/\//.test(p.data.url), 'table 1 gets a payment page on the payment company’s site');
  ok(s1.amount_total === due1 && s1.currency === 'aed', `the page is for exactly what the table owes: ${s1.amount_total} fils, in dirhams`);
  ok(/Table 1/.test(s1.title) && /OFF/i.test(s1.title), `the page is titled with the café and the table: "${s1.title}"`);
  const made = fake.calls.find((c) => c.method === 'POST' && c.path === '/v1/checkout/sessions');
  ok(!/payment_method_types/.test(made.body), 'payment methods are left to the company’s dashboard (cards, Apple Pay, Google Pay)');
  const again = await api('/api/pay', { method: 'POST', body: { code: C(1), path: '/' }, headers: ORIGIN });
  ok(again.data.url === s1.url && fake.sessions.size === 1, 'asking again for the same bill gives the same page (no pile of pages)');
  ok((await api('/api/table?code=' + C(1))).data.due === due1, 'opening the page pays nothing by itself');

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
  let al = (await api('/api/staff/orders', { key: staffTok })).data.alerts;
  ok(al.some((x) => x.table === 6 && x.kind === 'mismatch' && x.amount === 3000), 'and the cashier screen is told: a payment for another amount than table 6’s bill');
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
  ok(fake.sessions.get(s7.id).status === 'expired', 'and the page for the earlier total is closed at the company, so the first order cannot be paid twice');
  await fake.pay(s7b.id, { hookUrl: HOOK });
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
  ok((await close(8, 'void')).status === 403 && (await dueOf(8)) === 6000, 'the cashier cannot strike a bill off: it stays as it is');
  await move(id8, 'preparing');
  ok((await move(id8, 'cancelled')).status === 403 && (await move(id8, 'served')).status === 200, 'nor take an accepted order off it; the kitchen goes on');
  const b8 = (await api('/api/staff/orders', { key: staffTok })).data;
  ok(b8.role === 'staff' && (await api('/api/staff/orders', { key: ownerTok })).data.role === 'owner', 'the board says who is looking, so the screen shows each only what they may do');
  c = await close(8, 'void', ownerTok);
  st = (await api('/api/table?code=' + C(8))).data;
  b = (await api('/api/staff/orders', { key: staffTok })).data;
  ok(c.data.count === 2 && st.due === 0 && b.orders.filter((x) => x.table === 8).every((x) => x.status === 'cancelled' && !x.paidAt), 'voiding a bill cancels its unpaid orders; nothing is marked paid');
  ok((await move(id8, 'served')).status === 409 && (await move(id8, 'preparing')).status === 409, 'a cancelled order stays cancelled');
  const id8b = await order(8);
  await move(id8b, 'preparing');
  ok((await move(id8b, 'cancelled', ownerTok)).status === 200, 'the owner can take an accepted order off a bill');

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

  // ------------------------------------------------------------ races and outages around a payment page
  const payNow = (n) => api('/api/pay', { method: 'POST', body: { code: C(n) }, headers: ORIGIN });
  const pagesOf = (n) => [...fake.sessions.values()].filter((x) => x.client_reference_id?.startsWith(`table-${n}-`));
  await order(13);
  fake.knobs.delay = 150;
  const [pa, pb] = await Promise.all([payNow(13), payNow(13)]);
  ok(pa.status === 200 && pa.data.url === pb.data.url && pagesOf(13).length === 1, 'two phones at one table press "Pay now" at the same moment: one page, the same for both');

  const c14 = await order(14);
  await order(14);
  const opening = payNow(14);
  await wait(30);
  const cancelling = move(c14, 'cancelled');
  const [opened, cancelled14] = await Promise.all([opening, cancelling]);
  fake.knobs.delay = 0;
  ok(opened.status === 200 && cancelled14.status === 200 && pagesOf(14).length === 1 && pagesOf(14)[0].status === 'expired', 'an order is cancelled while a page for the bill is being made: that page is closed, the guest is not charged for the cancelled order');
  ok((await page(14)).amount_total === 3000, 'the next page is for the order that remains');

  const c15 = await order(15);
  await order(15);
  const s15 = await page(15);
  fake.knobs.failExpire = true;
  ok((await move(c15, 'cancelled')).status === 200 && fake.sessions.get(s15.id).status === 'open', 'the company cannot be reached to close a page: the order is cancelled all the same');
  ok((await payNow(15)).status === 502 && pagesOf(15).length === 1, 'and no second page is opened while the first could still be paid');
  await fake.pay(s15.id, { hookUrl: HOOK });
  st = (await api('/api/table?code=' + C(15))).data;
  ok(st.due === 0 && st.orders.find((x) => x.id === c15).status === 'cancelled' && !st.orders.find((x) => x.id === c15).paidAt && st.orders.find((x) => x.id !== c15).paidBy === 'online', 'the guest pays that page after all: the order that stands is paid, the cancelled one is not marked paid');
  al = (await api('/api/staff/orders', { key: staffTok })).data.alerts;
  ok(al.some((x) => x.table === 15 && x.kind === 'refund' && x.amount === 3000) && /Give that back/.test(log), 'and the cashier screen and the log say 30.00 was paid too much and is to be given back');
  // Left open on purpose: after the restart further down, the server closes it by itself.
  const c16 = await order(16);
  await order(16);
  const s16 = await page(16);
  await move(c16, 'cancelled');
  fake.knobs.failExpire = false;
  ok(fake.sessions.get(s16.id).status === 'open', '(table 16: a page for a bill that has changed is still open at the company)');

  const c17 = await order(17);
  const s17 = await page(17);
  await fake.pay(s17.id); // paid; the server has not heard
  ok((await move(c17, 'cancelled')).status === 409 && (await api('/api/table?code=' + C(17))).data.orders[0].paidBy === 'online', 'the guest has paid but the server has not heard yet, and the cashier presses cancel: the payment is found first, and a paid order is not cancelled');

  await order(18);
  const s18 = await page(18);
  await fake.lapse(s18.id, { hookUrl: HOOK });
  Object.assign(fake.sessions.get(s18.id), { status: 'complete', payment_status: 'paid' });
  ok((await fake.hook(HOOK, 'checkout.session.async_payment_succeeded', fake.sessions.get(s18.id))) === 200 && (await dueOf(18)) === 0, 'a page that had run out turns out paid after all (a slow way of paying): the bill is settled');

  await order(19);
  const s19 = await page(19);
  await fake.lapse(s19.id, { hookUrl: HOOK });
  await close(19, 'paid', staffTok, 'cash');
  Object.assign(fake.sessions.get(s19.id), { status: 'complete', payment_status: 'paid' });
  await fake.hook(HOOK, 'checkout.session.async_payment_succeeded', fake.sessions.get(s19.id));
  al = (await api('/api/staff/orders', { key: staffTok })).data.alerts;
  ok((await api('/api/table?code=' + C(19))).data.orders[0].paidBy === 'cash' && al.some((x) => x.table === 19 && x.kind === 'refund' && x.amount === 3000), 'the same after the bill was closed in cash: it stays "cash", and the cashier is told the online payment is to be given back');

  await order(20);
  const s20 = await page(20);
  Object.assign(fake.sessions.get(s20.id), { status: 'complete', payment_status: 'paid', currency: 'usd', amount_total: 817, currency_conversion: { amount_total: 3000, source_currency: 'aed', fx_rate: '3.6725' } });
  ok((await fake.hook(HOOK, 'checkout.session.completed', fake.sessions.get(s20.id))) === 200 && (await dueOf(20)) === 0, 'a tourist pays in their own money (the company’s older way of reporting it): the bill’s own amount is what is compared, and it is settled');

  // ------------------------------------------------------------ limits
  for (let i = 0; i < 8; i++) await order(11);
  o = await api('/api/orders', { method: 'POST', body: { code: C(11), lines: [{ itemId: 'i-avocado-toast', qty: 1 }] } });
  ok(o.status === 429, 'a table with eight orders nobody accepted yet cannot pile up more');
  ok((await api('/api/orders', { method: 'POST', body: { code: C(12), lines: [{ itemId: 'i-avocado-toast', qty: 1 }] } })).status === 201, 'another table, same address (the café’s Wi-Fi), orders freely');
  await close(11, 'void', ownerTok);
  await close(12, 'void', ownerTok);
  const guessIp = '10.7.7.7';
  let slowed = 0;
  for (let i = 0; i < 50; i++) if ((await api('/api/orders', { method: 'POST', body: { code: `wrong${String(i).padStart(5, '0')}`, lines: [{ itemId: 'i-avocado-toast', qty: 1 }] }, ip: guessIp })).status === 429) slowed++;
  ok(slowed === 10 && (await api('/api/pay/check', { method: 'POST', body: { code: 'zzzzzzzzzz' }, ip: guessIp })).status === 429, 'wrong table codes are counted on every door, not only on the first: after forty from one network, "slow down"');
  ok((await api('/api/table?code=' + C(1), { ip: guessIp })).status === 200, 'a right code from that network still works (guests share the café’s address)');
  for (let i = 0; i < 10; i++) await api('/api/login', { method: 'POST', key: `2222-${1000 + i}`, ip: `2001:db8:1:2::${i + 1}` });
  ok((await api('/api/login', { method: 'POST', key: '2222-9999', ip: '2001:db8:1:2:aaaa:bbbb:cccc:dddd' })).status === 429, 'wrong keys from ten addresses of one IPv6 network count together');
  ok((await api('/api/login', { method: 'POST', key: '2222-9999', ip: '2001:db8:1:3::1' })).status === 401, 'another network is not held up by it');
  const lockIp = '10.9.9.9';
  for (let i = 0; i < 10; i++) await api('/api/login', { method: 'POST', key: `1111-${1000 + i}`, ip: lockIp });
  ok((await api('/api/login', { method: 'POST', key: code, ip: lockIp })).status === 429, 'ten wrong codes from one address: even the right code must wait');
  ok((await api('/api/staff/orders', { key: staffTok, ip: lockIp })).status === 200, 'but the cashier screen, which holds a token, keeps working from that same address');
  ok((await api('/api/staff/orders', { key: 'TK' + '0'.repeat(40), ip: lockIp })).status === 429, 'a made-up token gets nowhere');
  ok((await api('/api/table?code=' + C(1), { ip: lockIp })).status === 200 && (await api('/api/orders', { method: 'POST', body: { code: C(12), lines: [{ itemId: 'i-avocado-toast', qty: 1 }] }, ip: lockIp })).status === 201, 'guests at their tables are not affected by it either');
  await close(12, 'void', ownerTok);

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

  // ------------------------------------------------------------ the cashier and the menu
  const putAt = (pth, key, body, base) => api(pth, { method: 'PUT', key, body, headers: base === undefined ? {} : { 'X-Base-Updated': String(base) } });
  const stored = async (pth = '/api/draft', key = ownerTok) => (await api(pth, { key })).data;
  let cur = await stored();
  const priced = (m, id) => m.items.find((i) => i.id === id).price;
  const edit = (m, fn) => { const x = JSON.parse(JSON.stringify(m)); fn(x); x.updatedAt = Math.max(Date.now(), m.updatedAt + 1); return x; };
  // The cashier raises a price and tries to rename the café in the same save.
  let mine = edit(cur, (x) => { x.items.find((i) => i.id === 'i-off-dynamite').price = 39; x.settings.name = { ar: 'مقهى آخر', en: 'ANOTHER CAFE' }; x.settings.orderMode = 'browse'; });
  ok((await putAt('/api/draft', staffTok, mine, cur.updatedAt)).status === 200, 'the cashier saves a change to the menu');
  let after = await stored('/api/draft', staffTok);
  ok(priced(after, 'i-off-dynamite') === 39 && after.settings.name.en === cur.settings.name.en && after.settings.orderMode === 'order', 'the price is saved; the café’s settings in the same save are left as they were');
  ok(priced((await api('/menu.json')).data, 'i-off-dynamite') === 35, 'guests still see the old price until it is published');
  ok((await putAt('/api/menu', staffTok, mine, mine.updatedAt)).status === 200, 'the cashier publishes');
  const pubNow = (await api('/menu.json')).data;
  ok(priced(pubNow, 'i-off-dynamite') === 39 && pubNow.settings.name.en === cur.settings.name.en && pubNow.settings.orderMode === 'order', 'guests see the new price, and the settings they had');
  o = await api('/api/orders', { method: 'POST', body: { code: C(21), lines: [{ itemId: 'i-off-dynamite', qty: 1, choices: { 'g-protein': ['o-chicken'] } }] } });
  ok(o.status === 201 && o.data.total === 3900, 'and the next order is priced at it');
  // The cashier takes a dish off the menu and adds one.
  cur = await stored();
  mine = edit(cur, (x) => { x.items = x.items.filter((i) => i.id !== 'i-breakfast-platter'); x.items.push({ ...x.items[0], id: 'i-new-by-cashier', name: { ar: 'طبق اليوم', en: 'Dish of the Day' }, price: 44, modifierGroupIds: [] }); });
  ok((await putAt('/api/menu', staffTok, mine, cur.updatedAt)).status === 200, 'the cashier removes a dish and adds one, and publishes');
  ok((await api('/api/orders', { method: 'POST', body: { code: C(21), lines: [{ itemId: 'i-breakfast-platter', qty: 1 }] } })).data.error === 'unavailable' && (await api('/api/orders', { method: 'POST', body: { code: C(21), lines: [{ itemId: 'i-new-by-cashier', qty: 1 }] } })).data.total === 4400, 'the removed dish can no longer be ordered, the new one can');
  // The owner changes a setting without publishing; then the cashier publishes a price.
  cur = await stored();
  const owners = edit(cur, (x) => { x.settings.tagline = { ar: 'شعار جديد لم يُنشر', en: 'A new line, not published yet' }; });
  ok((await putAt('/api/draft', ownerTok, owners, cur.updatedAt)).status === 200, 'the owner saves a change to the settings, without publishing it');
  mine = edit(owners, (x) => { x.items.find((i) => i.id === 'i-off-dynamite').price = 41; x.settings.tagline = { ar: 'x', en: 'x' }; });
  ok((await putAt('/api/menu', staffTok, mine, owners.updatedAt)).status === 200, 'the cashier publishes another price');
  ok((await api('/menu.json')).data.settings.tagline.en !== 'A new line, not published yet' && priced((await api('/menu.json')).data, 'i-off-dynamite') === 41, 'guests get the price, not the owner’s unpublished setting');
  ok((await stored()).settings.tagline.en === 'A new line, not published yet', 'and the owner’s working copy still holds that setting');
  // Two devices: the one that saves from an old copy is refused rather than allowed to undo the other's work.
  cur = await stored();
  const first = edit(cur, (x) => { x.items.find((i) => i.id === 'i-off-dynamite').price = 42; });
  ok((await putAt('/api/draft', ownerTok, first, cur.updatedAt)).status === 200, 'one device saves');
  const late = edit(cur, (x) => { x.items.find((i) => i.id === 'i-new-by-cashier').price = 50; });
  let refused = await putAt('/api/draft', staffTok, late, cur.updatedAt);
  ok(refused.status === 409 && refused.data.error === 'stale' && refused.data.updatedAt === first.updatedAt && priced(await stored(), 'i-off-dynamite') === 42, 'another, still on the older copy, saves after it: refused, and the first one’s change stands');
  refused = await putAt('/api/menu', staffTok, late, cur.updatedAt);
  ok(refused.status === 409 && priced((await api('/menu.json')).data, 'i-off-dynamite') === 41, 'nor can it publish from that older copy');
  const redo = edit(await stored(), (x) => { x.items.find((i) => i.id === 'i-new-by-cashier').price = 50; });
  ok((await putAt('/api/draft', staffTok, redo, first.updatedAt)).status === 200 && priced(await stored(), 'i-off-dynamite') === 42 && priced(await stored(), 'i-new-by-cashier') === 50, 'after taking the newer copy it saves, and both changes are there');
  ok((await putAt('/api/draft', ownerTok, edit(redo, () => undefined), undefined)).status === 200, '(a page from before this check, which names no copy, is still taken)');
  await api('/api/menu', { method: 'PUT', key: ownerTok, body: { ...MENU, updatedAt: Date.now() + 5 } });

  // ------------------------------------------------------------ links of their own
  const hop = async (pth) => { const r = await fetch(BASE + pth, { redirect: 'manual' }); return `${r.status} ${r.headers.get('location')}`; };
  ok((await hop('/admin')) === '302 ./#admin' && (await hop('/cashier')) === '302 ./#cashier' && (await hop('/cashier/')) === '302 ../#cashier', '/admin and /cashier lead to their screens');
  ok((await hop(`/table/7/${C(7)}`)) === `302 ../../#table-7-${C(7)}` && (await hop('/table/12')) === '302 ../#table-12', 'each table has a link of its own, /table/7/<its code>');
  const landed = await fetch(`${BASE}/table/7/${C(7)}`);
  ok(landed.status === 200 && new URL(landed.url).pathname === '/' && (await landed.text()).includes('<title>'), 'followed, it ends at the menu’s page');
  ok((await fetch(`${BASE}/table/7/../../menu.db`)).status === 404 && (await fetch(`${BASE}/table/x`)).status === 404 && (await fetch(`${BASE}/adminx`)).status === 404, 'nothing else answers under those names');

  // ------------------------------------------------------------ restart: nothing is lost; then the watcher
  await stop();
  await start({ PAY_ASK_EVERY_MS: '700', PUBLIC_URL: 'https://menu.example.test/' });
  st = (await api('/api/table?code=' + C(1))).data;
  ok(st.table === 1 && st.orders.length === 2 && st.orders.every((x) => x.paidBy === 'online'), 'after a restart: tables, codes, orders and payments are all there (the database)');
  ok((await api('/api/staff/orders', { key: staffTok })).status === 200 && (await api('/api/draft', { key: ownerTok })).status === 200, 'and the devices’ tokens still work');
  await order(22);
  await api('/api/pay', { method: 'POST', body: { code: C(22) }, headers: { Origin: 'https://elsewhere.example' } });
  ok(fake.last().success_url === `https://menu.example.test/?paid=${C(22)}#paid-${C(22)}`, 'the address the server was installed with is where a guest returns after paying, unless they came by another of the site’s own addresses');
  await api('/api/pay', { method: 'POST', body: { code: C(23) }, headers: ORIGIN });
  await order(23);
  await api('/api/pay', { method: 'POST', body: { code: C(23) }, headers: ORIGIN });
  ok(fake.last().success_url.startsWith(`${BASE}/?paid=`), '(came by the address the owner’s QR page gave: returns there)');
  ok(!!(await until(() => fake.sessions.get(s16.id).status === 'expired', 5000)), 'the page left open for a bill that had changed (table 16) is closed by the server as soon as the company can be reached');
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

  // ------------------------------------------------------------ behind a Cloudflare tunnel
  await stop();
  await start({ TRUST_PROXY: 'cf' });
  const visitor = (cf, xff) => api('/api/login', { method: 'POST', key: '3333-0000', ip: xff, headers: { 'CF-Connecting-IP': cf } });
  for (let i = 0; i < 10; i++) await visitor('198.51.100.7', `10.3.3.${i}`);
  ok((await visitor('198.51.100.7', '10.3.3.99')).status === 429, 'behind the tunnel the visitor is who the tunnel says: ten wrong keys from one visitor are counted together, whatever else the request claims');
  ok((await visitor('198.51.100.8', '10.3.3.0')).status === 401, 'and another visitor is not held up by them');

  expect(failed, `${failed.length} of ${checks} checks failed`).toEqual([]);
  expect(checks).toBeGreaterThan(120);
});
