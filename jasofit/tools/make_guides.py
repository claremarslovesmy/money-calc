# 문항 유형별 가이드 페이지 생성: python3 tools/make_guides.py
import html, os
OUT = os.path.join(os.path.dirname(__file__), "..", "site", "guide")
os.makedirs(OUT, exist_ok=True)
G = [
 ("motivation", "지원동기", "지원동기 자소서 쓰는 법",
  "왜 이 회사, 왜 이 직무인지를 내 경험과 회사의 사업 방향으로 연결하는 방법과 예시 구조.",
  ["회사의 최근 사업·제품·채용공고에서 내가 기여할 지점을 하나 고른다.", "그 지점과 연결되는 내 경험이나 관심이 생긴 계기를 구체적으로 쓴다.", "입사 후 그 경험을 어떻게 쓸지 한 문장으로 맺는다."],
  ["회사 칭찬만 나열하기 (\"업계 1위 기업으로서...\")", "어느 회사에 내도 통하는 문장", "연봉·복지·안정성을 동기로 쓰기"],
  "[소제목: 결론 한 줄]\n1문단: 이 회사·직무를 택한 핵심 이유(결론)\n2문단: 그 이유가 생긴 내 경험(상황-행동-결과)\n3문단: 회사의 사업·직무와의 연결점\n4문단: 입사 후 첫 1~2년에 할 일"),
 ("growth", "성장과정", "성장과정 자소서 쓰는 법",
  "어린 시절 이야기가 아니라, 지금의 일하는 방식을 만든 경험 하나를 고르는 방법.",
  ["직무와 관련된 가치관이나 습관 하나를 정한다 (예: 기록하는 습관, 끝까지 검증하는 태도).", "그 가치관이 생긴 구체적 사건 하나를 고른다. 대학 이후 경험이 좋다.", "그 가치관이 이후 다른 경험에서 결과를 낸 사례로 이어 준다."],
  ["\"화목한 가정에서 태어나\"로 시작하기", "여러 사건을 연대기로 나열하기", "교훈만 있고 행동이 없는 이야기"],
  "[소제목: 내 가치관 한 줄]\n1문단: 나를 설명하는 가치관(결론)\n2문단: 그 가치관이 생긴 사건\n3문단: 그 가치관으로 성과를 낸 다른 경험\n4문단: 직무에서 어떻게 이어질지"),
 ("strength", "성격 장단점", "성격 장단점 자소서 쓰는 법",
  "장점은 직무 역량과 연결하고, 단점은 직무에 치명적이지 않으면서 개선 노력이 보이게 쓰는 법.",
  ["장점은 지원 직무에 필요한 성향 중 하나로 고르고, 근거 경험을 붙인다.", "단점은 실제 단점을 쓰되 직무 핵심 역량과 정면으로 부딪히지 않는 것으로 고른다.", "단점을 보완하려고 실제로 하고 있는 방법을 구체적으로 쓴다."],
  ["장점처럼 보이는 단점 (\"너무 완벽주의라서\")", "근거 없는 형용사 나열", "영업직에 '낯가림이 심하다'처럼 직무와 충돌하는 단점"],
  "[소제목: 장점을 보여 주는 한 줄]\n1문단: 장점과 그것이 드러난 경험\n2문단: 단점과 그로 인해 생긴 문제\n3문단: 보완 방법과 달라진 결과"),
 ("competency", "직무역량", "직무역량 자소서 쓰는 법",
  "채용공고의 직무 설명에서 역량 키워드를 뽑아, 수치가 있는 경험으로 증명하는 방법.",
  ["채용공고의 '담당 업무'와 '우대 사항'에서 핵심 역량 2~3개를 뽑는다.", "역량마다 증명할 경험을 하나씩 붙이고, 결과는 숫자로 쓴다.", "그 역량으로 입사 후 맡을 업무를 어떻게 할지 연결한다."],
  ["자격증·수강 과목 나열만 하기", "\"~을 배웠습니다\"로 끝나는 학습 경험", "역량과 상관없는 경험 끼워 넣기"],
  "[소제목: 핵심 역량과 성과 한 줄]\n1문단: 내가 가진 핵심 역량(결론)\n2문단: 역량 1을 증명하는 경험과 수치 결과\n3문단: 역량 2를 증명하는 경험\n4문단: 직무에서의 활용 계획"),
 ("conflict", "갈등 해결", "갈등 해결 경험 자소서 쓰는 법",
  "누가 옳았는지가 아니라, 갈등의 원인을 어떻게 파악하고 무엇을 바꿨는지 보여 주는 법.",
  ["갈등 상황과 각자의 입장을 짧고 공정하게 쓴다.", "갈등의 진짜 원인(정보 차이, 목표 차이, 역할 불명확 등)을 어떻게 찾았는지 쓴다.", "내가 한 행동과 그 결과, 이후 바뀐 팀의 방식까지 쓴다."],
  ["상대를 나쁘게 묘사하기", "\"대화로 잘 풀었습니다\"처럼 행동이 없는 결말", "내가 혼자 다 해결했다는 영웅담"],
  "[소제목: 해결 방식 한 줄]\n1문단: 갈등 상황 요약\n2문단: 원인 분석\n3문단: 내 행동(구체적으로)\n4문단: 결과와 배운 점"),
 ("aspiration", "입사 후 포부", "입사 후 포부 자소서 쓰는 법",
  "막연한 다짐 대신, 단계별 목표와 회사의 사업 방향을 맞춰 쓰는 방법.",
  ["입사 1년, 3년, 5년 이후처럼 기간을 나눠 목표를 쓴다.", "각 목표를 실제 직무 업무와 회사의 사업 방향에 맞춘다.", "목표를 이루기 위해 지금부터 준비하고 있는 것을 덧붙인다."],
  ["\"최고의 전문가가 되겠습니다\" 같은 다짐만 하기", "임원·CEO가 되겠다는 비현실적 목표", "회사와 상관없는 개인 목표(유학, 창업)"],
  "[소제목: 목표 한 줄]\n1문단: 최종적으로 이루고 싶은 모습(결론)\n2문단: 입사 초기 목표와 실행 방법\n3문단: 중장기 목표와 회사 사업과의 연결\n4문단: 지금 준비하고 있는 것"),
]
e = html.escape
def page(slug, short, title, desc, steps, avoid, struct):
    li = lambda xs: "".join(f"<li>{e(x)}</li>" for x in xs)
    others = "".join(f'<a class="badge" href="./{s}.html">{e(n)}</a>' for s, n, *_ in G if s != slug)
    return f'''<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{e(title)} - 구조·피해야 할 표현 | 자소서핏</title>
<meta name="description" content="{e(desc)}">
<link rel="icon" href="../favicon.svg"><link rel="stylesheet" href="../style.css"><script src="../config.js"></script></head>
<body><div id="hdr"></div><main class="wrap">
<section class="hero"><h1>{e(title)}</h1><p>{e(desc)}</p></section>
<section class="card"><h2 style="margin-top:0;font-size:19px">이렇게 쓰세요</h2><ol>{li(steps)}</ol>
<h2 style="font-size:19px">피해야 할 것</h2><ul>{li(avoid)}</ul>
<h2 style="font-size:19px">추천 구조</h2><div class="out" style="background:#f2f5ff;border-radius:10px;padding:14px">{e(struct)}</div>
<p class="meta">모든 문항 공통: 결론을 첫 문장에 두고(두괄식), 경험은 상황-행동-결과 순서로, 결과는 가능하면 숫자로 씁니다.</p></section>
<section class="card"><h2 style="margin-top:0;font-size:18px">내 경험으로 {e(short)} 초안 만들기</h2>
<p class="meta" style="font-size:15px">회사·직무·문항과 경험 몇 줄만 넣으면 이 구조대로, 글자수 제한에 맞춰 써 드립니다. 하루 2회 무료.</p>
<a class="btn" href="../">AI로 {e(short)} 쓰기 →</a></section>
<section class="card"><h2 style="margin-top:0;font-size:18px">다른 문항 가이드</h2><div class="badges">{others}</div></section>
</main><div id="ftr"></div><script>window.JF_BASE="../";</script><script src="../common.js"></script></body></html>'''
def build():
  for g in G:
    open(os.path.join(OUT, g[0] + ".html"), "w").write(page(*g))
  idx = "".join(f'<a class="card" style="display:block;text-decoration:none;color:inherit" href="./{s}.html"><b>{e(t)}</b><div class="meta">{e(d)}</div></a>' for s, n, t, d, *_ in G)
  open(os.path.join(OUT, "index.html"), "w").write(f'''<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>자소서 문항별 작성 가이드 | 자소서핏</title><meta name="description" content="지원동기, 성장과정, 성격 장단점, 직무역량, 갈등 해결, 입사 후 포부까지 자주 나오는 자소서 문항별 작성법과 추천 구조.">
<link rel="icon" href="../favicon.svg"><link rel="stylesheet" href="../style.css"><script src="../config.js"></script></head>
<body><div id="hdr"></div><main class="wrap"><section class="hero"><h1>자소서 문항별 작성 가이드</h1><p>자주 나오는 문항과 직무별로 작성 순서, 피해야 할 표현, 추천 구조를 정리했습니다.</p></section>{idx}</main>
<div id="ftr"></div><script>window.JF_BASE="../";</script><script src="../common.js"></script></body></html>''')
  print("ok", len(G))

if __name__ == "__main__":
    try:
        from make_role_guides import R
        G += R
    except ImportError:
        pass
    build()
