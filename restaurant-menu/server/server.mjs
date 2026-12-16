// The menu's own server: serves the site, keeps the menu in a database, and lets the owner
// save and publish from the admin panel. Plain Node (22.13 or newer), no packages to install.
//
//   node server.mjs                      start (PORT, HOST, SITE_DIR, DATA_DIR, TRUST_PROXY from the environment)
//   node server.mjs --new-key            make a new owner key (the old one stops working)
//   node server.mjs --new-cashier-code   make a new code for the cashier screen
//   node server.mjs --pay-setup          turn online payment on (asks for the payment company's keys)
//   node server.mjs --pay-off            turn online payment off
//
// Everything lives in DATA_DIR: menu.db (a SQLite database: the owner's working copy, the menu
// guests see and its earlier versions, the tables and their codes, the orders, the payments,
// the keys as hashes), uploads/ (dish photos) and pay.json (the payment company's keys).
import { createServer } from 'node:http';
import { createHash, createHmac, randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';
import { promises as fs, existsSync, mkdirSync, writeFileSync, chmodSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { NEXT, priceOrder } from './orders.mjs';
import { loadPay, savePay } from './pay.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '0.0.0.0';
const SITE = path.resolve(process.env.SITE_DIR || path.join(HERE, 'site'));
const DATA = path.resolve(process.env.DATA_DIR || path.join(HERE, 'data'));
/** Behind nginx or Caddy the guest's address arrives in X-Forwarded-For; trust it only then. */
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const UPLOADS = path.join(DATA, 'uploads');
const KEY_NOTE = path.join(DATA, 'OWNER-KEY.txt');
const CODE_NOTE = path.join(DATA, 'CASHIER-CODE.txt');

const MAX_MENU = 3 * 1024 * 1024;
const MAX_PHOTO = 8 * 1024 * 1024;
/** Earlier published menus kept, and earlier working copies. */
const KEEP = { published: 30, draft: 10 };

for (const dir of [DATA, UPLOADS]) mkdirSync(dir, { recursive: true });

// ---------------------------------------------------------------- online payment, set up from the command line

// Before the database is opened: these two only touch pay.json, so they can run beside the running server.
if (process.argv.includes('--pay-off')) {
  await fs.rm(path.join(DATA, 'pay.json'), { force: true });
  console.log('Online payment is off.');
  process.exit(0);
}
if (process.argv.includes('--pay-setup')) {
  // Asked for here, on the server, so the keys never pass through a browser or a chat.
  // What is typed is not shown on the screen, so a key does not end up in a screenshot.
  const tty = !!process.stdin.isTTY;
  let hide = false;
  const quiet = new Writable({
    write(chunk, _enc, done) {
      if (!hide) process.stdout.write(chunk);
      done();
    },
  });
  const rl = createInterface({ input: process.stdin, output: quiet, terminal: tty });
  const secret = async (label) => {
    process.stdout.write(label);
    hide = tty;
    const v = (await rl.question('')).trim();
    hide = false;
    if (tty) process.stdout.write('\n');
    return v;
  };
  console.log('Online payment through Stripe Checkout (card, Apple Pay, Google Pay).');
  console.log('From the Stripe dashboard: Developers > API keys > Secret key (sk_test_... to try it out, sk_live_... for real money).');
  console.log('Paste it and press Enter. It is not shown as you type.');
  const secretKey = await secret('Secret key: ');
  if (!/^(sk|rk)_(test|live)_[A-Za-z0-9]{10,}$/.test(secretKey)) {
    console.log('That does not look like a Stripe secret key. Nothing was changed.');
    process.exit(1);
  }
  console.log('\nIn Stripe: Developers > Webhooks > Add endpoint, with the address  https://YOUR-DOMAIN/api/pay/webhook');
  console.log('and the events  checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.expired.');
  console.log('Stripe then shows a signing secret (whsec_...). Leave empty to add it later.');
  const webhookSecret = await secret('Webhook signing secret: ');
  rl.close();
  if (webhookSecret && !/^whsec_[A-Za-z0-9]{10,}$/.test(webhookSecret)) {
    console.log('That does not look like a signing secret. Nothing was changed.');
    process.exit(1);
  }
  savePay(DATA, { provider: 'stripe', secretKey, webhookSecret });
  try {
    await loadPay(DATA).status('cs_test_check');
  } catch (e) {
    // "No such session" means the key was accepted; anything about the key itself means it was not.
    if (e.status === 401 || e.status === 403) {
      await fs.rm(path.join(DATA, 'pay.json'), { force: true });
      console.log('Stripe refused that key. Nothing was changed.');
      process.exit(1);
    }
  }
  console.log(`\nOnline payment is on (${secretKey.includes('_test_') ? 'TEST mode: no real money moves' : 'LIVE mode: real money'}). Restart the menu service to apply.`);
  if (!webhookSecret) console.log('Without the signing secret a payment is confirmed when the guest returns to the menu; add it so it is confirmed even if they close the page.');
  process.exit(0);
}

// ---------------------------------------------------------------- the database

// SQLite ships inside Node; older versions say so with a warning that would fill the log.
const warn = process.emitWarning;
process.emitWarning = (w, ...rest) => (String(w?.message ?? w).includes('SQLite') ? undefined : warn.call(process, w, ...rest));
let DatabaseSync;
try {
  ({ DatabaseSync } = await import('node:sqlite'));
} catch {
  console.error('This server needs Node.js 22.13 or newer: it keeps the menu in a SQLite database.');
  process.exit(1);
}
const db = new DatabaseSync(path.join(DATA, 'menu.db'));
try {
  chmodSync(DATA, 0o700); // the working copy and the key's hash are the owner's alone
  chmodSync(path.join(DATA, 'menu.db'), 0o600);
} catch {
  /* a filesystem without modes */
}
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  CREATE TABLE IF NOT EXISTS menus (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL CHECK (kind IN ('published', 'draft')),
    updated_at INTEGER NOT NULL,
    saved_at INTEGER NOT NULL,
    json TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS menus_kind ON menus (kind, id);
  CREATE TABLE IF NOT EXISTS photos (
    name TEXT PRIMARY KEY,
    bytes INTEGER NOT NULL,
    saved_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS tables (
    n INTEGER PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    table_n INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('new', 'preparing', 'served', 'cancelled')),
    lines TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    subtotal INTEGER NOT NULL,
    service INTEGER NOT NULL,
    vat INTEGER NOT NULL,
    vat_included INTEGER NOT NULL,
    total INTEGER NOT NULL,
    currency TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    paid_at INTEGER,
    paid_by TEXT,
    payment_id INTEGER
  );
  CREATE INDEX IF NOT EXISTS orders_table ON orders (table_n, paid_at);
  CREATE INDEX IF NOT EXISTS orders_time ON orders (created_at);
  CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    provider TEXT NOT NULL,
    session_id TEXT NOT NULL UNIQUE,
    url TEXT NOT NULL,
    table_n INTEGER NOT NULL,
    order_ids TEXT NOT NULL,
    amount INTEGER NOT NULL,
    currency TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('started', 'paid', 'failed', 'expired')),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
`);
const sql = {
  latest: db.prepare('SELECT id, updated_at, saved_at, json FROM menus WHERE kind = ? ORDER BY id DESC LIMIT 1'),
  add: db.prepare('INSERT INTO menus (kind, updated_at, saved_at, json) VALUES (?, ?, ?, ?)'),
  prune: db.prepare('DELETE FROM menus WHERE kind = ? AND id NOT IN (SELECT id FROM menus WHERE kind = ? ORDER BY id DESC LIMIT ?)'),
  photo: db.prepare('INSERT OR IGNORE INTO photos (name, bytes, saved_at) VALUES (?, ?, ?)'),
  getMeta: db.prepare('SELECT value FROM meta WHERE key = ?'),
  setMeta: db.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value'),
  tables: db.prepare('SELECT n, code FROM tables ORDER BY n'),
  tableByCode: db.prepare('SELECT n FROM tables WHERE code = ?'),
  tableByN: db.prepare('SELECT n, code FROM tables WHERE n = ?'),
  setTable: db.prepare('INSERT INTO tables (n, code, created_at) VALUES (?, ?, ?) ON CONFLICT (n) DO UPDATE SET code = excluded.code'),
  addOrder: db.prepare(
    'INSERT INTO orders (table_n, status, lines, note, subtotal, service, vat, vat_included, total, currency, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  ),
  order: db.prepare('SELECT * FROM orders WHERE id = ?'),
  setStatus: db.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?'),
  // What a table still owes: its orders that are neither paid nor cancelled, from this sitting.
  due: db.prepare("SELECT * FROM orders WHERE table_n = ? AND paid_at IS NULL AND status != 'cancelled' AND created_at > ? ORDER BY id"),
  recentPaid: db.prepare('SELECT * FROM orders WHERE table_n = ? AND paid_at > ? ORDER BY id'),
  recentCancelled: db.prepare("SELECT * FROM orders WHERE table_n = ? AND status = 'cancelled' AND paid_at IS NULL AND updated_at > ? ORDER BY id"),
  waiting: db.prepare("SELECT count(*) AS n FROM orders WHERE table_n = ? AND status = 'new' AND paid_at IS NULL"),
  board: db.prepare("SELECT * FROM orders WHERE created_at > ? OR (paid_at IS NULL AND status != 'cancelled' AND created_at > ?) ORDER BY id"),
  payOrder: db.prepare('UPDATE orders SET paid_at = ?, paid_by = ?, payment_id = ?, updated_at = ? WHERE id = ? AND paid_at IS NULL'),
  addPayment: db.prepare('INSERT INTO payments (provider, session_id, url, table_n, order_ids, amount, currency, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'),
  payment: db.prepare('SELECT * FROM payments WHERE session_id = ?'),
  started: db.prepare("SELECT * FROM payments WHERE table_n = ? AND status = 'started' AND created_at > ? ORDER BY id DESC"),
  startedAll: db.prepare("SELECT * FROM payments WHERE status = 'started' ORDER BY id LIMIT 40"),
  setPayment: db.prepare('UPDATE payments SET status = ?, updated_at = ? WHERE id = ?'),
};
/** The menu guests download, ready to send; rebuilt when the owner publishes. */
let live = null;
function loadLive() {
  const row = sql.latest.get('published');
  live = row ? { body: Buffer.from(row.json), gz: gzipSync(row.json), etag: `"m${row.id}"`, menu: JSON.parse(row.json) } : null;
}
loadLive();
function storeMenu(kind, d) {
  const json = JSON.stringify(d);
  sql.add.run(kind, d.updatedAt, Date.now(), json);
  sql.prune.run(kind, kind, KEEP[kind]);
  if (kind === 'published') loadLive();
}

// ---------------------------------------------------------------- the owner key

// Sixteen digits in fours: nothing to mistake for something else (no S for 5, no O for 0),
// and typed from a phone's number pad.
function newKey() {
  let out = '';
  for (let i = 0; i < 16; i++) out += randomInt(10) + (i % 4 === 3 && i < 15 ? '-' : '');
  return out;
}
/** A key as typed: Arabic or Persian digits count as digits; spaces, dashes and letter case do not matter. */
const tidy = (key) =>
  String(key)
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
const hashKey = (key, salt) => scryptSync(tidy(key), salt, 32);

/** Eight digits: enough for the cashier screen, which can take and close orders but not change the menu. */
function newCode() {
  let out = '';
  for (let i = 0; i < 8; i++) out += randomInt(10) + (i === 3 ? '-' : '');
  return out;
}
function note(file, lines) {
  writeFileSync(file, lines.join('\n') + '\n', { mode: 0o600 });
  try {
    chmodSync(file, 0o600);
  } catch {
    /* a filesystem without modes */
  }
}
function makeKey(role) {
  const key = role === 'owner' ? newKey() : newCode();
  const salt = randomBytes(16);
  sql.setMeta.run(role, JSON.stringify({ salt: salt.toString('hex'), hash: hashKey(key, salt).toString('hex') }));
  if (role === 'owner')
    note(KEY_NOTE, [
      'Owner key / مفتاح المالك',
      '',
      `    ${key}`,
      '',
      'Enter it once in the admin panel on each of your devices. Keep it private.',
      'يُكتب مرة واحدة في لوحة الإدارة على كل جهاز من أجهزتك. احتفظ به لنفسك.',
    ]);
  else
    note(CODE_NOTE, [
      'Cashier code / رمز الكاشير',
      '',
      `    ${key}`,
      '',
      'For the cashier screen (add #cashier to the link): it takes and closes orders, it cannot change the menu.',
      'لشاشة الكاشير (أضف #cashier إلى الرابط): تستقبل الطلبات وتغلقها، ولا تغيّر المنيو.',
    ]);
  return key;
}

if (process.argv.includes('--new-key')) {
  console.log(`New owner key: ${makeKey('owner')}\nAlso written to ${KEY_NOTE}`);
  process.exit(0);
}
if (process.argv.includes('--new-cashier-code')) {
  console.log(`New cashier code: ${makeKey('staff')}\nAlso written to ${CODE_NOTE}`);
  process.exit(0);
}
for (const role of ['owner', 'staff']) {
  if (sql.getMeta.get(role)) continue;
  const key = makeKey(role);
  console.log(role === 'owner' ? `\nOwner key (enter it in the admin panel): ${key}\nAlso written to ${KEY_NOTE}\n` : `Cashier code (for the cashier screen, #cashier): ${key}\nAlso written to ${CODE_NOTE}\n`);
}

const KEYS = { owner: JSON.parse(sql.getMeta.get('owner').value), staff: JSON.parse(sql.getMeta.get('staff').value) };
/** A key that was right once is recognised by its digest, so a burst of requests does not hash each time. */
const known = { owner: null, staff: null };
/** Whose key this is: 'owner', 'staff' (the cashier screen), or null. */
function roleOf(key) {
  if (!key || key.length > 200) return null;
  const digest = createHash('sha256').update(tidy(key)).digest();
  for (const role of ['owner', 'staff']) if (known[role] && timingSafeEqual(digest, known[role])) return role;
  for (const role of ['owner', 'staff']) {
    const want = Buffer.from(KEYS[role].hash, 'hex');
    const got = hashKey(key, Buffer.from(KEYS[role].salt, 'hex'));
    if (got.length === want.length && timingSafeEqual(got, want)) {
      known[role] = digest;
      return role;
    }
  }
  return null;
}

// A device that gave the right key gets a long token to use from then on. A token cannot be
// guessed, so a device holding one is never held up by the limit on wrong keys: someone else
// on the same Wi-Fi trying keys cannot shut the cashier screen out. A new key makes new tokens.
if (!sql.getMeta.get('secret')) sql.setMeta.run('secret', randomBytes(32).toString('hex'));
const SECRET = Buffer.from(sql.getMeta.get('secret').value, 'hex');
const tokenFor = (role) => `TK${createHmac('sha256', SECRET).update(`${role}:${KEYS[role].hash}`).digest('hex').slice(0, 40).toUpperCase()}`;
const TOKENS = { owner: Buffer.from(tokenFor('owner')), staff: Buffer.from(tokenFor('staff')) };
function tokenRole(bearer) {
  const t = Buffer.from(tidy(bearer));
  for (const role of ['owner', 'staff']) if (t.length === TOKENS[role].length && timingSafeEqual(t, TOKENS[role])) return role;
  return null;
}

// Wrong keys: ten tries in a quarter of an hour for one address, then wait.
const tries = new Map();
const WINDOW = 15 * 60 * 1000;
const blocked = (ip) => {
  const t = tries.get(ip);
  if (!t) return 0;
  if (Date.now() > t.until) {
    tries.delete(ip);
    return 0;
  }
  return t.count >= 10 ? Math.ceil((t.until - Date.now()) / 1000) : 0;
};
const missed = (ip) => {
  const t = tries.get(ip);
  if (t && Date.now() <= t.until) t.count++;
  else tries.set(ip, { count: 1, until: Date.now() + WINDOW });
  if (tries.size > 5000) for (const [k, v] of tries) if (Date.now() > v.until) tries.delete(k);
};

// ---------------------------------------------------------------- answers

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};
const SQUEEZE = new Set(['.html', '.js', '.css', '.json', '.webmanifest', '.svg', '.txt']);
// What the page may load: itself, its pictures, and Google's fonts.
const CSP =
  "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; script-src 'self'; connect-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'";
const SAFE = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'SAMEORIGIN' };

function send(res, status, body = '', headers = {}) {
  const data = typeof body === 'string' ? Buffer.from(body) : body;
  res.writeHead(status, { ...SAFE, 'Content-Length': data.length, ...headers });
  res.end(res.req.method === 'HEAD' ? undefined : data);
}
const json = (res, status, value, headers = {}) => send(res, status, JSON.stringify(value), { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store', ...headers });

const squeezed = new Map();
/** One file from a folder, never from outside it. */
async function sendFile(req, res, root, rel, cache, extra = {}) {
  let file;
  try {
    file = path.resolve(root, '.' + path.posix.normalize('/' + decodeURIComponent(rel)));
  } catch {
    return send(res, 400, 'Bad request');
  }
  if (file !== root && !file.startsWith(root + path.sep)) return send(res, 404, 'Not found');
  let stat;
  try {
    stat = await fs.stat(file);
  } catch {
    return send(res, 404, 'Not found');
  }
  if (!stat.isFile()) return send(res, 404, 'Not found');
  const ext = path.extname(file).toLowerCase();
  const type = TYPES[ext];
  if (!type) return send(res, 404, 'Not found');
  const etag = `"${stat.size.toString(16)}-${Math.round(stat.mtimeMs).toString(16)}"`;
  const headers = { 'Content-Type': type, 'Cache-Control': cache, ETag: etag, ...extra };
  if (req.headers['if-none-match'] === etag) return send(res, 304, '', headers);
  let body = await fs.readFile(file);
  if (SQUEEZE.has(ext) && body.length > 1024 && /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''))) {
    const id = `${file}:${etag}`;
    let z = squeezed.get(id);
    if (!z) {
      z = gzipSync(body);
      if (squeezed.size > 200) squeezed.clear();
      squeezed.set(id, z);
    }
    body = z;
    headers['Content-Encoding'] = 'gzip';
    headers.Vary = 'Accept-Encoding';
  }
  send(res, 200, body, headers);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    if (Number(req.headers['content-length']) > limit) return reject(Object.assign(new Error('too large'), { status: 413 }));
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(Object.assign(new Error('too large'), { status: 413 }));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

/** What kind of picture these bytes are, by their first bytes; nothing else is stored. */
function pictureKind(b) {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return '.jpg';
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return '.png';
  if (b.length > 12 && b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return '.webp';
  return '';
}

/** A menu the page can show: the right shape, no pictures inside the text, nothing oversized. */
function checkMenu(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return 'not a menu';
  if (!d.settings || typeof d.settings !== 'object' || Array.isArray(d.settings)) return 'settings missing';
  for (const k of ['menus', 'categories', 'items', 'modifierGroups']) if (!Array.isArray(d[k])) return `${k} missing`;
  if (d.items.length > 3000 || d.categories.length > 300 || d.menus.length > 60 || d.modifierGroups.length > 300) return 'too many entries';
  let bad = '';
  const walk = (v, key, depth) => {
    if (bad) return;
    if (depth > 12) bad = 'too deep';
    else if (typeof v === 'string') {
      if (/^data:/i.test(v) && v.length > 4000) bad = `picture inside ${key}: upload it first`;
      else if (v.length > 20000) bad = `text too long in ${key}`;
    } else if (Array.isArray(v)) for (const x of v) walk(x, key, depth + 1);
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, k, depth + 1);
  };
  walk(d, 'menu', 0);
  return bad;
}

/** Read a menu from a request and check it; answers the request itself when it is not one. */
async function menuFrom(req, res) {
  let d;
  try {
    d = JSON.parse((await readBody(req, MAX_MENU)).toString('utf8'));
  } catch (e) {
    json(res, e.status === 413 ? 413 : 400, { error: e.status === 413 ? 'too_large' : 'not_json' });
    return null;
  }
  const bad = checkMenu(d);
  if (bad) {
    json(res, 422, { error: 'bad_menu', detail: bad });
    return null;
  }
  delete d.settings.adminPin; // an old device lock never belongs on the server
  if (typeof d.updatedAt !== 'number' || !Number.isFinite(d.updatedAt)) d.updatedAt = Date.now();
  return d;
}

/** The published menu, as guests download it. */
function sendLive(req, res) {
  if (!live) return send(res, 404, 'Not found');
  const headers = { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-cache', ETag: live.etag, Vary: 'Accept-Encoding' };
  if (req.headers['if-none-match'] === live.etag) return send(res, 304, '', headers);
  if (/\bgzip\b/.test(String(req.headers['accept-encoding'] || ''))) return send(res, 200, live.gz, { ...headers, 'Content-Encoding': 'gzip' });
  return send(res, 200, live.body, headers);
}

// ---------------------------------------------------------------- tables, orders, payments

/** The payment company, when the owner has set one up (node server.mjs --pay-setup). */
const pay = loadPay(DATA);
/** Orders and payments are kept in this money; the menu's prices are in it. */
const CURRENCY = String(process.env.MENU_CURRENCY || 'aed').toLowerCase();
/** A sitting never lasts longer than this: older unpaid orders are the staff's to settle, not the next guests'. */
const SITTING = 12 * 3600 * 1000;
/** Goes up with every change to an order or a payment, so the cashier screen can ask "anything new?" cheaply. */
let version = Date.now();
const touch = () => {
  version = Math.max(version + 1, Date.now());
};

// A table's code is the part of its QR link that only someone at the table has.
const CODE_LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
const newTableCode = () => Array.from({ length: 6 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
function setTableCode(n) {
  for (;;) {
    const code = newTableCode();
    if (sql.tableByCode.get(code)) continue;
    sql.setTable.run(n, code, Date.now());
    return code;
  }
}
const tableOf = (code) => (typeof code === 'string' && /^[a-z0-9]{4,16}$/.test(code) ? (sql.tableByCode.get(code)?.n ?? 0) : 0);

const orderOut = (r) => ({
  id: r.id,
  table: r.table_n,
  status: r.status,
  lines: JSON.parse(r.lines),
  note: r.note,
  subtotal: r.subtotal,
  service: r.service,
  vat: r.vat,
  vatIncluded: !!r.vat_included,
  total: r.total,
  currency: r.currency,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  paidAt: r.paid_at ?? null,
  paidBy: r.paid_by ?? null,
});
const canOrder = () => !!live && live.menu.settings?.orderMode !== 'browse';

/** What the guests at a table see: their orders of this sitting, what is still to pay, and how. */
function tableState(n) {
  const now = Date.now();
  const due = sql.due.all(n, now - SITTING);
  const paid = sql.recentPaid.all(n, now - 20 * 60 * 1000);
  // An order the cashier declined stays in sight for a while, so the guest is not left wondering.
  const cancelled = sql.recentCancelled.all(n, now - 20 * 60 * 1000);
  return {
    table: n,
    now,
    ordering: canOrder(),
    orders: [...paid, ...cancelled, ...due].sort((a, b) => a.id - b.id).map(orderOut),
    due: due.reduce((sum, r) => sum + r.total, 0),
    currency: CURRENCY,
    pay: pay ? { online: true, least: pay.least, test: !pay.live } : { online: false },
  };
}

/** A payment is settled once: its orders become paid, together. */
function settle(row) {
  const now = Date.now();
  db.exec('BEGIN');
  try {
    sql.setPayment.run('paid', now, row.id);
    let closed = 0;
    for (const id of JSON.parse(row.order_ids)) closed += Number(sql.payOrder.run(now, 'online', row.id, now, id).changes);
    db.exec('COMMIT');
    if (!closed) console.error(`payment ${row.id} (table ${row.table_n}, ${row.amount} ${row.currency}): paid online, but its orders were already closed. Refund it from the payment company's dashboard.`);
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  touch();
}
/** What the payment company says about one of our payment pages. */
function seenPayment(info) {
  const row = sql.payment.get(info.id);
  if (!row || row.status !== 'started') return;
  if (info.paid) {
    if (info.amount === row.amount && (!info.currency || info.currency === row.currency)) settle(row);
    else {
      sql.setPayment.run('failed', Date.now(), row.id);
      console.error(`payment ${row.id}: paid ${info.amount} ${info.currency}, expected ${row.amount} ${row.currency}; not settled`);
      touch();
    }
  } else if (info.expired) sql.setPayment.run('expired', Date.now(), row.id);
}
/**
 * A table's bill changed hands at the till, or one of its orders was cancelled: payment pages
 * still open for it are closed at the payment company, so nobody pays a bill that is settled.
 */
async function dropPages(n) {
  if (!pay) return;
  for (const row of sql.started.all(n, 0)) {
    try {
      await pay.expire(row.session_id);
      sql.setPayment.run('expired', Date.now(), row.id);
    } catch {
      // It would not close: it may just have been paid. Ask, and settle if so.
      try {
        seenPayment(await pay.status(row.session_id));
      } catch (e) {
        console.error(`closing payment page ${row.id}: ${e.message}`);
      }
    }
  }
}
// Open payment pages are asked about now and then, so a payment is confirmed even when the
// guest closes the page before coming back, and even without the company's signed message.
if (pay) {
  let asking = false;
  setInterval(async () => {
    if (asking) return;
    asking = true;
    try {
      for (const row of sql.startedAll.all()) {
        try {
          seenPayment(await pay.status(row.session_id));
          // A page lives half an hour: one that is older and still unpaid is over.
          if (Date.now() - row.created_at > 45 * 60 * 1000 && sql.payment.get(row.session_id)?.status === 'started') sql.setPayment.run('expired', Date.now(), row.id);
        } catch {
          // The company could not be reached, or no longer knows the page: next round, but not for ever
          // (no page lives longer than a day).
          if (Date.now() - row.created_at > 24 * 3600 * 1000) sql.setPayment.run('expired', Date.now(), row.id);
        }
      }
    } finally {
      asking = false;
    }
  }, Number(process.env.PAY_ASK_EVERY_MS) || 20_000).unref();
}

// So that nobody floods the kitchen or guesses table codes: a few tries per address in a while.
const counts = new Map();
function allowed(kind, who, max, windowMs) {
  const k = `${kind}:${who}`;
  const now = Date.now();
  const c = counts.get(k);
  if (counts.size > 20000) for (const [key, v] of counts) if (now > v.until) counts.delete(key);
  if (!c || now > c.until) {
    counts.set(k, { n: 1, until: now + windowMs });
    return true;
  }
  return ++c.n <= max;
}

/** A small JSON body; answers the request itself when it is not one. */
async function bodyOf(req, res) {
  try {
    const d = JSON.parse((await readBody(req, 64 * 1024)).toString('utf8') || '{}');
    if (d && typeof d === 'object' && !Array.isArray(d)) return d;
  } catch (e) {
    if (e.status === 413) {
      json(res, 413, { error: 'too_large' });
      return null;
    }
  }
  json(res, 400, { error: 'not_json' });
  return null;
}

// ---------------------------------------------------------------- requests

const ipOf = (req) => (TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '?';

/**
 * Requests from the admin panel carry the owner key, those from the cashier screen the cashier
 * code. Gives the role, or answers the request itself and gives null. A wrong key counts
 * against the address it came from.
 */
function keyed(req, res, need) {
  const ip = ipOf(req);
  const m = /^Bearer\s+(.+)$/i.exec(String(req.headers.authorization || ''));
  const given = m ? m[1].trim().slice(0, 200) : '';
  let role = given ? tokenRole(given) : null;
  if (!role) {
    const wait = blocked(ip);
    if (wait) {
      json(res, 429, { error: 'too_many_tries' }, { 'Retry-After': String(wait) });
      return null;
    }
    role = given ? roleOf(given) : null;
    if (!role) {
      missed(ip);
      json(res, 401, { error: 'wrong_key' });
      return null;
    }
  }
  if (need === 'owner' && role !== 'owner') {
    json(res, 403, { error: 'owner_only' });
    return null;
  }
  return role;
}
const ownerOnly = (req, res) => keyed(req, res, 'owner') !== null;
const staffOnly = (req, res) => keyed(req, res, 'staff') !== null;

async function handle(req, res) {
  const url = new URL(req.url || '/', 'http://x');
  const p = url.pathname;
  const get = req.method === 'GET' || req.method === 'HEAD';

  if (p.startsWith('/api/')) {
    if (p === '/api/info' && get) return json(res, 200, { app: 'menu', publish: true, database: 'sqlite', orders: true, pay: !!pay });
    if (p === '/api/login' && req.method === 'POST') {
      const role = keyed(req, res, 'staff');
      return role ? json(res, 200, { role, token: tokenFor(role) }) : undefined;
    }

    // ----- guests at a table (the code from the table's QR link stands for the table)
    if (p === '/api/table' && get) {
      const ip = ipOf(req);
      const n = tableOf(url.searchParams.get('code'));
      if (!n) return allowed('guess', ip, 30, 600_000) ? json(res, 404, { error: 'no_table' }) : json(res, 429, { error: 'slow_down' });
      return json(res, 200, tableState(n));
    }
    if (p === '/api/orders' && req.method === 'POST') {
      const body = await bodyOf(req, res);
      if (!body) return;
      const n = tableOf(body.code);
      if (!n) return json(res, 404, { error: 'no_table' });
      if (!canOrder()) return json(res, 409, { error: 'ordering_off' });
      // By table, not by address: everyone on the café's Wi-Fi comes from the same address.
      if (!allowed('order', n, 15, 600_000) || !allowed('orders', ipOf(req), 400, 600_000) || sql.waiting.get(n).n >= 8) return json(res, 429, { error: 'slow_down' });
      const priced = priceOrder(live.menu, body);
      if (priced.error) return json(res, priced.error === 'ordering_off' ? 409 : 422, priced);
      const now = Date.now();
      const done = sql.addOrder.run(n, 'new', JSON.stringify(priced.lines), priced.note, priced.subtotal, priced.service, priced.vat, priced.vatIncluded ? 1 : 0, priced.total, CURRENCY, now, now);
      touch();
      return json(res, 201, { id: Number(done.lastInsertRowid), total: priced.total, state: tableState(n) });
    }
    if (p === '/api/pay' && req.method === 'POST') {
      const body = await bodyOf(req, res);
      if (!body) return;
      const n = tableOf(body.code);
      if (!n) return json(res, 404, { error: 'no_table' });
      if (!pay) return json(res, 409, { error: 'pay_off' });
      // The guest comes back to the page they left: this site's own address, nobody else's. The
      // table's code rides along, so the bill opens even if the payment page returns in another browser.
      const origin = String(req.headers.origin || '');
      if (!/^https?:\/\/[A-Za-z0-9.-]+(:\d{1,5})?$/.test(origin) || new URL(origin).host !== String(req.headers.host || '')) return json(res, 400, { error: 'bad_request' });
      const back = typeof body.path === 'string' && /^\/[\w.~/-]{0,200}$/.test(body.path) && !body.path.includes('//') ? body.path : '/';
      if (!allowed('pay', n, 20, 600_000)) return json(res, 429, { error: 'slow_down' });
      const now = Date.now();
      const due = sql.due.all(n, now - SITTING);
      const amount = due.reduce((sum, r) => sum + r.total, 0);
      if (!due.length || amount < pay.least) return json(res, 422, { error: 'nothing_to_pay' });
      const ids = JSON.stringify(due.map((r) => r.id));
      // The same bill asked for again within the life of its page: the same page.
      const again = sql.started.all(n, now - 25 * 60 * 1000).find((r) => r.order_ids === ids && r.amount === amount);
      if (again) return json(res, 200, { url: again.url });
      try {
        const name = live?.menu?.settings?.name;
        const title = `${name?.en || name?.ar || 'Menu'} · Table ${n}`;
        const page = await pay.create({ amount, currency: CURRENCY, title, reference: `table-${n}-${due[0].id}`, successUrl: `${origin}${back}#paid-${body.code}`, cancelUrl: `${origin}${back}#bill-${body.code}` });
        sql.addPayment.run(pay.name, page.id, page.url, n, ids, amount, CURRENCY, 'started', now, now);
        return json(res, 200, { url: page.url });
      } catch (e) {
        console.error(`payment page for table ${n}: ${e.message}`);
        return json(res, 502, { error: 'pay_failed' });
      }
    }
    if (p === '/api/pay/check' && req.method === 'POST') {
      const body = await bodyOf(req, res);
      if (!body) return;
      const n = tableOf(body.code);
      if (!n) return json(res, 404, { error: 'no_table' });
      if (pay && allowed('check', n, 60, 600_000))
        for (const row of sql.started.all(n, Date.now() - 3 * 3600 * 1000)) {
          try {
            seenPayment(await pay.status(row.session_id));
          } catch (e) {
            console.error(`asking about payment ${row.id}: ${e.message}`);
          }
        }
      return json(res, 200, tableState(n));
    }
    if (p === '/api/pay/webhook' && req.method === 'POST') {
      let raw;
      try {
        raw = await readBody(req, 1024 * 1024);
      } catch {
        return json(res, 413, { error: 'too_large' });
      }
      const info = pay ? pay.webhook(req.headers, raw) : null;
      if (!info) return json(res, 400, { error: 'not_ours' });
      if (!info.ignored) seenPayment(info);
      return json(res, 200, { ok: true });
    }

    // ----- the cashier screen (the cashier code, or the owner key)
    if (p === '/api/staff/orders' && get) {
      if (!staffOnly(req, res)) return;
      const etag = `"o${version}"`;
      if (req.headers['if-none-match'] === etag) return send(res, 304, '', { ETag: etag, 'Cache-Control': 'no-store' });
      const now = Date.now();
      const orders = sql.board.all(now - 18 * 3600 * 1000, now - 3 * 24 * 3600 * 1000).map(orderOut);
      return json(res, 200, { version, now, ordering: canOrder(), published: !!live, pay: pay ? { online: true, test: !pay.live } : { online: false }, orders }, { ETag: etag });
    }
    const one = /^\/api\/staff\/orders\/(\d{1,12})$/.exec(p);
    if (one && req.method === 'POST') {
      if (!staffOnly(req, res)) return;
      const body = await bodyOf(req, res);
      if (!body) return;
      const row = sql.order.get(Number(one[1]));
      if (!row) return json(res, 404, { error: 'not_found' });
      if (!NEXT[row.status]?.includes(body.status) || (row.paid_at && body.status === 'cancelled')) return json(res, 409, { error: 'not_allowed', status: row.status });
      sql.setStatus.run(body.status, Date.now(), row.id);
      touch();
      if (body.status === 'cancelled') await dropPages(row.table_n);
      return json(res, 200, orderOut(sql.order.get(row.id)));
    }
    // Closing a table: its unpaid orders were paid at the till, or are struck off.
    const close = /^\/api\/staff\/tables\/(\d{1,4})\/(paid|void)$/.exec(p);
    if (close && req.method === 'POST') {
      if (!staffOnly(req, res)) return;
      const body = await bodyOf(req, res);
      if (!body) return;
      // First the payment pages still open for this table: one paid a second ago settles the bill itself.
      await dropPages(Number(close[1]));
      const now = Date.now();
      // The same orders the board shows for this table (the last three days), not older leftovers.
      const due = sql.due.all(Number(close[1]), now - 3 * 24 * 3600 * 1000);
      for (const r of due) {
        if (close[2] === 'paid') sql.payOrder.run(now, body.by === 'card' ? 'card' : 'cash', null, now, r.id);
        else sql.setStatus.run('cancelled', now, r.id);
      }
      if (due.length) touch();
      return json(res, 200, { ok: true, count: due.length });
    }

    // ----- the tables and their codes (the owner)
    if (p === '/api/tables' && get) return ownerOnly(req, res) ? json(res, 200, { tables: sql.tables.all() }) : undefined;
    if (p === '/api/tables' && req.method === 'POST') {
      if (!ownerOnly(req, res)) return;
      const body = await bodyOf(req, res);
      if (!body) return;
      const upTo = Number(body.upTo);
      if (!Number.isInteger(upTo) || upTo < 1 || upTo > 300) return json(res, 422, { error: 'bad_request' });
      for (let n = 1; n <= upTo; n++) if (!sql.tableByN.get(n)) setTableCode(n);
      return json(res, 200, { tables: sql.tables.all() });
    }
    const recode = /^\/api\/tables\/(\d{1,3})\/code$/.exec(p);
    if (recode && req.method === 'POST') {
      if (!ownerOnly(req, res)) return;
      const n = Number(recode[1]);
      if (n < 1 || n > 300) return json(res, 422, { error: 'bad_request' });
      setTableCode(n);
      return json(res, 200, { tables: sql.tables.all() });
    }

    // The owner's working copy: saved with every change, seen by the owner's devices only.
    if (p === '/api/draft' && get) {
      if (!ownerOnly(req, res)) return;
      const row = sql.latest.get('draft');
      return row ? send(res, 200, row.json, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' }) : send(res, 204);
    }
    if (p === '/api/draft' && req.method === 'PUT') {
      if (!ownerOnly(req, res)) return;
      const d = await menuFrom(req, res);
      if (!d) return;
      storeMenu('draft', d);
      return json(res, 200, { ok: true, updatedAt: d.updatedAt });
    }
    // What guests see. Publishing also makes it the working copy.
    if (p === '/api/menu' && req.method === 'PUT') {
      if (!ownerOnly(req, res)) return;
      const d = await menuFrom(req, res);
      if (!d) return;
      storeMenu('published', d);
      storeMenu('draft', d);
      return json(res, 200, { ok: true, updatedAt: d.updatedAt });
    }
    if (p === '/api/photo' && req.method === 'POST') {
      if (!ownerOnly(req, res)) return;
      let body;
      try {
        body = await readBody(req, MAX_PHOTO);
      } catch (e) {
        return json(res, e.status === 413 ? 413 : 400, { error: e.status === 413 ? 'too_large' : 'bad_request' });
      }
      const ext = pictureKind(body);
      if (!ext) return json(res, 415, { error: 'not_a_picture' });
      const name = `${createHash('sha256').update(body).digest('hex').slice(0, 24)}${ext}`;
      await fs.writeFile(path.join(UPLOADS, name), body);
      sql.photo.run(name, body.length, Date.now());
      return json(res, 201, { url: `uploads/${name}` });
    }
    return json(res, 404, { error: 'not_found' });
  }

  if (!get) return send(res, 405, 'Method not allowed', { Allow: 'GET, HEAD' });
  // What the owner published, then the site itself.
  if (p === '/menu.json') return sendLive(req, res);
  if (p.startsWith('/uploads/')) return sendFile(req, res, UPLOADS, p.slice('/uploads/'.length), 'public, max-age=31536000, immutable', { 'Content-Security-Policy': "default-src 'none'" });
  if (p === '/' || p === '/index.html') return sendFile(req, res, SITE, 'index.html', 'no-cache', { 'Content-Security-Policy': CSP });
  if (p === '/sw.js') return sendFile(req, res, SITE, 'sw.js', 'no-cache');
  const cache = p.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : p.startsWith('/photos/') ? 'public, max-age=86400' : 'public, max-age=3600';
  return sendFile(req, res, SITE, p, cache);
}

const server = createServer((req, res) => {
  const started = Date.now();
  res.on('finish', () => {
    if (process.env.QUIET !== '1') console.log(`${new Date().toISOString()} ${req.method} ${String(req.url).slice(0, 200)} ${res.statusCode} ${Date.now() - started}ms`);
  });
  handle(req, res).catch((e) => {
    console.error(e);
    if (!res.headersSent) send(res, 500, 'Server error');
    else res.end();
  });
});
server.requestTimeout = 60_000;
server.headersTimeout = 20_000;
server.listen(PORT, HOST, () => {
  if (!existsSync(path.join(SITE, 'index.html'))) console.warn(`Warning: no site found in ${SITE}`);
  console.log(`Menu server on http://${HOST}:${PORT}  (site: ${SITE}, data: ${DATA})`);
});
for (const sig of ['SIGTERM', 'SIGINT'])
  process.on(sig, () =>
    server.close(() => {
      db.close();
      process.exit(0);
    }),
  );
