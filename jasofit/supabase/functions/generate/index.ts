// 자소서핏 AI 생성 함수 (Supabase Edge Function)
// 필요 비밀값: ANTHROPIC_API_KEY, CREEM_API_KEY (결제 연동 후)
// 선택 설정: CLAUDE_MODEL, FREE_PER_DAY, PAID_PER_MONTH, GLOBAL_FREE_PER_DAY, CREEM_API_BASE, ALLOWED_ORIGINS
import Anthropic from "npm:@anthropic-ai/sdk@^1.21.0";
import { createClient } from "npm:@supabase/supabase-js@2";

const env = (k: string, d = "") => Deno.env.get(k) ?? d;
const MODEL = env("CLAUDE_MODEL", "claude-opus-5-5");
const FREE_PER_DAY = +env("FREE_PER_DAY", "2");
const PAID_PER_MONTH = +env("PAID_PER_MONTH", "60");
const GLOBAL_FREE_PER_DAY = +env("GLOBAL_FREE_PER_DAY", "30");
const CREEM_BASE = env("CREEM_API_BASE", "https://api.creem.io");
const ORIGINS = env("ALLOWED_ORIGINS", "*").split(",").map((s) => s.trim());

const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });

function cors(origin: string | null) {
  const allow = ORIGINS.includes("*") ? "*" : (origin && ORIGINS.includes(origin) ? origin : ORIGINS[0]);
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Headers": "content-type, x-license-key, apikey, authorization",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json; charset=utf-8",
  };
}

async function sha(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s + "|" + env("HASH_SALT", env("SUPABASE_SERVICE_ROLE_KEY").slice(-24))));
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 40);
}

function kstDate() {
  const d = new Date(Date.now() + 9 * 3600e3);
  return d.toISOString().slice(0, 10);
}

// ---- 라이선스(유료 구독) 확인: Creem 라이선스 키 ----
async function creem(path: string, body: Record<string, string>) {
  const r = await fetch(`${CREEM_BASE}/v1/licenses/${path}`, {
    method: "POST",
    headers: { "accept": "application/json", "content-type": "application/json", "x-api-key": env("CREEM_API_KEY") },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, j };
}

function isActive(status?: string | null, expires?: string | null) {
  if (status !== "active") return false;
  return !expires || new Date(expires).getTime() > Date.now();
}

async function checkLicense(key: string): Promise<{ ok: boolean; hash: string; reason?: string }> {
  const hash = await sha("lic:" + key);
  if (!env("CREEM_API_KEY")) return { ok: false, hash, reason: "결제 시스템 준비 중입니다." };
  const { data } = await db.rpc("jf_license_get", { p_hash: hash });
  const row = Array.isArray(data) ? data[0] : null;
  // 1시간 캐시
  if (row && row.checked_at && Date.now() - new Date(row.checked_at).getTime() < 3600e3) {
    return isActive(row.status, row.expires_at) ? { ok: true, hash } : { ok: false, hash, reason: "구독이 만료되었거나 비활성 상태입니다." };
  }
  let instance = row?.instance_id as string | undefined;
  let res;
  if (!instance) {
    res = await creem("activate", { key, instance_name: "jasofit-web" });
    const inst = res.j?.instance;
    instance = Array.isArray(inst) ? inst[inst.length - 1]?.id : inst?.id;
  } else {
    res = await creem("validate", { key, instance_id: instance });
  }
  if (!res.ok) {
    await db.rpc("jf_license_put", { p_hash: hash, p_instance: instance ?? null, p_status: "invalid", p_expires: null });
    return { ok: false, hash, reason: "유효하지 않은 이용권 키입니다." };
  }
  const status = res.j?.status ?? "invalid";
  const expires = res.j?.expires_at ?? null;
  await db.rpc("jf_license_put", { p_hash: hash, p_instance: instance ?? null, p_status: status, p_expires: expires });
  return isActive(status, expires) ? { ok: true, hash } : { ok: false, hash, reason: "구독이 만료되었거나 비활성 상태입니다." };
}

// ---- 글자수 ----
function countChars(s: string, withSpaces: boolean) {
  const t = s.replace(/\r/g, "");
  return [...(withSpaces ? t : t.replace(/\s/g, ""))].length;
}

const SYSTEM = `당신은 한국 대기업·공기업·스타트업 채용 서류를 10년 이상 심사하고 첨삭해 온 자기소개서 전문 컨설턴트입니다.
원칙:
- 지원자가 준 사실만 사용합니다. 경험·수치·회사 정보를 지어내지 않습니다. 정보가 부족하면 [구체적 수치 입력] 같은 자리표시를 남깁니다.
- 두괄식, 문항 의도에 정확히 답하기, 경험은 상황-행동-결과(STAR)로, 직무 역량과 연결.
- 상투적 표현(“어릴 적부터”, “열정”, “최선을 다하는”)과 AI 티 나는 문장을 피하고, 자연스러운 한국어 문어체(~습니다)를 씁니다.
- 마크다운 기호(#, *, -)를 쓰지 않고 평문으로 씁니다.`;

type Input = {
  mode: "write" | "revise" | "interview";
  company?: string; role?: string; question?: string;
  limit?: number; withSpaces?: boolean;
  experiences?: string; draft?: string; posting?: string;
};

function clip(s: unknown, n: number) { return String(s ?? "").slice(0, n).trim(); }

function buildPrompt(x: Input) {
  const head = `[지원 회사] ${x.company || "미입력"}\n[지원 직무] ${x.role || "미입력"}\n[문항] ${x.question || "미입력"}` +
    (x.posting ? `\n[채용공고 원문]\n${x.posting}\n(채용공고의 담당 업무·자격 요건·우대 사항에서 핵심 역량 키워드를 뽑아, 지원자의 실제 경험과 연결되는 것만 자연스럽게 반영하세요.)` : "");
  const kw = x.posting ? `\n===공고 키워드 매칭===\n공고의 핵심 키워드 5~8개를 뽑아, 각각 글에 반영됨/미반영으로 표시하고 미반영 키워드는 어떤 경험으로 보강하면 좋을지 한 줄씩.` : "";
  const lim = x.limit ? `${x.limit}자(${x.withSpaces ? "공백 포함" : "공백 제외"})` : "";
  if (x.mode === "write") {
    return `${head}\n[글자수 제한] ${lim || "700자(공백 포함)"}\n[지원자 경험·소재]\n${x.experiences}\n\n위 정보로 이 문항에 대한 자기소개서 답변을 작성하세요.
- 첫 줄에 [소제목]을 대괄호로 붙입니다.
- 분량은 글자수 제한의 90~100% 사이로 맞춥니다. 절대 초과하지 않습니다.
- 답변 본문만 출력하고 다른 설명은 붙이지 않습니다.` + (x.posting ? `\n- 답변 다음 줄에 아래 형식을 덧붙입니다.${kw}` : "");
  }
  if (x.mode === "revise") {
    return `${head}\n[글자수 제한] ${lim || "원문 분량 유지"}\n[지원자 원문]\n${x.draft}\n\n다음 형식으로 첨삭하세요.
===평가===
항목별 10점 만점 점수와 한 줄 근거: 문항 적합성, 직무 연관성, 구체성(수치·근거), 구성(두괄식·흐름), 문장력
===고칠 점===
가장 중요한 순서로 3~5개. 원문 문장을 인용하고 왜, 어떻게 고칠지.
===수정본===
[소제목]을 붙인 수정본. 원문의 사실만 사용하고, 글자수 제한이 있으면 90~100% 사이로 맞춥니다.${kw}`;
  }
  return `${head}\n[자기소개서]\n${x.draft}\n\n이 자기소개서를 읽은 면접관이 실제로 물어볼 예상 질문 10개를 만드세요.
각 질문마다 다음 형식으로 씁니다.
Q1. 질문
의도: 면접관이 확인하려는 것 한 줄
답변 방향: 자기소개서 내용을 근거로 한 답변 뼈대 2~3문장
꼬리질문: 이어질 질문 1개`;
}

function bodyOf(text: string, mode: string) {
  const b = mode === "revise" ? (text.split("===수정본===")[1] ?? text) : text;
  return b.split("===공고 키워드 매칭===")[0];
}

async function callClaude(client: Anthropic, user: string, prev?: string, fix?: string) {
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: user }];
  if (prev && fix) messages.push({ role: "assistant", content: prev }, { role: "user", content: fix });
  const r = await client.messages.create({
    model: MODEL,
    max_tokens: 8000,
    system: SYSTEM,
    output_config: { effort: "low" },
    messages,
  } as Anthropic.MessageCreateParamsNonStreaming);
  if (r.stop_reason === "refusal") throw new Error("refusal");
  return r.content.filter((b) => b.type === "text").map((b) => (b as Anthropic.TextBlock).text).join("").trim();
}

Deno.serve(async (req) => {
  const h = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  const out = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: h });
  if (req.method !== "POST") return out(405, { error: "POST only" });

  let x: Input;
  try { x = await req.json(); } catch { return out(400, { error: "잘못된 요청입니다." }); }

  // 상태 조회
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  const today = kstDate();
  const month = today.slice(0, 7);
  const key = clip(req.headers.get("x-license-key"), 200);

  if ((x as { mode: string }).mode === "status") {
    if (key) {
      const lic = await checkLicense(key);
      if (!lic.ok) return out(200, { plan: "free", error: lic.reason, used: await db.rpc("jf_usage_get", { p_bucket: "free:" + (await sha("ip:" + ip)), p_period: today }).then((r) => r.data ?? 0), limit: FREE_PER_DAY });
      const used = (await db.rpc("jf_usage_get", { p_bucket: "paid:" + lic.hash, p_period: month })).data ?? 0;
      return out(200, { plan: "pro", used, limit: PAID_PER_MONTH });
    }
    const used = (await db.rpc("jf_usage_get", { p_bucket: "free:" + (await sha("ip:" + ip)), p_period: today })).data ?? 0;
    return out(200, { plan: "free", used, limit: FREE_PER_DAY });
  }

  if (!["write", "revise", "interview"].includes(x.mode)) return out(400, { error: "잘못된 모드입니다." });
  x = {
    mode: x.mode, company: clip(x.company, 60), role: clip(x.role, 60), question: clip(x.question, 400),
    limit: Math.min(Math.max(Math.round(Number(x.limit) || 0), 0), 3000), withSpaces: x.withSpaces !== false,
    experiences: clip(x.experiences, 3000), draft: clip(x.draft, 5000), posting: clip(x.posting, 4000),
  };
  if (x.mode === "write" && x.experiences!.length < 20) return out(400, { error: "경험·소재를 20자 이상 입력해 주세요." });
  if (x.mode !== "write" && x.draft!.length < 50) return out(400, { error: "자기소개서 원문을 50자 이상 입력해 주세요." });
  if (!env("ANTHROPIC_API_KEY")) return out(503, { error: "서비스 준비 중입니다. 곧 열립니다." });

  // 사용량 차감
  let bucket: string, period: string, plan: string, limit: number;
  if (key) {
    const lic = await checkLicense(key);
    if (!lic.ok) return out(402, { error: lic.reason, code: "license" });
    bucket = "paid:" + lic.hash; period = month; plan = "pro"; limit = PAID_PER_MONTH;
  } else {
    const g = (await db.rpc("jf_take", { p_bucket: "global-free", p_period: today, p_limit: GLOBAL_FREE_PER_DAY })).data;
    if (g === -1) return out(429, { error: "오늘 무료 이용량이 모두 소진되었습니다. 프로 이용권으로 바로 이용하실 수 있습니다.", code: "quota" });
    bucket = "free:" + (await sha("ip:" + ip)); period = today; plan = "free"; limit = FREE_PER_DAY;
  }
  const used = (await db.rpc("jf_take", { p_bucket: bucket, p_period: period, p_limit: limit })).data;
  if (used === -1) {
    if (plan === "free") await db.rpc("jf_give_back", { p_bucket: "global-free", p_period: today });
    return out(429, {
      error: plan === "free" ? `무료 이용은 하루 ${FREE_PER_DAY}회입니다. 프로 이용권으로 계속 이용하세요.` : `이번 달 이용량(${PAID_PER_MONTH}회)을 모두 사용했습니다.`,
      code: "quota",
    });
  }

  try {
    const client = new Anthropic({ apiKey: env("ANTHROPIC_API_KEY") });
    const prompt = buildPrompt(x);
    let text = await callClaude(client, prompt);
    // 글자수 정밀 맞춤 (작성/첨삭 모드): 범위를 벗어나면 최대 2회 다시 맞춤
    if (x.limit && x.mode !== "interview") {
      for (let i = 0; i < 2; i++) {
        const body = bodyOf(text, x.mode);
        const n = countChars(body.trim(), x.withSpaces!);
        if (n <= x.limit && n >= Math.floor(x.limit * 0.88)) break;
        const fix = `${x.mode === "revise" ? "수정본" : "답변"} 분량이 ${n}자(${x.withSpaces ? "공백 포함" : "공백 제외"})입니다. 제한은 ${x.limit}자입니다. ${n > x.limit ? "내용의 핵심을 유지하며 줄여서" : "구체적 근거를 보강해 늘려서"} ${Math.floor(x.limit * 0.93)}자 안팎으로 맞추고, 같은 형식으로 전체를 다시 출력하세요. 글자수는 "===공고 키워드 매칭===" 앞의 본문만 셉니다.`;
        text = await callClaude(client, prompt, text, fix);
      }
    }
    const body = bodyOf(text, x.mode);
    return out(200, {
      text, plan, used, limit,
      chars: x.mode === "interview" ? null : { withSpaces: countChars(body.trim(), true), noSpaces: countChars(body.trim(), false) },
    });
  } catch (e) {
    await db.rpc("jf_give_back", { p_bucket: bucket, p_period: period });
    if (plan === "free") await db.rpc("jf_give_back", { p_bucket: "global-free", p_period: today });
    console.error(e);
    const msg = String(e).includes("refusal") ? "이 요청은 처리할 수 없습니다. 내용을 바꿔 다시 시도해 주세요." : "AI 응답 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요. (이용 횟수는 차감되지 않았습니다)";
    return out(500, { error: msg });
  }
});
