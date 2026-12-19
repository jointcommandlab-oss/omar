// Injected before the page loads: a stand-in for Claude's artifact runtime.
// Config comes from window.__mock = { owner, signedIn, ai } set by the test.
(() => {
  const cfg = Object.assign({ owner: true, signedIn: true, ai: true }, window.__mockCfg || {});
  const log = (window.__calls = []);
  const listeners = {};
  const read = (path) => { const v = localStorage.getItem('mockdb:' + path); return v ? JSON.parse(v) : undefined; };
  const snap = (path, pending) => {
    const d = read(path);
    return { id: path.split('/').pop(), exists: d !== undefined, data: () => (d === undefined ? undefined : Object.freeze(JSON.parse(JSON.stringify(d)))), metadata: { fromCache: false, hasPendingWrites: !!pending } };
  };
  const emit = (path, pending) => (listeners[path] || []).forEach((fn) => fn(snap(path, pending)));
  window.addEventListener('storage', (e) => { if (e.key && e.key.startsWith('mockdb:')) emit(e.key.slice(7), false); });
  const db = {
    doc(path) {
      return {
        id: path.split('/').pop(), path,
        async get() { return snap(path); },
        async set(data) {
          if (!cfg.owner) throw { code: 'invalid_argument', message: 'below level' };
          const s = JSON.stringify(data);
          if (s.length > 256 * 1024) throw { code: 'invalid_argument', message: 'too big' };
          log.push(['set', path, s.length]);
          localStorage.setItem('mockdb:' + path, s);
          emit(path, true);
          await new Promise((r) => setTimeout(r, 30));
          emit(path, false);
        },
        onSnapshot(next) {
          (listeners[path] = listeners[path] || []).push(next);
          setTimeout(() => next(snap(path)), 20);
          return () => { listeners[path] = listeners[path].filter((f) => f !== next); };
        },
      };
    },
  };
  let n = 0;
  const assets = { async upload(blob) { n++; log.push(['upload', blob.type, blob.size]); return { id: 'a' + n, url: URL.createObjectURL(blob) }; } };
  const user = { async isOwner() { return !!cfg.owner; }, async id() { return 'u1'; } };
  const artifact = { async publish(html) { log.push(['publish', html.length]); window.__publishedHtml = html; return { version: 'v2' }; } };
  const reply = 'أنصحك بـ [[i-iced-spanish-latte]] مع [[i-cheesecake-pistachio]] — توازن حلو بين القهوة والحلا.';
  const sample = async (input, opts = {}) => {
    log.push(['sample', JSON.stringify(input).length, opts.modelTier]);
    let text = '';
    for (const ch of reply.match(/.{1,6}/gs)) {
      if (opts.signal && opts.signal.aborted) throw { code: 'aborted' };
      text += ch; opts.onText && opts.onText({ text, delta: ch });
      await new Promise((r) => setTimeout(r, 10));
    }
    return { text, truncated: false };
  };
  sample.json = async (prompt, opts = {}) => {
    log.push(['json', opts.images ? opts.images.length : 0]);
    if (opts.images) {
      const out = { items: [
        { name: { ar: 'آيس سبانش لاتيه', en: 'Iced Spanish Latte' }, description: { ar: 'إسبريسو مع حليب مكثف', en: 'Espresso with condensed milk' }, price: 19, category: 'c-iced', allergens: ['dairy'], badges: [], icon: 'coffee' },
        { name: { ar: 'بيتزا مارغريتا', en: 'Margherita pizza' }, description: { ar: 'صلصة طماطم وموزاريلا وريحان', en: 'Tomato sauce, mozzarella and basil' }, price: 32, category: 'new:pizza', allergens: ['gluten', 'dairy'], badges: ['vegetarian'], icon: 'pizza' },
      ], newCategories: [{ key: 'pizza', name: { ar: 'البيتزا', en: 'Pizza' }, menu: 'm-food' }], newMenus: [], unreadable: [] };
      const s = JSON.stringify(out);
      opts.onText && opts.onText({ text: s, delta: s });
      return out;
    }
    if (typeof prompt === 'string' && prompt.includes('Rewrite this menu item'))
      return { name: { ar: 'برجر لحم بالجبن', en: 'Beef cheeseburger' }, description: { ar: 'لحم بقري مشوي مع جبن شيدر', en: 'Grilled beef with cheddar' }, allergens: ['gluten', 'dairy'], badges: [], icon: 'burger' };
    return [];
  };
  sample.limits = async () => (cfg.ai ? { images: { maxCount: 10, maxInputBytes: 5e6, mediaTypes: ['image/jpeg', 'image/png', 'image/webp'] } } : {});
  // Saved files are kept so a test can read their bytes back.
  window.__saved = [];
  const downloads = { async save(r) { const size = r.data instanceof Blob ? r.data.size : String(r.data).length; window.__saved.push({ filename: r.filename, data: r.data }); log.push(['download', r.filename, size]); return { status: 'saved' }; } };
  // Sharing state as the platform reports it to the page: cfg.access is 'owner' until the owner makes the link public.
  const ui = { async share(o) { setTimeout(() => o.change({ action: 'share', access: cfg.access || 'owner', label: 'Share', open: false }), 20); return { async set() {}, release() {} }; } };
  const caps = cfg.signedIn ? { db, assets, user, downloads, ui: cfg.owner ? ui : null, artifact: cfg.owner ? artifact : null, sample: cfg.ai ? sample : null } : {};
  window.claude = { use: async (name) => { await new Promise((r) => setTimeout(r, 30)); return caps[name] || null; } };
})();
