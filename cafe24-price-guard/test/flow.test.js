import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { openStore } from '../src/store.js';
import { createClient, authorizeUrl, isValidMallId } from '../src/cafe24.js';
import { scanMall, scanAll, kst } from '../src/scan.js';
import { createApp, sign, unsign } from '../src/server.js';

// 카페24 서버 흉내. 상품 목록과 토큰 요청만 흉내 낸다.
function fakeCafe24(state) {
  return async (url, init = {}) => {
    const u = new URL(url);
    state.calls.push({ path: u.pathname, query: Object.fromEntries(u.searchParams), auth: init.headers?.Authorization, body: init.body });
    const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'x-api-call-limit': '1/40', ...headers } });
    if (u.pathname.endsWith('/oauth/token')) {
      state.tokenNo++;
      return json(200, { access_token: `at${state.tokenNo}`, refresh_token: `rt${state.tokenNo}`, expires_at: state.expiresAt, refresh_token_expires_at: '2099-01-01T00:00:00.000', mall_id: 'testmall' });
    }
    if (u.pathname.endsWith('/admin/products')) {
      if (state.throttle > 0) { state.throttle--; return json(429, {}, { 'x-api-call-limit': '40/40' }); }
      const since = Number(u.searchParams.get('since_product_no') ?? 0);
      const list = state.products.filter((p) => p.product_no > since).sort((a, b) => a.product_no - b.product_no).slice(0, 100);
      return json(200, { products: list });
    }
    return json(404, {});
  };
}

const prod = (no, price, extra = {}) => ({ product_no: no, product_code: `P${no}`, product_name: `상품${no}`, price, retail_price: '0', supply_price: '1000', selling: 'T', display: 'T', detail_html: '저장하지 않는 값', ...extra });

function setup() {
  const state = { calls: [], tokenNo: 0, throttle: 0, expiresAt: '2099-01-01T00:00:00.000', products: [] };
  const store = openStore(':memory:', { tokenSecret: 'k' });
  const client = createClient({ clientId: 'cid', clientSecret: 'sec', fetchImpl: fakeCafe24(state), sleepImpl: async () => {} });
  return { state, store, client };
}

test('인증 주소와 쇼핑몰 아이디 검증', () => {
  const u = new URL(authorizeUrl({ mallId: 'testmall', clientId: 'cid', redirectUri: 'https://a.example/oauth/callback', state: 's1' }));
  assert.equal(u.host, 'testmall.cafe24api.com');
  assert.equal(u.searchParams.get('scope'), 'mall.read_product mall.read_application mall.write_application');
  assert.equal(isValidMallId('evil.com/x'), false);
  assert.equal(isValidMallId('a.b'), false);
  assert.throws(() => authorizeUrl({ mallId: 'evil.com#', clientId: 'c', redirectUri: 'r', state: 's' }));
});

test('토큰은 암호화되어 저장된다', async () => {
  const { store, client } = setup();
  store.upsertMall('testmall', await client.exchangeCode('testmall', 'code', 'https://a.example/cb'), '2026-12-17T00:00:00.000Z');
  const raw = store.db.prepare('SELECT access_token FROM malls').get().access_token;
  assert.ok(raw.startsWith('v1:') && !raw.includes('at1'));
  assert.equal(store.getMall('testmall').access_token, 'at1');
});

test('첫 점검은 기준값만 저장하고, 다음 점검에서 가격 실수를 잡는다', async () => {
  const { state, store, client } = setup();
  state.products = Array.from({ length: 230 }, (_, i) => prod(i + 1, '39000.00'));
  store.upsertMall('testmall', await client.exchangeCode('testmall', 'c', 'r'), '2026-12-17T00:00:00.000Z');

  const first = await scanMall({ store, client, mallId: 'testmall', now: new Date('2026-12-17T00:00:00Z') });
  assert.deepEqual([first.baseline, first.seen, first.alerts.length], [true, 230, 0]);
  assert.equal(store.getSnapshot('testmall', 7).detail_html, undefined); // 필요한 항목만 보관

  state.products[6] = prod(7, '3900.00');
  state.products[9] = prod(10, '35000.00');
  state.throttle = 2; // 429가 두 번 와도 다시 시도한다
  const second = await scanMall({ store, client, mallId: 'testmall', now: new Date('2026-12-17T00:15:00Z') });
  assert.equal(second.baseline, false);
  assert.equal(second.changed, 2);
  assert.deepEqual(second.alerts.map((a) => [a.product_no, a.rule]), [[7, 'digit_dropped']]);
  const q = state.calls.at(-1).query;
  assert.equal(q.updated_start_date, '2026-12-17T08:50:00+09:00');
  assert.equal(q.updated_end_date, '2026-12-17T09:15:00+09:00');
  assert.equal(store.listChanges('testmall').length, 2);

  // 겹친 구간에서 같은 상품이 다시 읽혀도 알림이 또 생기지 않는다.
  const third = await scanMall({ store, client, mallId: 'testmall', now: new Date('2026-12-17T00:30:00Z') });
  assert.equal(third.alerts.length, 0);
  assert.equal(store.listAlerts('testmall').length, 1);
});

test('만료가 가까운 토큰은 갱신해서 저장한다', async () => {
  const { state, store, client } = setup();
  state.expiresAt = '2026-12-17T09:02:00.000'; // 한국 시간
  store.upsertMall('testmall', await client.exchangeCode('testmall', 'c', 'r'), 'x');
  state.expiresAt = '2099-01-01T00:00:00.000';
  await scanMall({ store, client, mallId: 'testmall', now: new Date('2026-12-17T00:00:00Z') });
  assert.equal(store.getMall('testmall').access_token, 'at2');
  assert.ok(state.calls.some((c) => c.body === 'grant_type=refresh_token&refresh_token=rt1' && c.auth === 'Basic ' + Buffer.from('cid:sec').toString('base64')));
});

test('알림 메일은 한 번만 보내고, 한 쇼핑몰 오류가 전체를 막지 않는다', async () => {
  const { state, store, client } = setup();
  state.products = [prod(1, '39000')];
  store.upsertMall('testmall', await client.exchangeCode('testmall', 'c', 'r'), 'x');
  store.upsertMall('brokenmall', { access_token: 'a', refresh_token: 'r', expires_at: '2099-01-01T00:00:00.000' }, 'x');
  store.saveSettings('testmall', {}, 'owner@example.com');
  store.setPaidUntil('testmall', '2099-01-01T00:00:00+09:00', '2026-12-17T00:00:00.000Z'); // 유료 요금제
  const sent = [];
  const notify = async (to, mail) => sent.push({ to, ...mail });
  const realProducts = client.products;
  client.products = (mallId, ...rest) => { if (mallId === 'brokenmall') throw Object.assign(new Error('삭제된 앱'), { status: 401 }); return realProducts(mallId, ...rest); };

  await scanAll({ store, client, notify, now: new Date('2026-12-17T00:00:00Z'), log: {} });
  state.products = [prod(1, '390')];
  const r = await scanAll({ store, client, notify, now: new Date('2026-12-17T00:15:00Z'), log: {} });
  assert.equal(r.brokenmall.status, 401);
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /0을 빠뜨린/);
  await scanAll({ store, client, notify, now: new Date('2026-12-17T00:30:00Z'), log: {} });
  assert.equal(sent.length, 1);
});

test('앱 삭제 시 토큰과 상품 데이터를 지운다', async () => {
  const { state, store, client } = setup();
  state.products = [prod(1, '39000')];
  store.upsertMall('testmall', await client.exchangeCode('testmall', 'c', 'r'), 'x');
  await scanMall({ store, client, mallId: 'testmall' });
  store.markUninstalled('testmall', 'y');
  assert.equal(store.getSnapshot('testmall', 1), null);
  assert.equal(store.getMall('testmall').access_token, null);
  assert.deepEqual(store.activeMalls(), []);
});

test('쿠키 서명', () => {
  assert.equal(unsign(sign('testmall', 's'), 's'), 'testmall');
  assert.equal(unsign(sign('testmall', 's'), 'other'), null);
  assert.equal(unsign('testmall.' + 'A'.repeat(43), 's'), null);
  assert.equal(kst(new Date('2026-12-16T15:00:00Z')), '2026-12-17T00:00:00+09:00');
});

test('웹 흐름: 설치, 인증, 화면, 설정 저장, 점검 호출', async () => {
  const { state, store, client } = setup();
  state.products = [prod(1, '39000', { product_name: '<script>alert(1)</script>' })];
  const config = { clientId: 'cid', redirectUri: 'https://app.example/oauth/callback', sessionSecret: 'ss', cronSecret: 'cs' };
  const server = http.createServer(createApp({ store, client, config })).listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const get = (path, headers = {}) => fetch(base + path, { redirect: 'manual', headers });
  try {
    assert.equal((await get('/install?mall_id=evil.com')).status, 400);
    assert.equal((await get('/app')).status, 401);

    const install = await get('/install?mall_id=testmall');
    const auth = new URL(install.headers.get('location'));
    assert.equal(auth.host, 'testmall.cafe24api.com');
    const st = auth.searchParams.get('state');

    assert.equal((await get('/oauth/callback?code=abc&state=wrong')).status, 400);
    const cb = await get(`/oauth/callback?code=abc&state=${st}`);
    assert.equal(cb.status, 302);
    const cookie = cb.headers.get('set-cookie').split(';')[0];
    assert.equal((await get(`/oauth/callback?code=abc&state=${st}`)).status, 400); // state는 한 번만 쓴다

    await new Promise((r) => setTimeout(r, 50)); // 기준값 수집 대기
    const forged = 'pg_session=' + encodeURIComponent('othermall.' + 'A'.repeat(43));
    assert.equal((await get('/app', { cookie: forged })).status, 401);

    const post = (headers, body) => fetch(base + '/app/settings', { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers }, body });
    assert.equal((await post({ cookie, origin: 'https://evil.example' }, 'dropPct=30')).status, 403);
    assert.equal((await post({ cookie, origin: 'https://app.example' }, 'dropPct=30&alert_email=owner%40example.com&minPrice=-5')).status, 303);
    const mall = store.getMall('testmall');
    assert.deepEqual([mall.settings.dropPct, mall.settings.minPrice, mall.settings.checkBelowCost, mall.alert_email], [30, 0, false, 'owner@example.com']);

    store.setPaidUntil('testmall', '2099-01-01T00:00:00+09:00', new Date().toISOString()); // 유료 요금제
    state.products = [prod(1, '3900', { product_name: '<script>alert(1)</script>' })];
    assert.equal((await fetch(base + '/cron/scan', { method: 'POST', headers: { 'x-cron-secret': 'no' } })).status, 403);
    const cron = await (await fetch(base + '/cron/scan', { method: 'POST', headers: { 'x-cron-secret': 'cs' } })).json();
    assert.equal(cron.testmall.alerts, 1);

    const html = await (await get('/app', { cookie })).text();
    assert.match(html, /0을 빠뜨린/);
    assert.ok(!html.includes('<script>alert'));
  } finally {
    server.close();
  }
});
