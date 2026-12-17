// Prices for listing the CJ catalog on eBay.com.
// eBay takes a final value fee (13.6% in most categories) plus $0.40 per order,
// so the shop price (built for PayPal fees) is not reused. Each item is priced
// to keep at least minProfitUsd after fees; items whose price would exceed
// maxPriceUsd are left out, since eBay buyers can find them cheaper.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const fee = 0.136, perOrder = 0.40, minProfitUsd = 4, minMargin = 0.18, maxPriceUsd = 39.99;
const products = JSON.parse(readFileSync(join(root, 'data/products.json'), 'utf8'));
const list = products.products || products;

const out = [];
for (const x of list) {
  for (const v of x.variants) {
    const landed = v.cost + (x.shipping?.costUsd || 0);
    // price * (1 - fee - minMargin) >= landed + perOrder, and profit >= minProfitUsd
    const need = Math.max((landed + perOrder + minProfitUsd) / (1 - fee), (landed + perOrder) / (1 - fee - minMargin));
    const price = Math.ceil(need) - 0.01;
    if (price > maxPriceUsd) continue;
    const profit = +(price * (1 - fee) - perOrder - landed).toFixed(2);
    out.push({ pid: x.pid, vid: v.vid, sku: v.code, title: x.title.trim(), variant: v.name, keyword: x.keyword, landedUsd: +landed.toFixed(2), ebayPriceUsd: price, profitUsd: profit, shipDays: x.shipping?.days });
  }
}
writeFileSync(join(root, 'data/ebay.json'), JSON.stringify({ updatedAt: new Date().toISOString(), fee, perOrder, items: out }, null, 2) + '\n');
console.log(`eBay: ${out.length} variants priced from ${list.length} products`);
