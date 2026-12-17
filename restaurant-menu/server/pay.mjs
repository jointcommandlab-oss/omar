// Online payment of a table's bill, through a payment company's own page. The guest is sent
// there to pay (card, Apple Pay, Google Pay: whatever that company shows) and comes back; the
// company then tells this server, in a signed message, that the money was taken.
//
// The keys live in DATA_DIR/pay.json, written on the server by its owner
// (node server.mjs --pay-setup). They are never sent to a browser.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import path from 'node:path';

const form = (obj, prefix = '', out = new URLSearchParams()) => {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}[${k}]` : k;
    if (v && typeof v === 'object') form(v, key, out);
    else if (v !== undefined && v !== null) out.append(key, String(v));
  }
  return out;
};

/** Stripe Checkout: a page on Stripe's site, so Apple Pay needs nothing set up on ours. */
function stripe({ secretKey, webhookSecret, apiBase = 'https://api.stripe.com' }) {
  const call = async (method, url, body) => {
    const res = await fetch(apiBase + url, {
      method,
      headers: { Authorization: `Bearer ${secretKey}`, ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
      body: body ? form(body).toString() : undefined,
      signal: AbortSignal.timeout(12_000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data?.error?.message || `payment company answered ${res.status}`), { status: res.status });
    return data;
  };
  // The amount in the bill's own money. Where the company lets a guest pay in theirs, older versions
  // of its interface put the guest's amount on the page and ours under currency_conversion.
  const seen = (s) => ({
    id: s.id,
    paid: s.payment_status === 'paid',
    expired: s.status === 'expired',
    amount: s.currency_conversion?.amount_total ?? s.amount_total,
    currency: String(s.currency_conversion?.source_currency ?? s.currency ?? '').toLowerCase(),
  });
  return {
    name: 'stripe',
    live: secretKey.startsWith('sk_live_') || secretKey.startsWith('rk_live_'),
    /** The smallest amount the company takes, in fils. */
    least: 200,
    /** Open a payment page for an amount in fils. Gives its id and the address to send the guest to. */
    async create({ amount, currency, title, reference, successUrl, cancelUrl }) {
      const s = await call('POST', '/v1/checkout/sessions', {
        mode: 'payment',
        success_url: successUrl,
        cancel_url: cancelUrl,
        client_reference_id: reference,
        expires_at: Math.floor(Date.now() / 1000) + 35 * 60, // the company wants at least half an hour; a few minutes more for clocks that differ
        line_items: { 0: { quantity: 1, price_data: { currency, unit_amount: amount, product_data: { name: title } } } },
        payment_intent_data: { description: title },
      });
      if (!s.id || !s.url) throw new Error('payment company gave no page');
      return { id: s.id, url: s.url };
    },
    /** Ask the company where a payment page stands. */
    async status(id) {
      return seen(await call('GET', `/v1/checkout/sessions/${encodeURIComponent(id)}`));
    },
    /** Close a payment page that was not paid, so it cannot be paid any more. Fails when it already was. */
    async expire(id) {
      await call('POST', `/v1/checkout/sessions/${encodeURIComponent(id)}/expire`);
    },
    /** A message from the company: checked by its signature, then read. Null when it is not ours to act on. */
    webhook(headers, raw) {
      if (!webhookSecret) return null;
      const sig = String(headers['stripe-signature'] || '');
      const at = /(?:^|,)t=(\d+)/.exec(sig)?.[1];
      const given = [...sig.matchAll(/(?:^|,)v1=([0-9a-f]+)/g)].map((m) => m[1]);
      if (!at || !given.length || Math.abs(Date.now() / 1000 - Number(at)) > 300) return null;
      const want = createHmac('sha256', webhookSecret).update(`${at}.${raw.toString('utf8')}`).digest();
      const ok = given.some((g) => {
        const b = Buffer.from(g, 'hex');
        return b.length === want.length && timingSafeEqual(b, want);
      });
      if (!ok) return null;
      let event;
      try {
        event = JSON.parse(raw.toString('utf8'));
      } catch {
        return null;
      }
      const s = event?.data?.object;
      if (!s?.id || !/^checkout\.session\.(completed|async_payment_succeeded|expired)$/.test(String(event.type))) return { ignored: true };
      return seen(s);
    },
  };
}

const PROVIDERS = { stripe };

/** The payment company this server is set up with, or null when online payment is off. */
export function loadPay(dataDir) {
  const file = path.join(dataDir, 'pay.json');
  if (!existsSync(file)) return null;
  try {
    const cfg = JSON.parse(readFileSync(file, 'utf8'));
    const make = PROVIDERS[cfg.provider];
    if (!make || !cfg.secretKey) return null;
    return make({ ...cfg, apiBase: process.env.PAY_API_BASE || cfg.apiBase });
  } catch {
    return null;
  }
}

export function savePay(dataDir, cfg) {
  const file = path.join(dataDir, 'pay.json');
  writeFileSync(file, JSON.stringify(cfg, null, 1), { mode: 0o600 });
  try {
    chmodSync(file, 0o600);
  } catch {
    /* a filesystem without modes */
  }
}
