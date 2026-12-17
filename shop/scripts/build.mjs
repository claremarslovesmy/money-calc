// Builds the static storefront from config.json + data/products.json into the given out dir.
// Usage: node build.mjs <outDir> [--demo]   (--demo uses test fixtures, for local preview only)
import { mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { config, p, readJson } from './lib.mjs';

const outDir = path.resolve(process.argv[2] || p('dist'));
const demo = process.argv.includes('--demo');
const cfg = config();
const products = readJson(demo ? p('test/fixtures/products.json') : p('data/products.json'), { products: [] }).products;
// Client ID is public (it ships in the page); it comes from the PAYPAL_CLIENT_ID secret at deploy time.
const clientId = cfg.paypalClientId || process.env.PAYPAL_CLIENT_ID || '';
// Checkout stays off until the CJ wallet can actually pay for orders (see fulfill.mjs).
const canSell = readJson(p('data/status.json'), { canSell: false }).canSell;
const live = !!clientId && !demo && products.length > 0 && canSell;
const base = demo ? '' : cfg.baseUrl;

rmSync(outDir, { recursive: true, force: true });
mkdirSync(path.join(outDir, 'p'), { recursive: true });
const put = (f, s) => writeFileSync(path.join(outDir, f), s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = (n) => `$${Number(n).toFixed(2)}`;
const minPrice = (pr) => Math.min(...pr.variants.map((v) => v.price));

function page({ title, desc, body, rel = '', canonical = '', jsonld = '', image = '', noindex = false }) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${noindex ? '<meta name="robots" content="noindex">' : ''}<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ''}
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:site_name" content="${esc(cfg.storeName)}">
${canonical ? `<meta property="og:url" content="${esc(canonical)}">` : ''}${image ? `<meta property="og:image" content="${esc(image)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${esc(image)}">` : ''}
<link rel="stylesheet" href="${rel}style.css">${jsonld}</head><body>
<header class="top"><a class="brand" href="${rel}index.html">${esc(cfg.storeName)}</a>
<a class="cartlink" href="${rel}cart.html">Cart <span id="cartCount">0</span></a></header>
${demo ? '<div class="banner">Preview with sample data. Nothing here can be bought.</div>' : ''}
<main>${body}</main>
<footer><nav><a href="${rel}shipping.html">Shipping</a><a href="${rel}returns.html">Returns</a><a href="${rel}privacy.html">Privacy</a><a href="${rel}terms.html">Terms</a><a href="${rel}contact.html">Contact</a></nav>
<p>© ${new Date().getFullYear()} ${esc(cfg.storeName)}. Prices in ${cfg.currency}. Free tracked shipping to the United States.</p></footer>
<script>window.SHOP_REL=${JSON.stringify(rel)};</script><script src="${rel}shop.js"></script></body></html>`;
}

// Home
const cats = [...new Set(products.map((x) => x.keyword))];
const nice = (k) => k.replace(/\busb c\b/i, 'USB-C').replace(/\b[a-z]/g, (c) => c.toUpperCase());
const guideCats = cats.filter((c) => products.filter((x) => x.keyword === c).length >= 2);
const guideLinks = guideCats.length ? `<section class="guides"><h2>Buying guides</h2><p>${guideCats.map((c) => `<a href="guides/${c.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.html">Best ${esc(nice(c))}</a>`).join(' · ')}</p></section>` : '';
const card = (x) => `<a class="card" href="p/${x.slug}.html" data-cat="${esc(x.keyword)}"><img loading="lazy" src="${esc(x.image)}" alt="${esc(x.title)}"><span class="t">${esc(x.title)}</span><span class="pr">${money(minPrice(x))}</span></a>`;
put('index.html', page({
  title: `${cfg.storeName}: ${cfg.tagline}`, desc: `${cfg.tagline}. Free tracked shipping, 30-day refund if damaged or not as described.`, canonical: `${base}/`, image: products[0]?.image || '',
  body: products.length
    ? `<section class="hero"><h1>${esc(cfg.tagline)}</h1><p>Free tracked shipping to the US · 30-day refund if damaged or not as described · Secure checkout with PayPal or card</p></section>
<div class="chips"><button data-f="">All</button>${cats.map((c) => `<button data-f="${esc(c)}">${esc(c)}</button>`).join('')}</div>
<div class="grid">${products.map(card).join('')}</div>
${guideLinks}`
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
  const hasGuide = guideCats.includes(x.keyword);
  const guideHref = `guides/${x.keyword.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.html`;
  const crumbs = `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: cfg.storeName, item: `${base}/` },
    { '@type': 'ListItem', position: 2, name: nice(x.keyword), item: hasGuide ? `${base}/${guideHref}` : `${base}/` },
    { '@type': 'ListItem', position: 3, name: x.title } ] }).replace(/</g, '\\u003c')}</script>`;
  const related = [...products.filter((y) => y !== x && y.keyword === x.keyword), ...products.filter((y) => y.keyword !== x.keyword)].slice(0, 4);
  const relCard = (y) => `<a class="card" href="${y.slug}.html"><img loading="lazy" src="${esc(y.image)}" alt="${esc(y.title)}"><span class="t">${esc(y.title)}</span><span class="pr">${money(minPrice(y))}</span></a>`;
  put(`p/${x.slug}.html`, page({
    image: x.image,
    title: `${x.title} | ${cfg.storeName}`, desc: `${x.title}. ${money(minPrice(x))}, free tracked shipping in ${x.shipping.days} business days.`,
    rel: '../', canonical: `${base}/p/${x.slug}.html`, jsonld: ld + crumbs,
    body: `<div class="pd"><div class="gal">${x.images.map((i, n) => `<img ${n ? 'loading="lazy"' : ''} src="${esc(i)}" alt="${esc(x.title)}">`).join('')}</div>
<div class="info"><h1>${esc(x.title)}</h1><p class="pr" id="price">${money(v0.price)}</p>
${x.variants.length > 1 ? `<label>Option <select id="variant">${x.variants.map((v) => `<option value="${v.code}" data-price="${v.price}">${esc(v.name)}</option>`).join('')}</select></label>` : `<input type="hidden" id="variant" value="${v0.code}">`}
<label>Qty <input id="qty" type="number" min="1" max="9" value="1"></label>
<button class="buy" id="add">Add to cart</button>
<ul class="perks"><li>Free tracked shipping: arrives in about ${esc(x.shipping.days)} business days after dispatch</li><li>30-day returns on damaged or not-as-described items</li><li>Pay with PayPal or any card</li></ul>
<h2>Details</h2><p class="desc">${esc(x.description) || 'See photos for details.'}</p></div></div>
<nav class="crumb"><a href="../index.html">Home</a> › ${hasGuide ? `<a href="../${guideHref}">Best ${esc(nice(x.keyword))}</a>` : esc(nice(x.keyword))}</nav>
${related.length ? `<section class="related"><h2>Pairs well with</h2><div class="grid">${related.map(relCard).join('')}</div></section>` : ''}`,
  }));
}

// Retired products: a plain 'no longer available' page with similar items, never in the feed or sitemap.
const retired = demo ? [] : readJson(p('data/retired.json'), { products: [] }).products.filter((r) => !products.some((x) => x.slug === r.slug));
for (const r of retired) {
  const alt = [...products.filter((y) => y.keyword === r.keyword), ...products.filter((y) => y.keyword !== r.keyword)].slice(0, 4);
  put(`p/${r.slug}.html`, page({
    title: `${r.title} | ${cfg.storeName}`, desc: `${r.title} is no longer available.`, rel: '../', canonical: `${base}/p/${r.slug}.html`, noindex: true,
    body: `<article class="pol"><h1>${esc(r.title)}</h1><p>This item is no longer available. Here are similar items that ship free to the United States.</p></article>
${alt.length ? `<section class="related"><div class="grid">${alt.map((y) => `<a class="card" href="${y.slug}.html"><img loading="lazy" src="${esc(y.image)}" alt="${esc(y.title)}"><span class="t">${esc(y.title)}</span><span class="pr">${money(minPrice(y))}</span></a>`).join('')}</div></section>` : ''}`,
  }));
}

// Buying guides: one search-friendly page per niche keyword, built from the live catalog.
mkdirSync(path.join(outDir, 'guides'), { recursive: true });
const year = new Date().getFullYear();
const gslug = (k) => k.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const guides = cats.map((k) => ({ k, slug: gslug(k), items: products.filter((x) => x.keyword === k).sort((a, b) => minPrice(a) - minPrice(b)) })).filter((g) => g.items.length >= 2); // a one-product 'guide' is thin content
for (const g of guides) {
  const title = `Best ${nice(g.k)} for remote work and travel (${year})`;
  const lo = minPrice(g.items[0]), hi = Math.max(...g.items.map(minPrice));
  const fastest = [...g.items].sort((a, b) => parseInt(a.shipping.days) - parseInt(b.shipping.days))[0];
  const ld = `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'ItemList', name: title,
    itemListElement: g.items.map((x, i) => ({ '@type': 'ListItem', position: i + 1, url: `${base}/p/${x.slug}.html`, name: x.title })) }).replace(/</g, '\\u003c')}</script>`;
  put(`guides/${g.slug}.html`, page({
    title: `${title} | ${cfg.storeName}`, rel: '../', canonical: `${base}/guides/${g.slug}.html`, jsonld: ld, image: g.items[0].image,
    desc: `${g.items.length} ${g.k} options from ${money(lo)} to ${money(hi)}, compared by price, options and delivery time. Free tracked US shipping.`,
    body: `<article class="pol guide"><h1>${esc(title)}</h1>
<p>Working from cafés, co-working spaces and short-term rentals means your ${esc(g.k)} has to be light, packable and cheap enough not to worry about. We compared the ${g.items.length} options we currently stock by price, choice of options and delivery time.</p>
<h2>Quick picks</h2><ul>
<li><b>Lowest price:</b> <a href="../p/${g.items[0].slug}.html">${esc(g.items[0].title)}</a>, ${money(lo)}</li>
<li><b>Fastest delivery:</b> <a href="../p/${fastest.slug}.html">${esc(fastest.title)}</a>, about ${esc(fastest.shipping.days)} business days</li>
${g.items.length > 1 ? `<li><b>Most options:</b> <a href="../p/${[...g.items].sort((a, b) => b.variants.length - a.variants.length)[0].slug}.html">${esc([...g.items].sort((a, b) => b.variants.length - a.variants.length)[0].title)}</a></li>` : ''}
</ul>
<h2>Compared</h2><table><tr><th>Product</th><th>Price</th><th>Options</th><th>Delivery</th></tr>
${g.items.map((x) => `<tr><td><a href="../p/${x.slug}.html">${esc(x.title)}</a></td><td>${money(minPrice(x))}</td><td>${x.variants.length}</td><td>${esc(x.shipping.days)} days</td></tr>`).join('')}</table>
<h2>What to look for</h2><ul><li>Weight and folded size: if it does not fit your daypack, it stays at home.</li><li>Materials: aluminium and silicone survive travel better than thin plastic.</li><li>Options: check the colour or size selector on each product page before you add it to the cart.</li></ul>
<p>Every order ships free with tracking, and anything that arrives damaged or not as described is refunded within 30 days.</p></article>`,
  }));
}

// Cart / checkout
put('cart.html', page({
  title: `Cart | ${cfg.storeName}`, desc: 'Your cart',
  body: `<h1>Your cart</h1><div id="cart"></div><p class="total">Total: <b id="total">$0.00</b> · shipping included</p>
${live ? `<div id="pay-buttons"></div><script src="https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&currency=${cfg.currency}&components=buttons"></script>`
       : `<p class="note">Checkout is opening soon.</p>`}
<div id="done" hidden><h2>Thank you!</h2><p>Your order is confirmed. You will get a PayPal receipt, and the tracking number will appear in your PayPal activity once the parcel ships.</p></div>`,
}));

// Policies
const pol = (f, t, html) => put(f, page({ title: `${t} | ${cfg.storeName}`, desc: t, body: `<article class="pol"><h1>${t}</h1>${html}</article>` }));
const contact = cfg.contactEmail ? `email <a href="mailto:${esc(cfg.contactEmail)}">${esc(cfg.contactEmail)}</a>` : 'reply to your PayPal receipt or open a request in the PayPal Resolution Center';
pol('shipping.html', 'Shipping', `<p>We ship to the United States. Shipping is free and tracked on every order.</p><p>Orders are processed within 1–3 business days, then take the delivery time shown on each product page. The tracking number is added to your PayPal transaction as soon as the parcel leaves the warehouse.</p><p>Items may ship separately from different warehouses.</p>`);
pol('returns.html', 'Returns & refunds', `<p>If an item arrives damaged, defective, or not as described, contact us within 30 days of delivery with a photo and we will refund or replace it. You do not need to send it back.</p><p>If your order has not arrived within 30 days of dispatch, contact us for a full refund.</p><p>To reach us, ${contact}.</p>`);
pol('privacy.html', 'Privacy policy', `<p>We do not run accounts or store payment details. Payments are processed by PayPal. To ship your order we pass your name, shipping address, phone and email to our fulfilment partner, and only for that purpose.</p><p>The cart is kept in your browser's local storage. We do not use advertising cookies.</p><p>To ask about your data, ${contact}.</p>`);
pol('contact.html', 'Contact us', `<p>Questions about a product, an order or a delivery? To reach us, ${contact}. We answer within one business day.</p><p>Please include your PayPal transaction ID if you are asking about an order.</p><p>Shipping: free tracked delivery to the United States. See <a href="shipping.html">Shipping</a>, <a href="returns.html">Returns &amp; refunds</a> and <a href="terms.html">Terms of sale</a>.</p>`);
pol('terms.html', 'Terms of sale', `<p>Prices are in ${cfg.currency} and include shipping. Your order is confirmed when PayPal confirms payment. If an item becomes unavailable after you order, we refund it in full.</p><p>Product photos are supplied by manufacturers; small differences in colour or packaging can occur.</p><p>Questions: ${contact}.</p>`);

// Client catalog, script, style
const catalog = {}; for (const x of products) for (const v of x.variants) catalog[v.code] = { t: x.title, v: v.name, pr: v.price, img: v.image || x.image, s: x.slug };
put('catalog.json', JSON.stringify(catalog));
put('shop.js', readFileSync(p('scripts/client.js'), 'utf8'));
put('style.css', readFileSync(p('scripts/style.css'), 'utf8'));

// SEO + Google Merchant Center free-listing feed
const urls = ['', ...guides.map((g) => `guides/${g.slug}.html`), ...products.map((x) => `p/${x.slug}.html`), 'shipping.html', 'returns.html', 'contact.html'];
put('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${esc(`${base}/${u}`)}</loc></url>`).join('')}</urlset>\n`);
put('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`);
put('feed.xml', `<?xml version="1.0"?>\n<rss xmlns:g="http://base.google.com/ns/1.0" version="2.0"><channel><title>${esc(cfg.storeName)}</title><link>${esc(base)}/</link><description>${esc(cfg.tagline)}</description>
${products.flatMap((x) => x.variants.map((v) => `<item><g:id>${v.code}</g:id><g:item_group_id>${esc(x.pid)}</g:item_group_id><g:title>${esc(`${x.title}${x.variants.length > 1 ? ' - ' + v.name : ''}`.slice(0, 150))}</g:title><g:description>${esc(x.description.slice(0, 4000) || x.title)}</g:description><g:link>${esc(`${base}/p/${x.slug}.html`)}</g:link><g:image_link>${esc(v.image || x.image)}</g:image_link><g:availability>in_stock</g:availability><g:price>${v.price.toFixed(2)} ${cfg.currency}</g:price><g:condition>new</g:condition><g:identifier_exists>no</g:identifier_exists><g:shipping><g:country>${cfg.shipTo}</g:country><g:price>0.00 ${cfg.currency}</g:price></g:shipping></item>`)).join('\n')}
</channel></rss>\n`);

console.log(`Built ${products.length} product pages into ${outDir} (${live ? 'checkout live' : demo ? 'demo' : `checkout off: clientId=${!!clientId} canSell=${canSell}`}).`);
