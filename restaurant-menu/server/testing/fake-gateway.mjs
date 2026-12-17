// A stand-in for the payment company, for tests: the three Checkout Session calls the menu
// server makes (create, retrieve, expire) with the checks the real one applies to them, and
// signed "session completed" messages. No money, no network beyond this machine.
import http from 'node:http';
import crypto from 'node:crypto';

export function startFake({ port, key, whsec }) {
  const sessions = new Map();
  const calls = [];
  /** For tests: `delay` makes opening a page slow (ms); `failExpire` makes closing one fail, as an outage would. */
  const knobs = { delay: 0, failExpire: false };
  const srv = http.createServer(async (req, res) => {
    let body = '';
    for await (const c of req) body += c;
    const url = new URL(req.url, 'http://x');
    const send = (status, obj) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(obj));
    };
    if (!url.pathname.startsWith('/v1/')) return send(404, {});
    calls.push({ method: req.method, path: url.pathname, body, auth: req.headers.authorization });
    if (req.headers.authorization !== `Bearer ${key}`) return send(401, { error: { type: 'invalid_request_error', message: 'Invalid API Key provided' } });

    if (req.method === 'POST' && url.pathname === '/v1/checkout/sessions') {
      if (!String(req.headers['content-type']).startsWith('application/x-www-form-urlencoded')) return send(400, { error: { message: 'content type' } });
      const p = new URLSearchParams(body);
      const amount = Number(p.get('line_items[0][price_data][unit_amount]'));
      const currency = p.get('line_items[0][price_data][currency]');
      const exp = Number(p.get('expires_at'));
      const now = Date.now() / 1000;
      const bad = [];
      if (p.get('mode') !== 'payment') bad.push('mode');
      if (!Number.isInteger(amount) || amount < 200) bad.push('amount below the minimum');
      if (currency !== 'aed') bad.push('currency');
      if (Number(p.get('line_items[0][quantity]')) !== 1) bad.push('quantity');
      if (!p.get('line_items[0][price_data][product_data][name]')) bad.push('product name');
      if (!/^https?:\/\/\S+$/.test(p.get('success_url') || '')) bad.push('success_url');
      if (!/^https?:\/\/\S+$/.test(p.get('cancel_url') || '')) bad.push('cancel_url');
      if (!(exp - now >= 30 * 60 && exp - now <= 24 * 3600)) bad.push('expires_at');
      if (bad.length) return send(400, { error: { type: 'invalid_request_error', message: `Invalid: ${bad.join(', ')}` } });
      if (knobs.delay) await new Promise((r) => setTimeout(r, knobs.delay));
      const id = `cs_test_${crypto.randomBytes(14).toString('hex')}`;
      const s = {
        id,
        object: 'checkout.session',
        url: `https://checkout.stripe.test/c/pay/${id}`,
        status: 'open',
        payment_status: 'unpaid',
        amount_total: amount,
        currency,
        success_url: p.get('success_url'),
        cancel_url: p.get('cancel_url'),
        client_reference_id: p.get('client_reference_id'),
        expires_at: exp,
        title: p.get('line_items[0][price_data][product_data][name]'),
      };
      sessions.set(id, s);
      return send(200, s);
    }
    const m = /^\/v1\/checkout\/sessions\/([^/]+)(\/expire)?$/.exec(url.pathname);
    if (m) {
      const s = sessions.get(decodeURIComponent(m[1]));
      if (!s) return send(404, { error: { type: 'invalid_request_error', message: `No such checkout.session: ${m[1]}` } });
      if (m[2]) {
        if (req.method !== 'POST') return send(405, { error: { message: 'method' } });
        if (knobs.failExpire) return send(500, { error: { type: 'api_error', message: 'Something went wrong on our end' } });
        if (s.status !== 'open') return send(400, { error: { type: 'invalid_request_error', message: 'Only Checkout Sessions with a status in ["open"] can be expired.' } });
        s.status = 'expired';
      } else if (req.method !== 'GET') return send(405, { error: { message: 'method' } });
      return send(200, s);
    }
    return send(404, { error: { message: 'Unrecognized request URL' } });
  });

  const sign = (payload, { secret = whsec, at = Math.floor(Date.now() / 1000) } = {}) => `t=${at},v1=${crypto.createHmac('sha256', secret).update(`${at}.${payload}`).digest('hex')}`;
  /** Send the menu server a message, as the company would. Gives its answer's status. */
  async function hook(hookUrl, type, object, opts = {}) {
    const payload = JSON.stringify({ id: `evt_${crypto.randomBytes(8).toString('hex')}`, object: 'event', type, data: { object } });
    const res = await fetch(hookUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Stripe-Signature': opts.signature ?? sign(payload, opts) }, body: payload });
    return res.status;
  }
  return {
    sessions,
    calls,
    knobs,
    sign,
    hook,
    last: () => [...sessions.values()].pop(),
    /** The guest pays on the page. `amount`: the company reports another amount than the page was for. */
    async pay(id, { hookUrl, amount } = {}) {
      const s = sessions.get(id);
      if (!s) throw new Error(`no session ${id}`);
      if (s.status !== 'open') throw new Error(`session is ${s.status}: it cannot be paid`);
      s.status = 'complete';
      s.payment_status = 'paid';
      if (amount !== undefined) s.amount_total = amount;
      return hookUrl ? hook(hookUrl, 'checkout.session.completed', s) : 0;
    },
    /** The page's half hour runs out. */
    async lapse(id, { hookUrl } = {}) {
      const s = sessions.get(id);
      s.status = 'expired';
      return hookUrl ? hook(hookUrl, 'checkout.session.expired', s) : 0;
    },
    listen: () => new Promise((r) => srv.listen(port, '127.0.0.1', r)),
    close: () => new Promise((r) => srv.close(r)),
  };
}
