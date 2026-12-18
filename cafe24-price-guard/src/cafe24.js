// 카페24 API 연동. 공식 문서(apidocs.cafe24.com) 기준:
// - 인증: OAuth 2.0, 토큰 요청은 Authorization: Basic base64(client_id:client_secret)
// - 액세스 토큰 2시간, 리프레시 토큰 2주 (갱신하면 리프레시 토큰도 새로 나옴)
// - 호출 한도: 버킷 40, 초당 2회 감소, 10분당 3,000회. 응답 헤더 X-Api-Call-Limit: 사용량/용량
// - 상품 목록: GET /api/v2/admin/products, limit 최대 100, 5,000개가 넘으면 since_product_no 사용

export const SCOPES = ['mall.read_product', 'mall.read_application', 'mall.write_application'];
export const API_VERSION = '2026-12-01';
const MALL_ID_RE = /^[a-z0-9][a-z0-9_-]{2,19}$/;

export const isValidMallId = (id) => typeof id === 'string' && MALL_ID_RE.test(id);

const base = (mallId) => {
  if (!isValidMallId(mallId)) throw new Error('잘못된 쇼핑몰 아이디입니다.');
  return `https://${mallId}.cafe24api.com/api/v2`;
};

export function authorizeUrl({ mallId, clientId, redirectUri, state, scopes = SCOPES }) {
  const u = new URL(`${base(mallId)}/oauth/authorize`);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('client_id', clientId);
  u.searchParams.set('state', state);
  u.searchParams.set('redirect_uri', redirectUri);
  u.searchParams.set('scope', scopes.join(' ')); // 문서 기준 공백 구분
  return u.toString();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function createClient({ clientId, clientSecret, fetchImpl = fetch, sleepImpl = sleep, now = () => new Date() }) {
  const basic = 'Basic ' + Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

  async function tokenRequest(mallId, params) {
    const res = await fetchImpl(`${base(mallId)}/oauth/token`, {
      method: 'POST',
      headers: { Authorization: basic, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params).toString(),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(`토큰 요청 실패 (${res.status})`), { status: res.status, body });
    return body;
  }

  // 429면 1초, 2초, 4초... 간격으로 다시 시도하고, 버킷이 80% 넘게 차면 1초 쉰다.
  async function api(mallId, accessToken, path, { method = 'GET', query, body } = {}) {
    const u = new URL(`${base(mallId)}${path}`);
    for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== null) u.searchParams.set(k, String(v));
    for (let attempt = 0; ; attempt++) {
      const res = await fetchImpl(u, {
        method,
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json', 'X-Cafe24-Api-Version': API_VERSION },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (res.status === 429 && attempt < 5) { await sleepImpl(2 ** attempt * 1000); continue; }
      const [used, cap] = (res.headers.get('x-api-call-limit') ?? '0/40').split('/').map(Number);
      if (cap > 0 && used / cap > 0.8) await sleepImpl(1000);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw Object.assign(new Error(`카페24 API 오류 (${res.status}) ${path}`), { status: res.status, body: json });
      return json;
    }
  }

  return {
    exchangeCode: (mallId, code, redirectUri) =>
      tokenRequest(mallId, { grant_type: 'authorization_code', code, redirect_uri: redirectUri }),
    refresh: (mallId, refreshToken) => tokenRequest(mallId, { grant_type: 'refresh_token', refresh_token: refreshToken }),

    // 만료 5분 전이면 갱신한다. 갱신된 토큰은 onRefresh로 넘겨 저장하게 한다.
    async ensureToken(mall, onRefresh, at = now()) {
      // 카페24의 expires_at은 시간대 표기가 없는 한국 시간이다.
      const exp = mall.expires_at ? new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(mall.expires_at) ? mall.expires_at : mall.expires_at + '+09:00') : null;
      if (exp && exp.getTime() - at.getTime() > 5 * 60 * 1000) return mall.access_token;
      const t = await tokenRequest(mall.mall_id, { grant_type: 'refresh_token', refresh_token: mall.refresh_token });
      await onRefresh(t);
      return t.access_token;
    },

    // 조건에 맞는 상품을 끝까지 읽는다. since_product_no 방식이라 상품 수 제한이 없다.
    async *products(mallId, accessToken, { updatedStart, updatedEnd } = {}) {
      let since = 0;
      for (;;) {
        const json = await api(mallId, accessToken, '/admin/products', {
          query: { limit: 100, since_product_no: since, updated_start_date: updatedStart, updated_end_date: updatedEnd },
        });
        const list = json.products ?? [];
        if (list.length === 0) return;
        for (const p of list) yield p;
        since = Math.max(...list.map((p) => Number(p.product_no)));
        if (list.length < 100) return;
      }
    },

    // 이 쇼핑몰이 우리 앱에 결제한 내역. payment_status: paid | refund, expiration_date: 이용 만료일
    payments: (mallId, accessToken, { start, end }) =>
      api(mallId, accessToken, '/admin/appstore/payments', { query: { start_date: start, end_date: end, limit: 100 } })
        .then((j) => j.payments ?? []),

    // 유료 결제 주문을 만든다. 돌려받은 confirmation_url로 운영자를 보내면 카페24에서 결제한다.
    createAppOrder: (mallId, accessToken, { name, amount, returnUrl, recurring = true }) =>
      api(mallId, accessToken, '/admin/appstore/orders', {
        method: 'POST',
        body: { request: { order_name: name, order_amount: String(amount), return_url: returnUrl, automatic_payment: recurring ? 'T' : 'F' } },
      }).then((j) => j.order),
  };
}
