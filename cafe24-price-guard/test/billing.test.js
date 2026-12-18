import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { openStore } from '../src/store.js';
import { scanAll, planOf, syncPayments } from '../src/scan.js';
import { createApp, sign } from '../src/server.js';

const T0 = new Date('2026-12-17T00:00:00Z');
const at = (min) => new Date(T0.getTime() + min * 60000);

function setup(payments = []) {
  const store = openStore();
  store.upsertMall('testmall', { access_token: 'a', refresh_token: 'r', expires_at: '2099-01-01T00:00:00.000' }, 'x');
  store.saveSettings('testmall', {}, 'o@example.com');
  const state = { payments, products: [{ product_no: 1, product_name: '상품', price: '39000', selling: 'T' }], scans: 0, orders: [] };
  const client = {
    ensureToken: async () => 'a',
    products: async function* () { state.scans++; yield* state.products; },
    payments: async () => state.payments,
    createAppOrder: async (mallId, token, o) => { state.orders.push(o); return { order_id: 'o1', confirmation_url: state.confirmationUrl ?? 'https://testmall.cafe24.com/disp/common/myapps/order?id=o1' }; },
  };
  return { store, client, state };
}

test('결제 내역으로 요금제를 정한다', async () => {
  const { store, client } = setup([
    { payment_status: 'paid', expiration_date: '2026-11-30T23:59:59+09:00' },
    { payment_status: 'paid', expiration_date: '2027-01-16T23:59:59+09:00' },
    { payment_status: 'refund', expiration_date: '2027-06-01T23:59:59+09:00' },
  ]);
  assert.equal(planOf(store.getMall('testmall'), T0), 'free');
  assert.equal(await syncPayments({ store, client, mallId: 'testmall', token: 'a', now: T0 }), '2027-01-16T23:59:59+09:00');
  assert.equal(planOf(store.getMall('testmall'), T0), 'paid');
  assert.equal(planOf(store.getMall('testmall'), new Date('2027-01-17T00:00:00Z')), 'free');
});

test('무료는 하루 한 번 점검하고 메일을 보내지 않는다', async () => {
  const { store, client, state } = setup();
  const sent = []; const notify = async (to, m) => sent.push(m);
  await scanAll({ store, client, notify, now: at(0), log: {} });
  state.products = [{ product_no: 1, product_name: '상품', price: '3900', selling: 'T' }];
  const r = await scanAll({ store, client, notify, now: at(15), log: {} });
  assert.equal(r.testmall.skipped, true);
  assert.equal(state.scans, 1);
  await scanAll({ store, client, notify, now: at(24 * 60), log: {} });
  assert.equal(state.scans, 2);
  assert.equal(store.listAlerts('testmall').length, 1); // 화면에는 보인다
  assert.equal(sent.length, 0);
});

test('유료는 매번 점검하고 메일을 보낸다', async () => {
  const { store, client, state } = setup([{ payment_status: 'paid', expiration_date: '2027-01-16T23:59:59+09:00' }]);
  const sent = []; const notify = async (to, m) => sent.push(m);
  await scanAll({ store, client, notify, now: at(0), log: {} });
  state.products = [{ product_no: 1, product_name: '상품', price: '3900', selling: 'T' }];
  await scanAll({ store, client, notify, now: at(15), log: {} });
  assert.equal(state.scans, 2);
  assert.equal(sent.length, 1);
});

test('변경 이력 보관 기간', async () => {
  const { store, client } = setup();
  store.addChange('testmall', 1, { field: 'price', before: '1', after: '2' }, at(-8 * 24 * 60).toISOString());
  store.addChange('testmall', 1, { field: 'price', before: '2', after: '3' }, at(-6 * 24 * 60).toISOString());
  await scanAll({ store, client, now: at(0), log: {} });
  assert.deepEqual(store.listChanges('testmall').map((c) => c.after), ['3']);
});

test('유료 전환 흐름', async () => {
  const { store, client, state } = setup();
  const config = { clientId: 'cid', redirectUri: 'https://app.example/oauth/callback', sessionSecret: 'ss', cronSecret: 'cs' };
  const server = http.createServer(createApp({ store, client, config, now: () => T0 })).listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const cookie = 'pg_session=' + encodeURIComponent(sign('testmall', 'ss'));
  const get = (path, c = cookie) => fetch(base + path, { redirect: 'manual', headers: c ? { cookie: c } : {} });
  try {
    assert.equal((await get('/app/upgrade', null)).status, 401);
    assert.match(await (await get('/app')).text(), /무료 요금제/);

    const up = await get('/app/upgrade');
    assert.equal(up.status, 302);
    assert.match(up.headers.get('location'), /^https:\/\/testmall\.cafe24\.com\//);
    assert.deepEqual([state.orders[0].amount, state.orders[0].returnUrl, state.orders[0].recurring], [9900, 'https://app.example/app/billing/return', true]);

    // 결제 없이 돌아오면 무료 그대로
    assert.equal((await get('/app/billing/return?order_id=o1&paid=T')).status, 302);
    assert.equal(planOf(store.getMall('testmall'), T0), 'free');

    state.payments = [{ payment_status: 'paid', expiration_date: '2027-01-16T23:59:59+09:00' }];
    await get('/app/billing/return');
    assert.match(await (await get('/app')).text(), /유료 요금제 이용 중/);
    assert.equal((await get('/app/upgrade')).headers.get('location'), '/app'); // 이미 유료면 다시 결제시키지 않는다

    // 결제 주소가 카페24가 아니면 보내지 않는다
    store.setPaidUntil('testmall', null, T0.toISOString());
    state.confirmationUrl = 'https://evil.example/pay';
    assert.equal((await get('/app/upgrade')).status, 500);
  } finally { server.close(); }
});

test('개인정보처리방침과 이용약관 화면', async () => {
  const { store, client } = setup();
  const config = { clientId: 'cid', redirectUri: 'https://app.example/oauth/callback', sessionSecret: 'ss', cronSecret: 'cs', operator: '<b>상점</b>', contact: 'help@example.com' };
  const server = http.createServer(createApp({ store, client, config })).listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const p = await (await fetch(base + '/privacy')).text();
    assert.match(p, /고객 정보와 주문 정보를 수집하지 않습니다/);
    assert.match(p, /help@example\.com/);
    assert.ok(!p.includes('<b>상점</b>'));
    assert.match(await (await fetch(base + '/terms')).text(), /카페24 앱 결제/);
  } finally { server.close(); }
});
