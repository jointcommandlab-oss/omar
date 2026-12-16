// The menu's own server: serves the site, keeps the menu in a database, and lets the owner
// save and publish from the admin panel. Plain Node (22.13 or newer), no packages to install.
//
//   node server.mjs                 start (PORT, HOST, SITE_DIR, DATA_DIR, TRUST_PROXY from the environment)
//   node server.mjs --new-key       make a new owner key (the old one stops working)
//
// Everything the owner changes lives in DATA_DIR: menu.db (a SQLite database: the owner's
// working copy, the menu guests see and its earlier versions, the owner key as a hash, a
// list of uploaded photos) and uploads/ (the photos themselves).
import { createServer } from 'node:http';
import { createHash, randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';
import { promises as fs, existsSync, mkdirSync, writeFileSync, chmodSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '0.0.0.0';
const SITE = path.resolve(process.env.SITE_DIR || path.join(HERE, 'site'));
const DATA = path.resolve(process.env.DATA_DIR || path.join(HERE, 'data'));
/** Behind nginx or Caddy the guest's address arrives in X-Forwarded-For; trust it only then. */
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const UPLOADS = path.join(DATA, 'uploads');
const KEY_NOTE = path.join(DATA, 'OWNER-KEY.txt');

const MAX_MENU = 3 * 1024 * 1024;
const MAX_PHOTO = 8 * 1024 * 1024;
/** Earlier published menus kept, and earlier working copies. */
const KEEP = { published: 30, draft: 10 };

for (const dir of [DATA, UPLOADS]) mkdirSync(dir, { recursive: true });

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
`);
const sql = {
  latest: db.prepare('SELECT id, updated_at, saved_at, json FROM menus WHERE kind = ? ORDER BY id DESC LIMIT 1'),
  add: db.prepare('INSERT INTO menus (kind, updated_at, saved_at, json) VALUES (?, ?, ?, ?)'),
  prune: db.prepare('DELETE FROM menus WHERE kind = ? AND id NOT IN (SELECT id FROM menus WHERE kind = ? ORDER BY id DESC LIMIT ?)'),
  photo: db.prepare('INSERT OR IGNORE INTO photos (name, bytes, saved_at) VALUES (?, ?, ?)'),
  getMeta: db.prepare('SELECT value FROM meta WHERE key = ?'),
  setMeta: db.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value'),
};
/** The menu guests download, ready to send; rebuilt when the owner publishes. */
let live = null;
function loadLive() {
  const row = sql.latest.get('published');
  live = row ? { body: Buffer.from(row.json), gz: gzipSync(row.json), etag: `"m${row.id}"` } : null;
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

function makeOwner() {
  const key = newKey();
  const salt = randomBytes(16);
  sql.setMeta.run('owner', JSON.stringify({ salt: salt.toString('hex'), hash: hashKey(key, salt).toString('hex') }));
  writeFileSync(
    KEY_NOTE,
    `Owner key / مفتاح المالك\n\n    ${key}\n\nEnter it once in the admin panel when you publish. Keep it private.\nYou may delete this file after you have noted the key.\nيُكتب مرة واحدة في لوحة الإدارة عند النشر. احتفظ به لنفسك، ويمكنك حذف هذا الملف بعد حفظ المفتاح.\n`,
    { mode: 0o600 },
  );
  try {
    chmodSync(KEY_NOTE, 0o600);
  } catch {
    /* a filesystem without modes */
  }
  return key;
}

if (process.argv.includes('--new-key')) {
  console.log(`New owner key: ${makeOwner()}\nAlso written to ${KEY_NOTE}`);
  process.exit(0);
}
if (!sql.getMeta.get('owner')) console.log(`\nOwner key (enter it in the admin panel): ${makeOwner()}\nAlso written to ${KEY_NOTE}\n`);

const owner = JSON.parse(sql.getMeta.get('owner').value);
/** A key that was right once is recognised by its digest, so a burst of uploads does not hash each time. */
let known = null;
function keyOk(key) {
  if (!key || key.length > 200) return false;
  const digest = createHash('sha256').update(tidy(key)).digest();
  if (known && timingSafeEqual(digest, known)) return true;
  const want = Buffer.from(owner.hash, 'hex');
  const got = hashKey(key, Buffer.from(owner.salt, 'hex'));
  if (got.length !== want.length || !timingSafeEqual(got, want)) return false;
  known = digest;
  return true;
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

// ---------------------------------------------------------------- requests

const ipOf = (req) => (TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '?';

/** The owner's requests carry the key; a wrong one counts against the address it came from. */
function ownerOnly(req, res) {
  const ip = ipOf(req);
  const wait = blocked(ip);
  if (wait) {
    json(res, 429, { error: 'too_many_tries' }, { 'Retry-After': String(wait) });
    return false;
  }
  const m = /^Bearer\s+(.+)$/i.exec(String(req.headers.authorization || ''));
  if (!m || !keyOk(m[1].trim())) {
    missed(ip);
    json(res, 401, { error: 'wrong_key' });
    return false;
  }
  return true;
}

async function handle(req, res) {
  const url = new URL(req.url || '/', 'http://x');
  const p = url.pathname;
  const get = req.method === 'GET' || req.method === 'HEAD';

  if (p.startsWith('/api/')) {
    if (p === '/api/info' && get) return json(res, 200, { app: 'menu', publish: true, database: 'sqlite' });
    if (p === '/api/login' && req.method === 'POST') return ownerOnly(req, res) ? send(res, 204) : undefined;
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
