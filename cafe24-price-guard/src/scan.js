// 쇼핑몰 한 곳을 점검한다: 바뀐 상품을 읽고, 이력을 남기고, 규칙에 걸리면 알림을 만든다.
import { evaluate, diff } from './rules.js';

const KEEP = ['product_no', 'product_code', 'product_name', 'price', 'retail_price', 'supply_price', 'selling', 'display'];
const slim = (p) => Object.fromEntries(KEEP.map((k) => [k, p[k] ?? null]));

// 카페24 날짜 검색 형식 (한국 시간, ISO 8601)
export const kst = (d) => new Date(d.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 19) + '+09:00';

export async function scanMall({ store, client, mallId, now = new Date() }) {
  const mall = store.getMall(mallId);
  if (!mall || mall.uninstalled_at) return { skipped: true };
  const token = await client.ensureToken(mall, (t) => store.upsertMall(mallId, t, now.toISOString()), now);

  // 첫 점검은 전체 상품을 기준값으로 저장만 하고, 이후에는 마지막 점검 이후 수정된 상품만 본다.
  const baseline = !mall.baseline_done;
  const range = baseline ? {} : {
    updatedStart: kst(new Date(new Date(mall.last_scan_at).getTime() - 10 * 60 * 1000)), // 10분 겹쳐서 누락 방지
    updatedEnd: kst(now),
  };

  const at = now.toISOString();
  let seen = 0, changed = 0;
  const alerts = [];
  for await (const raw of client.products(mallId, token, range)) {
    seen++;
    const cur = slim(raw);
    const no = Number(cur.product_no);
    const prev = store.getSnapshot(mallId, no);
    const changes = diff(prev, cur);
    if (changes.length) changed++;
    for (const c of changes) store.addChange(mallId, no, c, at);
    // 겹친 구간에서 다시 읽힌, 바뀌지 않은 상품은 알림을 다시 만들지 않는다.
    if (!prev || changes.length) {
      for (const a of evaluate(prev, cur, mall.settings)) {
        const id = store.addAlert(mallId, no, a, at);
        alerts.push({ id, product_no: no, product_name: cur.product_name, ...a });
      }
    }
    store.putSnapshot(mallId, no, cur, at);
  }
  store.markScanned(mallId, at);
  return { baseline, seen, changed, alerts };
}

// 알림 메일 본문 (보내는 수단은 notify 함수로 주입한다).
export function alertEmail(mallId, alerts) {
  const lines = alerts.map((a) => `- [${a.product_no}] ${a.product_name ?? ''}: ${a.message}`);
  return {
    subject: `[가격 실수 지킴이] ${mallId} 쇼핑몰에서 확인이 필요한 가격 ${alerts.length}건`,
    text: `방금 점검에서 아래 상품의 가격이 평소와 다르게 바뀌었습니다.\n\n${lines.join('\n')}\n\n의도한 변경이라면 그대로 두셔도 됩니다.`,
  };
}

export const PLAN = {
  free: { name: '무료', scanEveryMs: 24 * 3600 * 1000, email: false, historyDays: 7 },
  paid: { name: '유료', scanEveryMs: 0, email: true, historyDays: 365 },
};
export const PRICE = { amount: 9900, name: '가격 실수 지킴이 유료 요금제 (1개월)' };

const asDate = (v) => (v ? new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(v) || !v.includes('T') ? v : v + '+09:00') : null);

export function planOf(mall, now = new Date()) {
  const until = asDate(mall?.paid_until);
  return until && until > now ? 'paid' : 'free';
}

// 카페24 결제 내역에서 이용 만료일을 읽어 저장한다. 환불된 결제는 빼고 가장 늦은 만료일을 쓴다.
export async function syncPayments({ store, client, mallId, token, now = new Date() }) {
  const day = (d) => kst(d).slice(0, 10);
  const list = await client.payments(mallId, token, { start: day(new Date(now.getTime() - 400 * 86400000)), end: day(now) });
  const ends = list.filter((p) => p.payment_status === 'paid' && p.expiration_date).map((p) => p.expiration_date).sort();
  const paidUntil = ends.at(-1) ?? null;
  store.setPaidUntil(mallId, paidUntil, now.toISOString());
  return paidUntil;
}

export async function scanAll({ store, client, notify, now = new Date(), log = console }) {
  const results = {};
  for (const mallId of store.activeMalls()) {
    try {
      let mall = store.getMall(mallId);
      // 결제 상태는 하루에 한 번 다시 확인한다 (정기결제 갱신, 환불 반영).
      if (!mall.payments_synced_at || now - new Date(mall.payments_synced_at) > 24 * 3600 * 1000) {
        try {
          const token = await client.ensureToken(mall, (t) => store.upsertMall(mallId, t, now.toISOString()), now);
          await syncPayments({ store, client, mallId, token, now });
          mall = store.getMall(mallId);
        } catch (e) { log.error?.(`[payments] ${mallId}: ${e.message}`); }
      }
      const plan = PLAN[planOf(mall, now)];
      // 무료 요금제는 하루에 한 번만 점검한다 (5분 여유).
      if (mall.baseline_done && mall.last_scan_at && now - new Date(mall.last_scan_at) < plan.scanEveryMs - 5 * 60 * 1000) {
        results[mallId] = { skipped: true };
        continue;
      }
      const r = await scanMall({ store, client, mallId, now });
      results[mallId] = r;
      store.pruneChanges(mallId, new Date(now.getTime() - plan.historyDays * 86400000).toISOString());
      const pending = store.pendingAlerts(mallId);
      mall = store.getMall(mallId);
      if (pending.length && notify && mall.alert_email && plan.email) {
        const names = Object.fromEntries((r.alerts ?? []).map((a) => [a.id, a.product_name]));
        // 발송에 실패하면 표시하지 않고 두었다가 다음 점검 때 다시 보낸다.
        try {
          await notify(mall.alert_email, alertEmail(mallId, pending.map((a) => ({ ...a, product_name: names[a.id] }))));
          store.markNotified(pending.map((a) => a.id), now.toISOString());
        } catch (e) {
          results[mallId].mailError = e.message;
          log.error?.(`[mail] ${mallId}: ${e.message}`);
        }
      }
    } catch (e) {
      // 운영자가 앱을 지웠거나 토큰이 만료된 경우. 한 쇼핑몰의 실패가 다른 쇼핑몰 점검을 막지 않게 한다.
      results[mallId] = { error: e.message, status: e.status };
      log.error?.(`[scan] ${mallId}: ${e.message}`);
    }
  }
  return results;
}
