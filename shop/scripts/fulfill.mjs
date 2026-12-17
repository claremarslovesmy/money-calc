// Every 30 min: paid PayPal orders -> CJ orders (paid from CJ balance) -> tracking back to PayPal.
// State keeps only ids, codes, amounts and statuses: no customer names or addresses are stored.
import { writeFileSync } from 'node:fs';
import { CJ, PayPal, config, p, readJson, writeJson, decodeCart } from './lib.mjs';

const cfg = config();
// "manual": no prepaid CJ wallet; each order is created unpaid and the owner pays it on CJ.
const manualPay = cfg.payMode === 'manual';
const { CJ_API_KEY, PAYPAL_SECRET } = process.env;
// The client ID is public and lives in config.json; only the secret has to come from the environment.
const PAYPAL_CLIENT_ID = cfg.paypalClientId || process.env.PAYPAL_CLIENT_ID;
if (!CJ_API_KEY || !PAYPAL_CLIENT_ID || !PAYPAL_SECRET) {
  console.log('CJ_API_KEY / PAYPAL_CLIENT_ID / PAYPAL_SECRET not all set: skipping fulfillment.');
  process.exit(0);
}
const cj = new CJ(CJ_API_KEY);
const pp = new PayPal(PAYPAL_CLIENT_ID, PAYPAL_SECRET);
const codes = readJson(p('data/codes.json'), {});
const state = readJson(p('state/orders.json'), {});
const alerts = [];
const allowed = [].concat(cfg.shipTo);
const now = new Date();
const iso = (d) => d.toISOString().replace(/\.\d+Z$/, '-0000');

// 1. New paid orders.
const tx = await pp.transactions(iso(new Date(now - 7 * 864e5)), iso(now));
for (const t of tx.transaction_details || []) {
  const info = t.transaction_info || {};
  const id = info.transaction_id;
  const cart = decodeCart(info.custom_field);
  const paid = parseFloat(info.transaction_amount?.value);
  if (!id || !cart || !(paid > 0)) continue;
  const prev = state[id];
  if (prev && !(prev.status === 'failed' && prev.attempts < 3)) continue;

  const rec = prev || { cart: info.custom_field, paid, currency: info.transaction_amount.currency_code, attempts: 0, createdAt: now.toISOString() };
  const items = cart.map((c) => ({ ...c, ...codes[c.code] }));
  const expected = +items.reduce((s, i) => s + (i.price || 0) * i.qty, 0).toFixed(2);
  const addr = t.shipping_info?.address || {};
  const problem =
    items.some((i) => !i.vid) ? 'unknown product code in cart' :
    rec.currency !== cfg.currency ? `currency ${rec.currency}` :
    paid + 0.01 < expected ? `paid ${paid} < expected ${expected}` :
    !allowed.includes(addr.country_code) ? `ship-to country ${addr.country_code || 'missing'} not served` : null;
  if (problem) {
    state[id] = { ...rec, status: 'needs_review', reason: problem };
    alerts.push(`PayPal ${id}: ${problem}. Refund it in PayPal or fulfil by hand.`);
    continue;
  }

  const phone = t.payer_info?.phone_number?.national_number || '';
  try {
    rec.attempts++;
    const r = await cj.createOrder({
      orderNumber: `PP-${id}`,
      shippingCountryCode: addr.country_code, shippingCountry: addr.country_code,
      shippingProvince: addr.state || addr.city, shippingCity: addr.city,
      shippingAddress: addr.line1, shippingAddress2: addr.line2 || '',
      shippingZip: addr.postal_code || '', shippingPhone: phone,
      shippingCustomerName: t.shipping_info?.name || [t.payer_info?.payer_name?.given_name, t.payer_info?.payer_name?.surname].join(' '),
      email: t.payer_info?.email_address || '',
      logisticName: items[0].logisticName, fromCountryCode: cfg.shipFrom,
      products: items.map((i) => ({ vid: i.vid, quantity: i.qty })),
      // wallet: CJ deducts the balance now. manual: the order is only created and the owner pays it on CJ by card.
      payType: manualPay ? 3 : 2, remark: 'auto',
    });
    state[id] = { ...rec, status: manualPay ? 'awaiting_payment' : 'ordered', cjOrderId: r.orderId, cjCost: r.actualPayment ?? null, orderedAt: now.toISOString() };
    if (manualPay) alerts.push(`New order: CJ order ${r.orderId} (PayPal ${id}) is waiting for payment. Pay it at https://cjdropshipping.com/myCJ.html#/orders so it ships.`);
    console.log(`${manualPay ? 'Created (unpaid)' : 'Ordered'} ${id} -> CJ ${r.orderId}`);
  } catch (e) {
    const low = /balance|insufficient|余额/i.test(e.message);
    if (low) rec.attempts--; // keep retrying until the wallet is topped up
    if (low && !rec.lowAlert) { rec.lowAlert = true; alerts.push(`CJ balance too low to pay order for PayPal ${id}. Top up the CJ wallet; it retries automatically every hour.`); }
    state[id] = { ...rec, status: 'failed', error: e.message.slice(0, 300) };
    if (!low && rec.attempts >= 3) alerts.push(`PayPal ${id}: CJ order failed 3 times: ${e.message.slice(0, 200)}`);
  }
}

// 2. Tracking numbers back to PayPal (buyer sees them in PayPal; also protects seller from INR disputes).
for (const [id, o] of Object.entries(state)) {
  if (id === '_meta' || !['ordered', 'awaiting_payment'].includes(o.status) || !o.cjOrderId) continue;
  try {
    const d = await cj.orderDetail(o.cjOrderId);
    const track = d?.trackNumber || d?.trackingNumber;
    // An unpaid order ships nothing, so remind once a day until it is paid.
    if (o.status === 'awaiting_payment' && !track && (!o.remindedAt || now - new Date(o.remindedAt) > 864e5) && now - new Date(o.orderedAt) > 864e5) {
      alerts.push(`CJ order ${o.cjOrderId} (PayPal ${id}) is still unpaid. Pay it on CJ or refund the buyer in PayPal.`);
      o.remindedAt = now.toISOString();
    }
    if (track) {
      await pp.addTracking(id, track, d.logisticName || 'CJPacket');
      Object.assign(o, { status: 'shipped', tracking: track, shippedAt: now.toISOString() });
      console.log(`Shipped ${id}: ${track}`);
    } else if (now - new Date(o.orderedAt) > 10 * 864e5) {
      if (!o.lateAlert) alerts.push(`CJ order ${o.cjOrderId} (PayPal ${id}) has no tracking after 10 days.`);
      o.lateAlert = true;
    }
  } catch (e) { console.warn(`tracking ${id}: ${e.message}`); }
}

// 3. Warn before the CJ wallet runs dry (at most once a day).
try {
  const bal = Number((await cj.balance())?.amount);
  const meta = (state._meta ||= {});
  if (Number.isFinite(bal)) {
    // Flipping this file redeploys the site with checkout on or off.
    const canSell = manualPay || bal >= (cfg.minBalanceToSellUsd ?? 20);
    if (readJson(p('data/status.json'), {}).canSell !== canSell) writeJson(p('data/status.json'), { canSell });
    console.log(`CJ balance $${bal.toFixed(2)}: checkout ${canSell ? 'on' : 'off'}`);
  }
  if (!manualPay && Number.isFinite(bal) && bal < (cfg.lowBalanceUsd ?? 30) && (!meta.lowBalanceAt || now - new Date(meta.lowBalanceAt) > 864e5)) {
    alerts.push(`CJ wallet balance is $${bal.toFixed(2)}. Top it up so new orders keep shipping automatically.`);
    meta.lowBalanceAt = now.toISOString();
  }
} catch (e) { console.warn(`balance check: ${e.message}`); }

// 4. Running sales summary (state/report.md), by month.
const months = {};
for (const [id, o] of Object.entries(state)) {
  if (id === '_meta' || !['ordered', 'awaiting_payment', 'shipped'].includes(o.status)) continue;
  const m = (months[(o.orderedAt || o.createdAt).slice(0, 7)] ||= { n: 0, sales: 0, cost: 0, fees: 0 });
  m.n++; m.sales += o.paid; m.cost += Number(o.cjCost) || 0; m.fees += o.paid * cfg.pricing.paypalPct + cfg.pricing.paypalFixedUsd;
}
writeFileSync(p('state/report.md'), '# Sales report\n\n| Month | Orders | Sales | CJ cost | PayPal fees (est.) | Profit (est.) |\n|---|---|---|---|---|---|\n' +
  Object.keys(months).sort().reverse().map((k) => { const m = months[k]; return `| ${k} | ${m.n} | $${m.sales.toFixed(2)} | $${m.cost.toFixed(2)} | $${m.fees.toFixed(2)} | $${(m.sales - m.cost - m.fees).toFixed(2)} |`; }).join('\n') + '\n');

writeJson(p('state/orders.json'), state);
writeFileSync(p('state/alerts.txt'), alerts.join('\n'));
const counts = Object.entries(state).filter(([k]) => k !== '_meta').map(([, o]) => o).reduce((m, o) => ((m[o.status] = (m[o.status] || 0) + 1), m), {});
console.log('Order states:', JSON.stringify(counts), alerts.length ? `| ${alerts.length} alert(s)` : '');
