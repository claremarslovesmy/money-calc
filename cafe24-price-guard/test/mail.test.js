import test from 'node:test';
import assert from 'node:assert/strict';
import { createResendNotifier } from '../src/mail.js';
import { openStore } from '../src/store.js';
import { scanAll } from '../src/scan.js';

test('메일 요청 형식과 하루 상한', async () => {
  const calls = [];
  let t = new Date('2026-12-17T00:00:00Z');
  const notify = createResendNotifier({ apiKey: 'k', from: '지킴이 <a@example.com>', dailyCap: 2, now: () => t,
    fetchImpl: async (url, init) => { calls.push({ url, init }); return new Response('{}', { status: 200 }); } });
  await notify('o@example.com', { subject: 's', text: 'x' });
  await notify('o@example.com', { subject: 's', text: 'x' });
  await assert.rejects(notify('o@example.com', { subject: 's', text: 'x' }), /한도/);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].init.headers.Authorization, 'Bearer k');
  assert.deepEqual(JSON.parse(calls[0].init.body).to, ['o@example.com']);
  t = new Date('2026-12-18T00:00:00Z');
  await notify('o@example.com', { subject: 's', text: 'x' }); // 날짜가 바뀌면 다시 보낸다
  assert.equal(calls.length, 3);
});

test('발송 실패한 알림은 다음 점검 때 다시 보낸다', async () => {
  const store = openStore();
  store.upsertMall('testmall', { access_token: 'a', refresh_token: 'r', expires_at: '2099-01-01T00:00:00.000' }, 'x');
  store.saveSettings('testmall', {}, 'o@example.com');
  store.setPaidUntil('testmall', '2099-01-01T00:00:00+09:00', '2026-12-17T00:00:00.000Z');
  let products = [{ product_no: 1, product_name: '상품', price: '0', selling: 'T' }];
  const client = { ensureToken: async () => 'a', products: async function* () { yield* products; } };
  let fail = true; const sent = [];
  const notify = async (to, m) => { if (fail) throw new Error('메일 발송 실패 (500)'); sent.push(m); };
  const r1 = await scanAll({ store, client, notify, now: new Date('2026-12-17T00:00:00Z'), log: {} });
  assert.match(r1.testmall.mailError, /500/);
  assert.equal(store.pendingAlerts('testmall').length, 1);
  fail = false; products = [];
  await scanAll({ store, client, notify, now: new Date('2026-12-17T00:15:00Z'), log: {} });
  assert.equal(sent.length, 1);
  assert.equal(store.pendingAlerts('testmall').length, 0);
});
