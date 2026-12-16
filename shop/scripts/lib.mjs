// Shared helpers: config, pricing, product codes, HTTP clients for CJ and PayPal.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const p = (...a) => path.join(ROOT, ...a);

export const readJson = (f, fallback) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : fallback);
export const writeJson = (f, v) => writeFileSync(f, JSON.stringify(v, null, 2) + '\n');
export const config = () => readJson(p('config.json'));

// Short, stable code per CJ variant so a whole cart fits in PayPal's 127-char custom_id.
export const variantCode = (vid) => createHash('sha1').update(String(vid)).digest('base64url').slice(0, 6);

// Selling price covering product + shipping + PayPal fees with a markup and a profit floor.
export function priceFor(costUsd, shipUsd, pr) {
  const landed = costUsd + shipUsd;
  let price = Math.max(landed * pr.markup, landed + pr.minProfitUsd);
  price = (price + pr.paypalFixedUsd) / (1 - pr.paypalPct);
  return Math.ceil(price) - 1 + pr.roundTo; // e.g. 23.40 -> 23.99
}

export const profitFor = (price, costUsd, shipUsd, pr) =>
  +(price * (1 - pr.paypalPct) - pr.paypalFixedUsd - costUsd - shipUsd).toFixed(2);

// "abc123*2,def456*1" <-> [{code, qty}]
export const encodeCart = (items) => items.map((i) => `${i.code}*${i.qty}`).join(',');
export function decodeCart(s) {
  if (!s || !/^[A-Za-z0-9_-]{6}\*\d{1,2}(,[A-Za-z0-9_-]{6}\*\d{1,2})*$/.test(s)) return null;
  return s.split(',').map((x) => { const [code, q] = x.split('*'); return { code, qty: +q }; });
}

async function http(method, url, { headers = {}, body, form } = {}) {
  const res = await fetch(url, {
    method,
    headers: { ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : body ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: form ? new URLSearchParams(form) : body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  if (!res.ok) throw new Error(`${method} ${url} -> ${res.status}: ${text.slice(0, 300)}`);
  return data;
}

export class CJ {
  constructor(apiKey, base = process.env.CJ_BASE || 'https://developers.cjdropshipping.com/api2.0/v1') {
    this.apiKey = apiKey; this.base = base; this.token = null;
  }
  async call(method, pathq, body) {
    if (!this.token) {
      const r = await http('POST', `${this.base}/authentication/getAccessToken`, { body: { apiKey: this.apiKey } });
      if (!r.result && r.code !== 200) throw new Error(`CJ auth failed: ${r.message}`);
      this.token = r.data.accessToken;
    }
    await new Promise((s) => setTimeout(s, +(process.env.CJ_DELAY_MS ?? 1100))); // QPS=1
    const r = await http(method, `${this.base}/${pathq}`, { headers: { 'CJ-Access-Token': this.token }, body });
    if (r.result === false || (r.code && r.code !== 200)) throw new Error(`CJ ${pathq}: ${r.code} ${r.message}`);
    return r.data;
  }
  search(keyWord, size = 20, page = 1) {
    const q = new URLSearchParams({ keyWord, page: String(page), size: String(size), orderBy: '1', sort: 'desc', countryCode: 'CN' });
    return this.call('GET', `product/listV2?${q}`);
  }
  detail(pid) { return this.call('GET', `product/query?pid=${encodeURIComponent(pid)}`); }
  freight(from, to, vid) {
    return this.call('POST', 'logistic/freightCalculate', { startCountryCode: from, endCountryCode: to, products: [{ vid, quantity: 1 }] });
  }
  createOrder(o) { return this.call('POST', 'shopping/order/createOrderV2', o); }
  orderDetail(orderId) { return this.call('GET', `shopping/order/getOrderDetail?orderId=${encodeURIComponent(orderId)}`); }
  balance() { return this.call('GET', 'shopping/pay/getBalance'); }
}

export class PayPal {
  constructor(id, secret, base = process.env.PAYPAL_BASE || 'https://api-m.paypal.com') {
    this.id = id; this.secret = secret; this.base = base; this.token = null;
  }
  async auth() {
    if (this.token) return;
    const r = await http('POST', `${this.base}/v1/oauth2/token`, {
      headers: { Authorization: 'Basic ' + Buffer.from(`${this.id}:${this.secret}`).toString('base64') },
      form: { grant_type: 'client_credentials' },
    });
    this.token = r.access_token;
  }
  async call(method, pathq, body) {
    await this.auth();
    return http(method, `${this.base}${pathq}`, { headers: { Authorization: `Bearer ${this.token}` }, body });
  }
  transactions(start, end) {
    const q = new URLSearchParams({ start_date: start, end_date: end, fields: 'all', transaction_status: 'S', page_size: '500' });
    return this.call('GET', `/v1/reporting/transactions?${q}`);
  }
  addTracking(transaction_id, tracking_number, carrier_name_other) {
    return this.call('POST', '/v1/shipping/trackers-batch', {
      trackers: [{ transaction_id, tracking_number, status: 'SHIPPED', carrier: 'OTHER', carrier_name_other }],
    });
  }
}
