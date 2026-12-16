// Builds the static storefront from config.json + data/products.json into the given out dir.
// Usage: node build.mjs <outDir> [--demo]   (--demo uses test fixtures, for local preview only)
import { mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { config, p, readJson } from './lib.mjs';

const outDir = path.resolve(process.argv[2] || p('dist'));
const demo = process.argv.includes('--demo');
const cfg = config();
const products = readJson(demo ? p('test/fixtures/products.json') : p('data/products.json'), { products: [] }).products;
const live = !!cfg.paypalClientId && !demo && products.length > 0;
const base = demo ? '' : cfg.baseUrl;

rmSync(outDir, { recursive: true, force: true });
mkdirSync(path.join(outDir, 'p'), { recursive: true });
const put = (f, s) => writeFileSync(path.join(outDir, f), s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = (n) => `$${Number(n).toFixed(2)}`;
const minPrice = (pr) => Math.min(...pr.variants.map((v) => v.price));

function page({ title, desc, body, rel = '', canonical = '', jsonld = '' }) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ''}
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<link rel="stylesheet" href="${rel}style.css">${jsonld}</head><body>
<header class="top"><a class="brand" href="${rel}index.html">${esc(cfg.storeName)}</a>
<a class="cartlink" href="${rel}cart.html">Cart <span id="cartCount">0</span></a></header>
${demo ? '<div class="banner">Preview with sample data. Nothing here can be bought.</div>' : ''}
<main>${body}</main>
<footer><nav><a href="${rel}shipping.html">Shipping</a><a href="${rel}returns.html">Returns</a><a href="${rel}privacy.html">Privacy</a><a href="${rel}terms.html">Terms</a></nav>
<p>© ${new Date().getFullYear()} ${esc(cfg.storeName)}. Prices in ${cfg.currency}. Free tracked shipping to the United States.</p></footer>
<script>window.SHOP_REL=${JSON.stringify(rel)};</script><script src="${rel}shop.js"></script></body></html>`;
}

// Home
const cats = [...new Set(products.map((x) => x.keyword))];
const card = (x) => `<a class="card" href="p/${x.slug}.html" data-cat="${esc(x.keyword)}"><img loading="lazy" src="${esc(x.image)}" alt="${esc(x.title)}"><span class="t">${esc(x.title)}</span><span class="pr">${money(minPrice(x))}</span></a>`;
put('index.html', page({
  title: `${cfg.storeName}: ${cfg.tagline}`, desc: `${cfg.tagline}. Free tracked shipping, 30-day returns.`, canonical: `${base}/`,
  body: products.length
    ? `<section class="hero"><h1>${esc(cfg.tagline)}</h1><p>Free tracked shipping to the US · 30-day returns · Secure checkout with PayPal or card</p></section>
<div class="chips"><button data-f="">All</button>${cats.map((c) => `<button data-f="${esc(c)}">${esc(c)}</button>`).join('')}</div>
<div class="grid">${products.map(card).join('')}</div>`
    : `<section class="hero"><h1>${esc(cfg.tagline)}</h1><p>We are stocking the shelves. Opening soon.</p></section>`,
}));

// Product pages
for (const x of products) {
  const v0 = x.variants[0];
  const ld = `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org', '@type': 'Product', name: x.title, image: x.images, sku: v0.code,
    description: x.description.slice(0, 500),
    offers: { '@type': 'Offer', priceCurrency: cfg.currency, price: minPrice(x).toFixed(2), availability: 'https://schema.org/InStock', url: `${base}/p/${x.slug}.html` },
  }).replace(/</g, '\\u003c')}</script>`;
  put(`p/${x.slug}.html`, page({
    title: `${x.title} | ${cfg.storeName}`, desc: `${x.title}. ${money(minPrice(x))}, free tracked shipping in ${x.shipping.days} business days.`,
    rel: '../', canonical: `${base}/p/${x.slug}.html`, jsonld: ld,
    body: `<div class="pd"><div class="gal">${x.images.map((i, n) => `<img ${n ? 'loading="lazy"' : ''} src="${esc(i)}" alt="${esc(x.title)}">`).join('')}</div>
<div class="info"><h1>${esc(x.title)}</h1><p class="pr" id="price">${money(v0.price)}</p>
${x.variants.length > 1 ? `<label>Option <select id="variant">${x.variants.map((v) => `<option value="${v.code}" data-price="${v.price}">${esc(v.name)}</option>`).join('')}</select></label>` : `<input type="hidden" id="variant" value="${v0.code}">`}
<label>Qty <input id="qty" type="number" min="1" max="9" value="1"></label>
<button class="buy" id="add">Add to cart</button>
<ul class="perks"><li>Free tracked shipping: arrives in about ${esc(x.shipping.days)} business days after dispatch</li><li>30-day returns on damaged or not-as-described items</li><li>Pay with PayPal or any card</li></ul>
<h2>Details</h2><p class="desc">${esc(x.description) || 'See photos for details.'}</p></div></div>`,
  }));
}

// Cart / checkout
put('cart.html', page({
  title: `Cart | ${cfg.storeName}`, desc: 'Your cart',
  body: `<h1>Your cart</h1><div id="cart"></div><p class="total">Total: <b id="total">$0.00</b> · shipping included</p>
${live ? `<div id="paypal"></div><script src="https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(cfg.paypalClientId)}&currency=${cfg.currency}&components=buttons"></script>`
       : `<p class="note">Checkout is opening soon.</p>`}
<div id="done" hidden><h2>Thank you!</h2><p>Your order is confirmed. You will get a PayPal receipt, and the tracking number will appear in your PayPal activity once the parcel ships.</p></div>`,
}));

// Policies
const pol = (f, t, html) => put(f, page({ title: `${t} | ${cfg.storeName}`, desc: t, body: `<article class="pol"><h1>${t}</h1>${html}</article>` }));
const contact = cfg.contactEmail ? `email <a href="mailto:${esc(cfg.contactEmail)}">${esc(cfg.contactEmail)}</a>` : 'reply to your PayPal receipt or open a request in the PayPal Resolution Center';
pol('shipping.html', 'Shipping', `<p>We ship to the United States. Shipping is free and tracked on every order.</p><p>Orders are processed within 1–3 business days, then take the delivery time shown on each product page. The tracking number is added to your PayPal transaction as soon as the parcel leaves the warehouse.</p><p>Items may ship separately from different warehouses.</p>`);
pol('returns.html', 'Returns & refunds', `<p>If an item arrives damaged, defective, or not as described, contact us within 30 days of delivery with a photo and we will refund or replace it. You do not need to send it back.</p><p>If your order has not arrived within 30 days of dispatch, contact us for a full refund.</p><p>To reach us, ${contact}.</p>`);
pol('privacy.html', 'Privacy policy', `<p>We do not run accounts or store payment details. Payments are processed by PayPal. To ship your order we pass your name, shipping address, phone and email to our fulfilment partner, and only for that purpose.</p><p>The cart is kept in your browser's local storage. We do not use advertising cookies.</p><p>To ask about your data, ${contact}.</p>`);
pol('terms.html', 'Terms of sale', `<p>Prices are in ${cfg.currency} and include shipping. Your order is confirmed when PayPal confirms payment. If an item becomes unavailable after you order, we refund it in full.</p><p>Product photos are supplied by manufacturers; small differences in colour or packaging can occur.</p><p>Questions: ${contact}.</p>`);

// Client catalog, script, style
const catalog = {}; for (const x of products) for (const v of x.variants) catalog[v.code] = { t: x.title, v: v.name, pr: v.price, img: v.image || x.image, s: x.slug };
put('catalog.json', JSON.stringify(catalog));
put('shop.js', readFileSync(p('scripts/client.js'), 'utf8'));
put('style.css', readFileSync(p('scripts/style.css'), 'utf8'));

// SEO + Google Merchant Center free-listing feed
const urls = ['', ...products.map((x) => `p/${x.slug}.html`), 'shipping.html', 'returns.html'];
put('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${esc(`${base}/${u}`)}</loc></url>`).join('')}</urlset>\n`);
put('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`);
put('feed.xml', `<?xml version="1.0"?>\n<rss xmlns:g="http://base.google.com/ns/1.0" version="2.0"><channel><title>${esc(cfg.storeName)}</title><link>${esc(base)}/</link><description>${esc(cfg.tagline)}</description>
${products.flatMap((x) => x.variants.map((v) => `<item><g:id>${v.code}</g:id><g:item_group_id>${esc(x.pid)}</g:item_group_id><g:title>${esc(`${x.title}${x.variants.length > 1 ? ' - ' + v.name : ''}`.slice(0, 150))}</g:title><g:description>${esc(x.description.slice(0, 4000) || x.title)}</g:description><g:link>${esc(`${base}/p/${x.slug}.html`)}</g:link><g:image_link>${esc(v.image || x.image)}</g:image_link><g:availability>in_stock</g:availability><g:price>${v.price.toFixed(2)} ${cfg.currency}</g:price><g:condition>new</g:condition><g:identifier_exists>no</g:identifier_exists><g:shipping><g:country>${cfg.shipTo}</g:country><g:price>0.00 ${cfg.currency}</g:price></g:shipping></item>`)).join('\n')}
</channel></rss>\n`);

console.log(`Built ${products.length} product pages into ${outDir} (${live ? 'checkout live' : demo ? 'demo' : 'checkout off'}).`);
