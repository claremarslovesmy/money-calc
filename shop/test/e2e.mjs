// End-to-end test against fake CJ + PayPal servers: source -> build -> fulfill -> tracking.
// Run: node shop/test/e2e.mjs
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { priceFor, profitFor, decodeCart, variantCode } from '../scripts/lib.mjs';

const SHOP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const shopCfg = JSON.parse(readFileSync(path.join(SHOP, 'config.json')));
const pr = shopCfg.pricing;
const manual = shopCfg.payMode === 'manual'; // owner pays each CJ order by card instead of a prepaid wallet

// Unit checks
assert.ok(profitFor(priceFor(10, 4, pr), 10, 4, pr) >= pr.minProfitUsd, 'profit floor holds');
assert.ok(profitFor(priceFor(40, 6, pr), 40, 6, pr) > 0, 'expensive item still profitable');
assert.equal(String(priceFor(10, 4, pr)).slice(-3), '.99');
assert.deepEqual(decodeCart('abcdef*2,ghijkl*1'), [{ code: 'abcdef', qty: 2 }, { code: 'ghijkl', qty: 1 }]);
assert.equal(decodeCart('bad'), null);
assert.equal(decodeCart('abcdef*2;drop'), null);

// Fake APIs
const calls = []; let detailCalls = 0;
const products = [1, 2, 3].map((n) => ({ id: `PID${n}`, nameEn: `Laptop Stand ${n}`, bigImage: `https://img/${n}.jpg`, sellPrice: `${5 * n}.00` }));
products.push({ id: 'PIDY', nameEn: 'Makeup Brush Cleaner', bigImage: 'https://img/y.jpg', sellPrice: '9.00' });
products.push({ id: 'PIDX', nameEn: 'Stand for Apple MacBook', bigImage: 'https://img/x.jpg', sellPrice: '9.00' });
const server = http.createServer((req, res) => {
  let body = ''; req.on('data', (c) => (body += c)); req.on('end', () => {
    const u = new URL(req.url, 'http://x'); calls.push({ path: u.pathname, body: body && JSON.parse(body.startsWith('{') ? body : '{}') });
    const ok = (data) => res.end(JSON.stringify({ code: 200, result: true, data }));
    if (u.pathname.endsWith('/getAccessToken')) return ok({ accessToken: 'tok' });
    if (u.pathname.endsWith('/product/listV2')) return ok({ content: [{ productList: u.searchParams.get('keyWord') === 'laptop stand' ? products : [] }] });
    if (u.pathname.endsWith('/product/query')) { detailCalls++; const n = u.searchParams.get('pid').slice(-1);
      return ok({ pid: `PID${n}`, productNameEn: `Aluminium Laptop Stand ${n}`, bigImage: `https://img/${n}.jpg`, productImageSet: '["https://img/x.jpg"]', description: '<p>Sturdy</p>',
        variants: [{ vid: `VID${n}a`, variantKey: 'Silver', variantSellPrice: 5 * n }, { vid: `VID${n}b`, variantKey: 'Black', variantSellPrice: 5 * n + 1 }] }); }
    if (u.pathname.endsWith('/logistic/freightCalculate')) return ok([{ logisticName: 'CJPacket Ordinary', logisticPrice: 4.2, logisticAging: '7-12' }, { logisticName: 'Slow', logisticPrice: 1, logisticAging: '20-40' }]);
    if (u.pathname.endsWith('/createOrderV2')) return ok({ orderId: 'CJ-ORDER-1', actualPayment: 9.2 });
    if (u.pathname.endsWith('/getOrderDetail')) return ok({ trackNumber: 'TRACK123', logisticName: 'CJPacket Ordinary' });
    if (u.pathname.endsWith('/shopping/pay/getBalance')) return ok({ amount: 12.5 });
    if (u.pathname === '/v1/oauth2/token') return res.end(JSON.stringify({ access_token: 'pp' }));
    if (u.pathname === '/v1/reporting/transactions') return res.end(JSON.stringify({ transaction_details: global.txns }));
    if (u.pathname === '/v1/shipping/trackers-batch') return res.end('{}');
    res.statusCode = 404; res.end('{}');
  });
});
await new Promise((r) => server.listen(0, r));
const url = `http://127.0.0.1:${server.address().port}`;

const dir = mkdtempSync(path.join(tmpdir(), 'shop-'));
cpSync(SHOP, dir, { recursive: true, filter: (s) => !s.includes('/dist') });
writeFileSync(path.join(dir, 'data/products.json'), '{"products":[]}'); writeFileSync(path.join(dir, 'data/codes.json'), '{}'); writeFileSync(path.join(dir, 'state/orders.json'), '{}');
const env = { ...process.env, CJ_API_KEY: 'k', PAYPAL_CLIENT_ID: 'i', PAYPAL_SECRET: 's', CJ_BASE: url, PAYPAL_BASE: url, CJ_DELAY_MS: '0' };
const run = (f, args = []) => new Promise((res, rej) => {
  import('node:child_process').then(({ execFile }) => execFile('node', [path.join(dir, 'scripts', f), ...args], { env }, (e, out, err) => (e ? rej(new Error(err || e.message)) : res(out))));
});

// Sourcing
console.log((await run('source.mjs')).trim());
const cat = JSON.parse(readFileSync(path.join(dir, 'data/products.json'))).products;
assert.equal(cat.length, 3, '3 products sourced; branded one blocked');
assert.ok(!cat.some((c) => /apple/i.test(c.title)));
assert.equal(cat[0].shipping.logisticName, 'CJPacket Ordinary', 'slow shipping option filtered out');
const v = cat[0].variants[0];
assert.equal(v.code, variantCode('VID1a'));
assert.ok(v.profit >= pr.minProfitUsd);

// Build
console.log((await run('build.mjs', [path.join(dir, 'dist')])).trim());
for (const f of ['index.html', 'cart.html', 'feed.xml', 'sitemap.xml', 'catalog.json', 'guides/laptop-stand.html', `p/${cat[0].slug}.html`]) assert.ok(existsSync(path.join(dir, 'dist', f)), f);
const ph = readFileSync(path.join(dir, 'dist', `p/${cat[0].slug}.html`), 'utf8');
assert.match(ph, /application\/ld\+json/); assert.match(ph, /og:image/); assert.match(ph, /BreadcrumbList/); assert.match(ph, /Pairs well with/);

// Fulfilment: one good order, one underpaid, one to an unserved country
const addr = (cc) => ({ name: 'Test Buyer', address: { line1: '1 Main St', city: 'Austin', state: 'TX', country_code: cc, postal_code: '78701' } });
global.txns = [
  { transaction_info: { transaction_id: 'T1', custom_field: `${v.code}*2`, transaction_amount: { value: (v.price * 2).toFixed(2), currency_code: 'USD' } }, shipping_info: addr('US'), payer_info: { email_address: 'b@x.com' } },
  { transaction_info: { transaction_id: 'T2', custom_field: `${v.code}*2`, transaction_amount: { value: '1.00', currency_code: 'USD' } }, shipping_info: addr('US') },
  { transaction_info: { transaction_id: 'T3', custom_field: `${v.code}*1`, transaction_amount: { value: v.price.toFixed(2), currency_code: 'USD' } }, shipping_info: addr('FR') },
  { transaction_info: { transaction_id: 'T4', transaction_amount: { value: '5.00', currency_code: 'USD' } } },
];
console.log((await run('fulfill.mjs')).trim());
let st = JSON.parse(readFileSync(path.join(dir, 'state/orders.json')));
assert.equal(st.T1.status, 'shipped', 'good order ordered and tracked in one pass');
assert.equal(st.T1.tracking, 'TRACK123');
assert.equal(st.T2.status, 'needs_review'); assert.equal(st.T3.status, 'needs_review'); assert.ok(!st.T4, 'non-shop payment ignored');
const order = calls.find((c) => c.path.endsWith('/createOrderV2')).body;
assert.deepEqual(order.products, [{ vid: 'VID1a', quantity: 2 }]); assert.equal(order.payType, manual ? 3 : 2); assert.equal(order.logisticName, 'CJPacket Ordinary');
assert.ok(!JSON.stringify(st).includes('Main St'), 'no address stored in state');
const rep = readFileSync(path.join(dir, 'state/report.md'), 'utf8'); assert.match(rep, /\| 1 \| \$/, 'report has one order');
assert.equal(JSON.parse(readFileSync(path.join(dir, 'data/status.json'))).canSell, manual, 'checkout is on only in manual mode when the wallet is low');
const alerts = readFileSync(path.join(dir, 'state/alerts.txt'), 'utf8'); assert.match(alerts, /T2/); assert.match(alerts, /T3/); if (manual) assert.match(alerts, /waiting for payment/); else assert.match(alerts, /balance is \$12.50/);

// Idempotent: second run places no new CJ orders
const before = calls.filter((c) => c.path.endsWith('/createOrderV2')).length;
await run('fulfill.mjs');
assert.equal(calls.filter((c) => c.path.endsWith('/createOrderV2')).length, before, 'no duplicate orders');

server.close();
console.log('ALL TESTS PASSED');
