// 가격 이상 감지 규칙. 순수 함수만 둔다 (입출력 없음).

export const DEFAULT_SETTINGS = {
  dropPct: 50, // 직전 판매가 대비 이 비율(%) 이상 내리면 알림
  risePct: 300, // 직전 판매가 대비 이 비율(%) 이상 오르면 알림
  minPrice: 100, // 판매 중인데 이 금액 미만이면 알림
  checkBelowCost: true, // 판매가가 공급가보다 낮으면 알림
  onlySelling: true, // 판매 중인 상품만 알림
};

export const SEVERITY = { HIGH: 'high', MEDIUM: 'medium', LOW: 'low' };

const num = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const won = (n) => `${Math.round(n).toLocaleString('ko-KR')}원`;

// 0을 하나 빠뜨리거나 더 붙인 실수인지 확인한다 (예: 39,000원을 3,900원으로).
export function digitSlip(oldPrice, newPrice) {
  if (!(oldPrice > 0) || !(newPrice > 0)) return 0;
  for (const k of [1, 2, 3]) {
    const f = 10 ** k;
    if (Math.abs(newPrice * f - oldPrice) <= oldPrice * 0.02) return -k;
    if (Math.abs(newPrice - oldPrice * f) <= oldPrice * f * 0.02) return k;
  }
  return 0;
}

/**
 * @param {object|null} prev 직전 스냅샷 (없으면 처음 본 상품)
 * @param {object} cur 현재 상품 { price, supply_price, retail_price, selling, display }
 * @returns {Array<{rule:string,severity:string,message:string}>}
 */
export function evaluate(prev, cur, settings = {}) {
  const s = { ...DEFAULT_SETTINGS, ...settings };
  const out = [];
  const price = num(cur.price);
  if (price === null) return out;
  const selling = cur.selling === 'T';
  if (s.onlySelling && !selling) return out;

  const supply = num(cur.supply_price);
  const oldPrice = prev ? num(prev.price) : null;
  const changed = oldPrice !== null && oldPrice !== price;

  if (price <= 0) {
    out.push({ rule: 'zero_price', severity: SEVERITY.HIGH, message: `판매가가 ${won(price)}입니다.` });
  } else if (price < s.minPrice) {
    out.push({ rule: 'below_min', severity: SEVERITY.HIGH, message: `판매가 ${won(price)}이 최저 기준 ${won(s.minPrice)}보다 낮습니다.` });
  }

  if (changed && oldPrice > 0 && price > 0) {
    const slip = digitSlip(oldPrice, price);
    const pct = ((price - oldPrice) / oldPrice) * 100;
    if (slip < 0) {
      out.push({ rule: 'digit_dropped', severity: SEVERITY.HIGH, message: `판매가가 ${won(oldPrice)}에서 ${won(price)}으로 바뀌었습니다. 0을 빠뜨린 것 같습니다.` });
    } else if (slip > 0) {
      out.push({ rule: 'digit_added', severity: SEVERITY.MEDIUM, message: `판매가가 ${won(oldPrice)}에서 ${won(price)}으로 바뀌었습니다. 0이 더 붙은 것 같습니다.` });
    } else if (pct <= -s.dropPct) {
      out.push({ rule: 'big_drop', severity: SEVERITY.HIGH, message: `판매가가 ${won(oldPrice)}에서 ${won(price)}으로 ${Math.round(-pct)}% 내렸습니다.` });
    } else if (pct >= s.risePct) {
      out.push({ rule: 'big_rise', severity: SEVERITY.MEDIUM, message: `판매가가 ${won(oldPrice)}에서 ${won(price)}으로 ${Math.round(pct)}% 올랐습니다.` });
    }
  }

  // 원가 이하: 처음 본 상품이거나, 가격 또는 공급가가 바뀐 경우에만 알린다 (같은 알림 반복 방지).
  if (s.checkBelowCost && supply !== null && supply > 0 && price > 0 && price < supply) {
    const supplyChanged = prev ? num(prev.supply_price) !== supply : true;
    if (!prev || changed || supplyChanged) {
      out.push({ rule: 'below_cost', severity: SEVERITY.HIGH, message: `판매가 ${won(price)}이 공급가 ${won(supply)}보다 낮습니다.` });
    }
  }

  // 이미 같은 상태였던 0원/최저가 알림은 반복하지 않는다.
  if (prev && !changed && prev.selling === cur.selling) {
    return out.filter((a) => a.rule !== 'zero_price' && a.rule !== 'below_min');
  }
  return out;
}

const TRACKED = ['price', 'supply_price', 'retail_price', 'selling', 'display', 'product_name'];

// 직전 스냅샷과 비교해 바뀐 항목만 돌려준다 (변경 이력용).
export function diff(prev, cur) {
  if (!prev) return [];
  const changes = [];
  for (const f of TRACKED) {
    const a = prev[f] ?? null;
    const b = cur[f] ?? null;
    const same = f.endsWith('price') ? num(a) === num(b) : a === b;
    if (!same) changes.push({ field: f, before: a, after: b });
  }
  return changes;
}
