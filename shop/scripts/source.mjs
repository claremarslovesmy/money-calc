// Daily: find products on CJ for the store's niche, price them, and write data/products.json.
// Needs CJ_API_KEY. Without it, does nothing (the storefront stays in "coming soon" mode).
import { CJ, config, p, readJson, writeJson, variantCode, priceFor, profitFor } from './lib.mjs';

const cfg = config();
const key = process.env.CJ_API_KEY;
if (!key) { console.log('CJ_API_KEY not set: skipping sourcing.'); process.exit(0); }

const cj = new CJ(key);
const s = cfg.sourcing;
const old = readJson(p('data/products.json'), { products: [] }).products;
const seen = new Set();
const out = [];

const firstPart = (str) => String(str || '').split(/[;,]/)[0].trim();
const days = (aging) => Math.max(...String(aging || '99').split('-').map(Number).filter(Number.isFinite));

const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
const titles = new Set();
// Words are compared without a plural ending, so "pets" is caught by "pet" and "earbuds" by "earbud".
const stem = (x) => (x.length > 3 ? x.replace(/(es|s)$/, '') : x);
const words = (name) => String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ');
// A product must actually be the thing the keyword names: CJ search returns loose matches.
function relevant(name, n) {
  const w = new Set(words(name).map(stem));
  const has = (x) => w.has(stem(x));
  return (n.all || []).every(has) && (!n.any || n.any.some(has)) && !(n.none || []).some(has);
}

for (const n of cfg.niche) {
  const kw = n.q;
  // The supplier's search is loose, so each category reads several result pages and phrasings.
  const list = [];
  for (const query of n.search || [kw]) {
    for (let page = 1; page <= (s.searchPages || 1); page++) {
      try {
        const d = await cj.search(query, s.searchSize || 50, page);
        const got = (d.content || []).flatMap((c) => c.productList || []);
        list.push(...got);
        if (got.length < (s.searchSize || 50)) break;
      } catch (e) { console.warn(`search "${query}" page ${page} failed: ${e.message}`); break; }
    }
  }
  if (!list.length) continue;

  let taken = 0;
  for (const item of list) {
    if (taken >= s.perKeyword || out.length >= s.maxProducts) break;
    if (seen.has(item.id) || blocked(item.nameEn) || !relevant(item.nameEn, n)) continue;
    const cost0 = parseFloat(firstPart(item.sellPrice));
    if (!(cost0 >= s.minCostUsd && cost0 <= s.maxCostUsd)) continue;
    try {
      const d = await cj.detail(item.id);
      if (blocked(d.productNameEn) || !relevant(d.productNameEn, n)) continue;
      const desc = cleanDescription(d.description);
      if (claimsBrand(desc)) continue;
      const tkey = words(d.productNameEn).slice(0, 6).join(' ');
      if (titles.has(tkey)) continue; // same listing under another id
      const variants = (d.variants || []).filter((v) => v.variantSellPrice > 0).slice(0, 8);
      if (!variants.length) continue;
      const fr = (await cj.freight(cfg.shipFrom, cfg.shipTo, variants[0].vid)) || [];
      // CJ lists US taxes and customs clearance next to the postage; what we pay is all of them together.
      const shipCost = (f) => Math.max(num(f.totalPostageFee), num(f.logisticPrice) + num(f.taxesFee) + num(f.clearanceOperationFee));
      const opt = fr.filter((f) => days(f.logisticAging) <= s.maxShippingDays)
        .map((f) => ({ ...f, postageOnly: num(f.logisticPrice), logisticPrice: Math.round(shipCost(f) * 100) / 100 }))
        .sort((a, b) => a.logisticPrice - b.logisticPrice)[0];
      if (!opt || opt.logisticPrice > (s.maxShipUsd ?? Infinity)) continue;
      const vs = variants.map((v) => {
        const price = priceFor(v.variantSellPrice, opt.logisticPrice, cfg.pricing);
        return {
          code: variantCode(v.vid), vid: v.vid, name: v.variantKey || v.variantNameEn || 'Default',
          cost: v.variantSellPrice, price, profit: profitFor(price, v.variantSellPrice, opt.logisticPrice, cfg.pricing),
          image: v.variantImage || null,
        };
      });
      const sellable = vs.filter((v) => v.price <= (s.maxPriceUsd ?? Infinity));
      if (!sellable.length) continue;
      vs.length = 0; vs.push(...sellable);
      titles.add(tkey);
      let images = d.productImageSet || [];
      if (typeof images === 'string') { try { images = JSON.parse(images); } catch { images = [images]; } }
      out.push({
        pid: d.pid, slug: slugify(d.productNameEn) + '-' + String(d.pid).slice(-4).toLowerCase(),
        title: cleanTitle(d.productNameEn), keyword: kw, category: d.categoryName || kw,
        image: d.bigImage || item.bigImage, images: [d.bigImage, ...images].filter(Boolean).slice(0, 6),
        description: desc.slice(0, 1500),
        shipping: { logisticName: opt.logisticName, costUsd: opt.logisticPrice, postageUsd: opt.postageOnly, days: opt.logisticAging },
        variants: vs, updatedAt: new Date().toISOString(),
      });
      seen.add(item.id); taken++;
    } catch (e) { console.warn(`product ${item.id} skipped: ${e.message}`); }
  }
}

// If CJ was unreachable this run, keep yesterday's catalog instead of wiping the store.
if (!out.length && old.length) { console.log('No products fetched; keeping previous catalog.'); process.exit(0); }
writeJson(p('data/products.json'), { generatedAt: new Date().toISOString(), products: out });

// Products dropped from the catalog keep a 'no longer available' page for 30 days, so links
// that Google or shoppers still hold do not hit a 404 while the feed catches up.
const keep = Date.now() - 30 * 864e5, live = new Set(out.map((x) => x.slug));
const retired = readJson(p('data/retired.json'), { products: [] }).products.filter((x) => Date.parse(x.retiredAt) > keep && !live.has(x.slug));
const known = new Set(retired.map((x) => x.slug));
for (const x of old) if (!live.has(x.slug) && !known.has(x.slug)) retired.push({ slug: x.slug, title: x.title, keyword: x.keyword, image: x.image, retiredAt: new Date().toISOString() });
writeJson(p('data/retired.json'), { products: retired });
// Every variant ever listed, so orders placed before a catalog refresh can still be fulfilled.
const codes = readJson(p('data/codes.json'), {});
for (const pr of out) for (const v of pr.variants)
  codes[v.code] = { vid: v.vid, pid: pr.pid, title: pr.title, variant: v.name, price: v.price, logisticName: pr.shipping.logisticName };
writeJson(p('data/codes.json'), codes);
const removed = old.filter((o) => !seen.has(o.pid)).length;
console.log(`Catalog: ${out.length} products (${removed} delisted since last run).`);

// Skips trademarked brands (takedowns, PayPal disputes) and items with safety or shipping restrictions.
function blocked(name) {
  const t = ` ${String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
  return (cfg.sourcing.blockWords || []).some((w) => t.includes(` ${w} `));
}
function slugify(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60); }
// Supplier titles carry filler ("Best-selling") and holes where a brand name was removed ("Compatible With ,").
function cleanTitle(s) {
  return String(s).replace(/best[- ]selling/gi, ' ').replace(/(compatible with|suitable for)\s*(?=[,.]|$)/gi, ' ')
    .replace(/\s+([,.])/g, '$1').replace(/^[\s,.-]+/, '').replace(/\s+/g, ' ').trim().slice(0, 90);
}
// Supplier text is written for wholesalers: carton sizes, shipping weights and a dangling "Product Image:" label.
function cleanDescription(html) {
  return stripHtml(String(html || ''))
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/(packaging dimensions|carton dimensions|carton size|volume|gross weight per carton|gross weight per unit|quantity per carton)\s*[:：]\s*[\d.*x× ]+(mm|cm|m³|m3|kg|g|pcs)?/gi, ' ')
    .replace(/(product\s+)?(image|photo|picture)s?\s*[:：]?\s*$/i, ' ')
    .replace(/\s+/g, ' ').trim();
}
// "Model: <brand> ..." or "Brand: <brand>" in the text means the item is sold as that brand's product.
function claimsBrand(text) {
  const m = String(text).toLowerCase().match(/\b(brand|model)\s*[:：]\s*([a-z0-9]+)/g) || [];
  return m.some((x) => (cfg.sourcing.blockWords || []).includes(x.replace(/.*[:：]\s*/, '')));
}
function stripHtml(s) { return s.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim(); }
