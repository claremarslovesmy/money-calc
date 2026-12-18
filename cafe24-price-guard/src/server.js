// 웹 서버. 외부 라이브러리 없이 node:http만 쓴다.
// 로그인은 따로 없고, 카페24 인증을 마친 브라우저에만 서명된 쿠키를 준다.
import http from 'node:http';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { openStore } from './store.js';
import { createClient, authorizeUrl, isValidMallId } from './cafe24.js';
import { scanAll, scanMall, planOf, syncPayments, PLAN, PRICE } from './scan.js';
import { DEFAULT_SETTINGS } from './rules.js';
import { createResendNotifier } from './mail.js';
import { legalPages } from './legal.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function sign(value, secret) {
  return `${value}.${createHmac('sha256', secret).update(value).digest('base64url')}`;
}
export function unsign(signed, secret) {
  const i = String(signed ?? '').lastIndexOf('.');
  if (i < 1) return null;
  const value = signed.slice(0, i);
  const a = Buffer.from(sign(value, secret));
  const b = Buffer.from(signed);
  return a.length === b.length && timingSafeEqual(a, b) ? value : null;
}

const page = (title, body) => `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>body{font-family:system-ui,sans-serif;max-width:860px;margin:24px auto;padding:0 16px;color:#1f2933}
h1{font-size:22px}h2{font-size:16px;margin-top:28px}table{border-collapse:collapse;width:100%;font-size:14px}
td,th{border-bottom:1px solid #e4e7eb;padding:8px 6px;text-align:left}.high{color:#b42318;font-weight:600}
.medium{color:#b54708}.muted{color:#7b8794}label{display:block;margin:10px 0}input[type=number],input[type=email]{padding:6px;width:160px}
button{padding:8px 16px;background:#1f6feb;color:#fff;border:0;border-radius:6px;cursor:pointer}</style></head><body>${body}</body></html>`;

function dashboard(mall, alerts, changes, saved, plan) {
  const s = { ...DEFAULT_SETTINGS, ...mall.settings };
  const fieldName = { price: '판매가', supply_price: '공급가', retail_price: '소비자가', selling: '판매 상태', display: '진열 상태', product_name: '상품명' };
  return page('가격 실수 지킴이', `
<h1>가격 실수 지킴이</h1>
<p class="muted">${esc(mall.mall_id)} 쇼핑몰 · 마지막 점검 ${esc(mall.last_scan_at ?? '아직 없음')}</p>
<p>${plan === 'paid'
    ? `유료 요금제 이용 중입니다 (${esc(String(mall.paid_until).slice(0, 10))}까지). 15분마다 점검하고 이메일로 알려 드립니다.`
    : `무료 요금제는 하루 한 번 점검하고 화면으로만 알려 드립니다. <a href="/app/upgrade">월 ${PRICE.amount.toLocaleString('ko-KR')}원으로 15분마다 점검과 이메일 알림 받기</a>`}</p>
${saved ? '<p>설정을 저장했습니다.</p>' : ''}
<h2>확인이 필요한 가격</h2>
${alerts.length ? `<table><tr><th>시각</th><th>상품번호</th><th>내용</th></tr>${alerts.map((a) =>
    `<tr><td>${esc(a.at.slice(0, 16).replace('T', ' '))}</td><td>${esc(a.product_no)}</td><td class="${esc(a.severity)}">${esc(a.message)}</td></tr>`).join('')}</table>`
    : '<p class="muted">지금까지 이상한 가격 변경이 없습니다.</p>'}
<h2>최근 변경 이력</h2>
${changes.length ? `<table><tr><th>시각</th><th>상품번호</th><th>항목</th><th>이전</th><th>이후</th></tr>${changes.map((c) =>
    `<tr><td>${esc(c.at.slice(0, 16).replace('T', ' '))}</td><td>${esc(c.product_no)}</td><td>${esc(fieldName[c.field] ?? c.field)}</td><td>${esc(c.before)}</td><td>${esc(c.after)}</td></tr>`).join('')}</table>`
    : '<p class="muted">아직 기록된 변경이 없습니다.</p>'}
<h2>알림 설정</h2>
<form method="post" action="/app/settings">
<label>알림 받을 이메일 <input type="email" name="alert_email" value="${esc(mall.alert_email)}"></label>
<label>이만큼 이상 내리면 알림 (%) <input type="number" name="dropPct" min="5" max="95" value="${esc(s.dropPct)}"></label>
<label>이만큼 이상 오르면 알림 (%) <input type="number" name="risePct" min="50" max="5000" value="${esc(s.risePct)}"></label>
<label>이 금액 미만이면 알림 (원) <input type="number" name="minPrice" min="0" value="${esc(s.minPrice)}"></label>
<label><input type="checkbox" name="checkBelowCost" ${s.checkBelowCost ? 'checked' : ''}> 판매가가 공급가보다 낮으면 알림</label>
<button>저장</button></form>
<p class="muted"><a href="/privacy">개인정보처리방침</a> · <a href="/terms">이용약관</a></p>`);
}

const clamp = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

export function createApp({ store, client, config, notify, now = () => new Date() }) {
  const { clientId, redirectUri, sessionSecret, cronSecret } = config;
  const send = (res, status, body, headers = {}) => {
    res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', ...headers });
    res.end(body);
  };
  const sessionMall = (req) => {
    const m = /(?:^|;\s*)pg_session=([^;]+)/.exec(req.headers.cookie ?? '');
    const v = m && unsign(decodeURIComponent(m[1]), sessionSecret);
    return v && store.getMall(v);
  };
  const readForm = (req) => new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 10000) { reject(new Error('too large')); req.destroy(); } });
    req.on('end', () => resolve(new URLSearchParams(data)));
    req.on('error', reject);
  });

  return async function handler(req, res) {
    try {
      const url = new URL(req.url, 'http://localhost');
      const route = `${req.method} ${url.pathname}`;

      if (route === 'GET /privacy' || route === 'GET /terms') {
        const legal = legalPages({ operator: config.operator, contact: config.contact });
        const doc = route === 'GET /privacy' ? legal.privacy : legal.terms;
        return send(res, 200, page(doc.title, `<h1>${esc(doc.title)}</h1><p class="muted">가격 실수 지킴이 · 시행일 ${esc(legal.updated)}</p>` +
          doc.body.map(([h, t]) => `<h2>${esc(h)}</h2><p>${esc(t)}</p>`).join('')));
      }

      if (route === 'GET /healthz') return send(res, 200, 'ok', { 'Content-Type': 'text/plain' });

      // 카페24 관리자 화면에서 앱을 열면 이 주소로 온다 (설치할 때도 같다).
      if (route === 'GET /install') {
        const mallId = url.searchParams.get('mall_id');
        if (!isValidMallId(mallId)) return send(res, 400, page('오류', '<p>쇼핑몰 아이디가 올바르지 않습니다.</p>'));
        const state = randomBytes(16).toString('hex');
        store.saveState(state, mallId, now().toISOString());
        return send(res, 302, '', { Location: authorizeUrl({ mallId, clientId, redirectUri, state }) });
      }

      if (route === 'GET /oauth/callback') {
        const st = store.takeState(url.searchParams.get('state') ?? '');
        const code = url.searchParams.get('code');
        if (!st || !code || now() - new Date(st.at) > 10 * 60 * 1000) return send(res, 400, page('오류', '<p>인증 요청이 만료되었습니다. 카페24 관리자 화면에서 앱을 다시 열어 주세요.</p>'));
        const first = !store.getMall(st.mall_id)?.baseline_done;
        store.upsertMall(st.mall_id, await client.exchangeCode(st.mall_id, code, redirectUri), now().toISOString());
        // 첫 설치면 기준값 수집을 뒤에서 시작한다 (응답을 기다리게 하지 않는다).
        if (first) scanMall({ store, client, mallId: st.mall_id, now: now() }).catch((e) => console.error('[baseline]', st.mall_id, e.message));
        const cookie = `pg_session=${encodeURIComponent(sign(st.mall_id, sessionSecret))}; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=7200`;
        return send(res, 302, '', { Location: '/app', 'Set-Cookie': cookie });
      }

      if (route === 'GET /app') {
        const mall = sessionMall(req);
        if (!mall) return send(res, 401, page('다시 열어 주세요', '<p>카페24 관리자 화면에서 앱을 다시 열어 주세요.</p>'));
        return send(res, 200, dashboard(mall, store.listAlerts(mall.mall_id, 50), store.listChanges(mall.mall_id, 50), url.searchParams.has('saved'), planOf(mall, now())));
      }

      // 유료 전환: 카페24에 결제 주문을 만들고 카페24 결제 화면으로 보낸다. 결제는 카페24가 처리한다.
      if (route === 'GET /app/upgrade') {
        const mall = sessionMall(req);
        if (!mall) return send(res, 401, page('다시 열어 주세요', '<p>카페24 관리자 화면에서 앱을 다시 열어 주세요.</p>'));
        if (planOf(mall, now()) === 'paid') return send(res, 302, '', { Location: '/app' });
        const token = await client.ensureToken(mall, (t) => store.upsertMall(mall.mall_id, t, now().toISOString()), now());
        const order = await client.createAppOrder(mall.mall_id, token, {
          name: PRICE.name, amount: PRICE.amount, returnUrl: new URL('/app/billing/return', redirectUri).toString(), recurring: true,
        });
        const target = new URL(order.confirmation_url);
        if (target.protocol !== 'https:' || !/(^|\.)cafe24(api)?\.com$/.test(target.hostname)) throw new Error('결제 주소가 카페24가 아닙니다.');
        return send(res, 302, '', { Location: target.toString() });
      }

      // 결제 후 돌아오는 주소. 주소의 값은 믿지 않고 카페24 결제 내역을 다시 읽어 확인한다.
      if (route === 'GET /app/billing/return') {
        const mall = sessionMall(req);
        if (!mall) return send(res, 401, page('다시 열어 주세요', '<p>카페24 관리자 화면에서 앱을 다시 열어 주세요.</p>'));
        const token = await client.ensureToken(mall, (t) => store.upsertMall(mall.mall_id, t, now().toISOString()), now());
        await syncPayments({ store, client, mallId: mall.mall_id, token, now: now() });
        return send(res, 302, '', { Location: '/app' });
      }

      if (route === 'POST /app/settings') {
        const mall = sessionMall(req);
        if (!mall) return send(res, 401, page('다시 열어 주세요', '<p>카페24 관리자 화면에서 앱을 다시 열어 주세요.</p>'));
        // 다른 사이트에서 보낸 요청은 받지 않는다.
        const origin = req.headers.origin;
        if (origin && origin !== new URL(redirectUri).origin) return send(res, 403, 'forbidden', { 'Content-Type': 'text/plain' });
        const f = await readForm(req);
        const email = (f.get('alert_email') ?? '').trim();
        store.saveSettings(mall.mall_id, {
          dropPct: clamp(f.get('dropPct'), 5, 95, DEFAULT_SETTINGS.dropPct),
          risePct: clamp(f.get('risePct'), 50, 5000, DEFAULT_SETTINGS.risePct),
          minPrice: clamp(f.get('minPrice'), 0, 1e9, DEFAULT_SETTINGS.minPrice),
          checkBelowCost: f.get('checkBelowCost') === 'on',
          onlySelling: true,
        }, /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 200 ? email : null);
        return send(res, 303, '', { Location: '/app?saved' });
      }

      // 정해진 주기로 외부 스케줄러가 호출한다.
      if (route === 'POST /cron/scan') {
        const given = Buffer.from(req.headers['x-cron-secret'] ?? '');
        const want = Buffer.from(cronSecret);
        if (given.length !== want.length || !timingSafeEqual(given, want)) return send(res, 403, 'forbidden', { 'Content-Type': 'text/plain' });
        const r = await scanAll({ store, client, notify, now: now() });
        const summary = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.error ? { error: v.error } : { seen: v.seen, changed: v.changed, alerts: v.alerts?.length ?? 0 }]));
        return send(res, 200, JSON.stringify(summary), { 'Content-Type': 'application/json' });
      }

      return send(res, 404, page('없는 페이지', '<p>없는 페이지입니다.</p>'));
    } catch (e) {
      console.error('[server]', e.message);
      return send(res, 500, page('오류', '<p>잠시 후 다시 시도해 주세요.</p>'));
    }
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const need = (k) => { const v = process.env[k]; if (!v) { console.error(`환경 변수 ${k}가 필요합니다.`); process.exit(1); } return v; };
  const config = {
    clientId: need('CAFE24_CLIENT_ID'),
    redirectUri: need('APP_BASE_URL').replace(/\/$/, '') + '/oauth/callback',
    sessionSecret: need('SESSION_SECRET'),
    cronSecret: need('CRON_SECRET'),
    operator: process.env.OPERATOR_NAME,
    contact: process.env.CONTACT_EMAIL,
  };
  const store = openStore(process.env.DB_PATH ?? './data.sqlite', { tokenSecret: need('TOKEN_SECRET') });
  const client = createClient({ clientId: config.clientId, clientSecret: need('CAFE24_CLIENT_SECRET') });
  const port = Number(process.env.PORT ?? 8080);
  // 메일 설정이 없으면 알림은 화면에만 쌓인다.
  const notify = process.env.RESEND_API_KEY && process.env.MAIL_FROM
    ? createResendNotifier({ apiKey: process.env.RESEND_API_KEY, from: process.env.MAIL_FROM })
    : undefined;
  http.createServer(createApp({ store, client, config, notify })).listen(port, () => console.log(`listening on ${port}`));
}
