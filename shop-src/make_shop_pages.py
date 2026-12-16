"""상점 HTML 페이지 생성기. 사용: python3 make_shop_pages.py (site/shop/ 에 기록)"""
import os
D = os.path.join(os.path.dirname(__file__), "..", "site", "shop")
BASE = "https://claremarslovesmy.github.io/money-calc/shop/"

def page(fn, title, desc, body, schema=""):
    html = f"""<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title}</title><meta name="description" content="{desc}">
<link rel="canonical" href="{BASE}{'' if fn=='index.html' else fn}">
<meta property="og:title" content="{title}"><meta property="og:description" content="{desc}"><meta property="og:type" content="website">
<meta property="og:image" content="{BASE}img/og.jpg">
<link rel="stylesheet" href="shop.css"><script src="shop-config.js"></script><script src="shop.js"></script>{schema}
</head><body>
<div class="top"><div class="in"><a class="logo" href="index.html">📒 머니템플릿</a><nav><a href="budget.html">가계부</a><a href="planner.html">플래너</a><a href="challenge.html">저축 챌린지</a><a href="../index.html">무료 돈계산기</a></nav></div></div>
{body}
<footer>© <span id="yr"></span> 머니템플릿 · 결제와 파일 전달은 Gumroad를 통해 안전하게 처리됩니다.<br>
디지털 상품 특성상 다운로드 후에는 단순 변심 환불이 어렵습니다. 파일이 열리지 않는 등 문제가 있으면 구매 영수증 이메일로 회신해 주세요.<br>
<a href="../privacy.html">개인정보처리방침</a> · <a href="../index.html">돈계산기</a></footer>
</body></html>"""
    open(os.path.join(D, fn), "w").write(html)

def ld(name, desc, price, img):
    return f"""<script type="application/ld+json">{{"@context":"https://schema.org","@type":"Product","name":"{name}","description":"{desc}","image":"{BASE}img/{img}","brand":{{"@type":"Brand","name":"머니템플릿"}},"offers":{{"@type":"Offer","price":"{price}","priceCurrency":"KRW","availability":"https://schema.org/InStock"}}}}</script>"""

CARDS = [
 ("bundle", "budget-1.jpg", "2027 머니 올인원 세트", ["자동 가계부 엑셀 + 머니 플래너 + 저축 챌린지 팩", "세 가지를 따로 사는 것보다 29% 저렴", "새해 돈 관리를 한 번에 시작"], "index.html#bundle", True),
 ("budget", "budget-1.jpg", "2027 자동 가계부 (엑셀)", ["입력만 하면 월별 합계·예산 사용률 자동 계산", "연간 요약과 월별 그래프 자동 생성", "엑셀·구글 스프레드시트·Numbers 호환"], "budget.html", False),
 ("planner", "planner-2.jpg", "2027 머니 플래너 (PDF 34쪽)", ["연간 목표, 순자산, 월간 예산 12개월", "무지출 달력, 구독 정리, 부채 상환표", "인쇄용 A4 · 굿노트 등 태블릿 필기 가능"], "planner.html", False),
 ("challenge", "challenge-3.jpg", "저축 챌린지 팩 (PDF 14쪽)", ["52주 저축 챌린지 4종", "100만·300만·500만·1천만원 모으기 색칠판", "100일 무지출, 배달·카페 끊기 챌린지"], "challenge.html", False),
]
cards = ""
for key, img, title, pts, link, best in CARDS:
    lis = "".join(f"<li>{p}</li>" for p in pts)
    if key == "bundle":
        imgtag = '<div class="ph" style="display:grid;grid-template-columns:1fr 1fr;gap:2px"><img src="img/budget-1.jpg" alt="자동 가계부"><img src="img/planner-1.jpg" alt="머니 플래너 표지"></div>'
    else:
        imgtag = f'<a class="ph" href="{link}"><img src="img/{img}" alt="{title} 미리보기" loading="lazy"></a>'
    more = "" if key == "bundle" else f'<a class="btn ghost" href="{link}">자세히</a>'
    cards += f"""<div class="card{' best' if best else ''}"{' id="bundle"' if key=='bundle' else ''}>{imgtag}<div class="bd"><h3>{title}</h3><div class="price" data-price="{key}"></div><ul>{lis}</ul><div class="btns">{more}<a class="btn" data-buy="{key}" data-label="구매하기">구매하기</a></div></div></div>"""

FAQ = """<section class="wrap"><h2>자주 묻는 질문</h2>
<details><summary>결제하면 파일은 어떻게 받나요?</summary><p>결제 직후 화면과 이메일로 다운로드 링크가 바로 전달됩니다. 기다릴 필요가 없습니다.</p></details>
<details><summary>어떤 결제 수단을 쓸 수 있나요?</summary><p>국내외 신용·체크카드와 PayPal로 결제할 수 있습니다. 결제는 글로벌 판매 플랫폼 Gumroad에서 처리되며 카드 정보는 이 사이트에 저장되지 않습니다.</p></details>
<details><summary>엑셀이 없어도 쓸 수 있나요?</summary><p>네. 구글 드라이브에 파일을 올린 뒤 구글 스프레드시트로 열면 무료로 쓸 수 있고, Mac의 Numbers와 한컴 한셀에서도 열립니다.</p></details>
<details><summary>PDF는 태블릿에서도 쓸 수 있나요?</summary><p>네. 굿노트, 노타빌리티, 삼성 노트 등 PDF 필기 앱에서 바로 쓸 수 있고, A4로 인쇄해도 됩니다.</p></details>
<details><summary>환불되나요?</summary><p>디지털 파일 특성상 다운로드 후 단순 변심 환불은 어렵습니다. 파일 오류가 있으면 영수증 이메일에 회신해 주시면 확인 후 환불해 드립니다.</p></details>
<details><summary>2028년에도 쓸 수 있나요?</summary><p>엑셀 가계부는 날짜만 바꾸면 계속 쓸 수 있습니다. 플래너의 달력은 2027년 기준입니다.</p></details>
</section>"""

idx = f"""<div class="wrap hero"><div><span class="tag">🎉 2027 새해 준비 · 지금 바로 다운로드</span>
<h1>2027년엔 돈이<br>어디로 새는지 알고 시작하세요</h1>
<p>입력만 하면 자동으로 계산되는 엑셀 가계부와 인쇄해서 쓰는 머니 플래너. 결제 즉시 다운로드됩니다.</p>
<div class="btns"><a class="btn" href="#products">상품 보기</a><a class="btn ghost" href="free/2027-1월-무지출달력.pdf" download>무료 샘플 받기</a></div>
<p class="small">회원가입 없음 · 카드·PayPal 결제 · 결제 즉시 이메일로 파일 전송</p></div>
<img class="shot" src="img/budget-1.jpg" alt="2027 자동 가계부 엑셀 화면"></div>
<section class="wrap"><div class="feat">
<div><b>⏱ 하루 1분</b>날짜, 카테고리, 금액만 넣으면 나머지는 자동입니다.</div>
<div><b>📊 예산 초과 경고</b>카테고리별 예산을 넘으면 빨간색으로 알려 줍니다.</div>
<div><b>🔒 내 데이터는 내 파일에</b>은행 연동이나 앱 가입 없이 내 컴퓨터에만 저장됩니다.</div>
<div><b>🖨 인쇄·태블릿 모두</b>PDF는 A4 인쇄와 굿노트 필기 모두 지원합니다.</div></div></section>
<section class="wrap" id="products"><h2>상품</h2><p class="sub">따로 사도 되고, 세트로 사면 더 저렴합니다.</p><div class="cards">{cards}</div></section>
<section class="wrap"><div class="free"><div><h2>무료 샘플: 2027년 1월 무지출 달력</h2><p class="sub" style="margin:0">결제 없이 바로 받아서 인쇄해 보세요. 마음에 들면 1년 치 플래너로 이어서 쓰면 됩니다.</p></div>
<a class="btn" href="free/2027-1월-무지출달력.pdf" download>PDF 무료 다운로드</a></div></section>
<section class="wrap"><h2>미리보기</h2><div class="gal"><img src="img/planner-1.jpg" alt="머니 플래너 표지" loading="lazy"><img src="img/planner-5.jpg" alt="올해의 돈 목표" loading="lazy"><img src="img/planner-3.jpg" alt="무지출 달력" loading="lazy"><img src="img/planner-4.jpg" alt="52주 저축 챌린지" loading="lazy"><img src="img/challenge-3.jpg" alt="100만원 모으기" loading="lazy"><img src="img/challenge-4.jpg" alt="100일 무지출 챌린지" loading="lazy"></div></section>
{FAQ}"""
page("index.html", "2027 가계부 엑셀·재테크 플래너·저축 챌린지 | 머니템플릿",
     "입력만 하면 자동 계산되는 2027 가계부 엑셀, 인쇄용 머니 플래너, 52주 저축 챌린지. 결제 즉시 다운로드. 무료 샘플 제공.", idx)

def detail(fn, key, title, h1, desc, lead, imgs, includes, how, price, kw):
    gal = "".join(f'<img src="img/{i}" alt="{h1} 미리보기 {n+1}" loading="lazy">' for n, i in enumerate(imgs))
    inc = "".join(f"<li>{x}</li>" for x in includes)
    hw = "".join(f"<li>{x}</li>" for x in how)
    body = f"""<div class="wrap detail"><div><span class="tag">{kw}</span><h1 style="font-size:34px;line-height:1.3;margin:0 0 12px">{h1}</h1><p style="font-size:17px;color:#475467">{lead}</p>
<img class="shot" src="img/{imgs[0]}" alt="{h1}" style="margin:22px 0">
<h2>들어 있는 것</h2><ul>{inc}</ul><h2 style="margin-top:28px">사용 방법</h2><ol>{hw}</ol>
<h2 style="margin-top:28px">미리보기</h2><div class="gal">{gal}</div></div>
<aside class="buybox"><b style="font-size:18px">{h1}</b><div class="price" data-price="{key}" style="margin-top:6px"></div>
<a class="btn" data-buy="{key}" data-label="지금 구매하고 바로 받기">구매하기</a>
<a class="btn ghost" href="index.html#bundle">세트로 사면 29% 할인</a>
<ul class="small"><li>결제 즉시 이메일로 파일 전송</li><li>카드·PayPal 결제</li><li>개인 사용 전용 (재배포 금지)</li></ul></aside></div>{FAQ}"""
    page(fn, title, desc, body, ld(h1, desc, price, imgs[0]))

detail("budget.html", "budget", "2027 가계부 엑셀 양식 | 자동 계산 가계부 템플릿 - 머니템플릿", "2027 자동 가계부 (엑셀)",
  "입력만 하면 월별 수입·지출·저축률과 카테고리별 예산 사용률이 자동 계산되는 2027 가계부 엑셀 양식. 구글 스프레드시트 호환.",
  "가계부 앱은 은행 연동이 불안하고 광고가 많다면, 내 파일 하나로 끝내세요. 날짜, 카테고리, 금액만 적으면 예산 대비 지출과 연간 리포트가 저절로 만들어집니다.",
  ["budget-1.jpg"], ["월별 시트 12개 (월 150건까지 입력)", "이번 달 요약: 수입, 지출, 남은 돈, 저축률, 생활비 예산 사용률", "카테고리 15개별 예산 대비 지출과 초과 경고(빨간색)", "연간요약: 월별 수입·지출 그래프, 카테고리×월 지출표, 월평균", "설정 시트에서 카테고리 이름과 예산 자유롭게 변경", "목록에서 고르는 입력칸(구분, 카테고리, 결제수단)"],
  ["[설정] 시트에서 내 예산을 적습니다.", "매일 또는 주말에 해당 월 시트에 지출을 적습니다.", "월말에 오른쪽 요약과 [연간요약]을 확인합니다."], 9900, "2027 가계부 엑셀")
detail("planner.html", "planner", "2027 재테크 플래너 PDF | 머니 플래너·가계부 다이어리 - 머니템플릿", "2027 머니 플래너 (PDF 34쪽)",
  "연간 돈 목표, 순자산 체크, 12개월 예산표와 무지출 달력, 구독 정리, 부채 상환, 52주 저축 챌린지까지 담은 2027 재테크 플래너 PDF. 인쇄·굿노트 지원.",
  "한 달에 20분이면 1년 돈 흐름이 잡힙니다. 매달 예산을 세우고, 무지출 데이를 칠하고, 월말에 돌아보는 구성입니다.",
  ["planner-2.jpg", "planner-1.jpg", "planner-5.jpg", "planner-3.jpg", "planner-4.jpg"], ["사용법, 올해의 돈 목표, 순자산 체크(분기별), 연간 예산 계획", "월간 예산 페이지 12장: 수입·저축 목표·카테고리별 예산과 실제, 고정지출 체크", "월간 무지출 달력 12장 (2027년 실제 날짜) + 이번 달 돌아보기", "구독 서비스 정리표, 비상금 만들기 100칸, 부채 상환 트래커", "52주 저축 챌린지(1년 1,378,000원), 연말 돌아보기"],
  ["A4로 인쇄하거나 굿노트·노타빌리티에 PDF를 불러옵니다.", "1월에 목표와 순자산을 먼저 적습니다.", "매달 1일 예산을 세우고 말일에 돌아봅니다."], 8900, "2027 재테크 플래너")
detail("challenge.html", "challenge", "52주 저축 챌린지 표 PDF | 돈 모으기 챌린지 13종 - 머니템플릿", "저축 챌린지 팩 (PDF 14쪽)",
  "52주 저축 챌린지(1천원·5천원·1만원·거꾸로), 100만원·1천만원 모으기 색칠판, 100일 무지출, 배달·카페 끊기 챌린지까지 13종 인쇄용 PDF.",
  "칠하는 재미로 모으는 저축. 냉장고나 책상에 붙여 두면 매주 한 칸씩 채우는 맛이 있습니다.",
  ["challenge-3.jpg", "challenge-2.jpg", "challenge-4.jpg", "challenge-1.jpg"], ["52주 저축 챌린지 3종: 1천원(1년 137.8만원), 5천원(689만원), 1만원(1,378만원)", "52주 거꾸로 챌린지 (연초에 많이, 연말에 적게)", "100만·300만·500만·1,000만원 모으기 100칸 색칠판", "100일 무지출 챌린지, 2027 무지출 연간 트래커(1년 한 장)", "배달 끊기 30일, 카페 대신 30일, 잔돈 저금통 기록표"],
  ["원하는 챌린지를 골라 인쇄합니다.", "저축할 때마다 칸을 칠합니다.", "다 채우면 다음 챌린지로 넘어갑니다."], 4900, "52주 저축 챌린지")
print("pages ok")
