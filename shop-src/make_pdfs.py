"""머니 플래너, 저축 챌린지 팩, 무료 샘플 PDF 생성기.
사용: python3 make_pdfs.py 출력폴더 폰트폴더(NanumGothic-*.ttf)"""
import sys, os, calendar, datetime
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor, white
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

OUT, FONTS = sys.argv[1], sys.argv[2]
YEAR = 2027
for n, f in [("R", "NanumGothic-Regular"), ("B", "NanumGothic-Bold"), ("X", "NanumGothic-ExtraBold")]:
    pdfmetrics.registerFont(TTFont(n, os.path.join(FONTS, f + ".ttf")))
W, H = A4; M = 40
GREEN = HexColor("#1F7A5A"); MINT = HexColor("#E8F4EF"); LINE = HexColor("#C9D3CE"); INK = HexColor("#1D2939"); MUTE = HexColor("#667085"); ACC = HexColor("#F2B84B")
calendar.setfirstweekday(6)  # 일요일 시작

class Doc:
    def __init__(self, path, title):
        self.c = canvas.Canvas(path, pagesize=A4); self.c.setTitle(title); self.c.setAuthor("머니템플릿"); self.page = 0
    def new(self, title=None, sub=None):
        if self.page: self.c.showPage()
        self.page += 1; c = self.c
        if title:
            c.setFillColor(GREEN); c.rect(0, H - 8, W, 8, stroke=0, fill=1)
            c.setFillColor(INK); c.setFont("X", 20); c.drawString(M, H - 56, title)
            if sub: c.setFont("R", 9.5); c.setFillColor(MUTE); c.drawString(M, H - 74, sub)
        c.setFont("R", 7.5); c.setFillColor(MUTE); c.drawRightString(W - M, 22, f"{YEAR} 머니템플릿 · 개인 사용 전용")
        return H - (96 if title else 40)
    def save(self): self.c.save()

def table(c, x, y, widths, headers, rows, rh=20, hh=22, fs=9):
    c.setFillColor(GREEN); c.rect(x, y - hh, sum(widths), hh, stroke=0, fill=1)
    c.setFillColor(white); c.setFont("B", fs); cx = x
    for w, h in zip(widths, headers):
        c.drawCentredString(cx + w / 2, y - hh + 7, h); cx += w
    y -= hh; c.setStrokeColor(LINE); c.setLineWidth(0.6)
    for i, r in enumerate(rows):
        if i % 2: c.setFillColor(HexColor("#F7FAF8")); c.rect(x, y - rh, sum(widths), rh, stroke=0, fill=1)
        c.setFillColor(INK); c.setFont("R", fs); cx = x
        for w, v in zip(widths, r):
            if v: c.drawString(cx + 6, y - rh + 6.5, str(v))
            cx += w
        c.line(x, y - rh, x + sum(widths), y - rh); y -= rh
    cx = x
    for w in widths + [0]:
        c.line(cx, y, cx, y + rh * len(rows) + hh); cx += w
    return y

def lines(c, x, y, w, n, gap=22, label=None):
    if label: c.setFont("B", 10.5); c.setFillColor(GREEN); c.drawString(x, y, label); y -= 10
    c.setStrokeColor(LINE); c.setLineWidth(0.6)
    for i in range(n): y -= gap; c.line(x, y, x + w, y)
    return y - 14

def box(c, x, y, w, h, label=None, fill=MINT):
    c.setFillColor(fill); c.setStrokeColor(LINE); c.roundRect(x, y - h, w, h, 8, stroke=1, fill=1)
    if label: c.setFillColor(GREEN); c.setFont("B", 10); c.drawString(x + 10, y - 17, label)

def checkbox(c, x, y, s=9):
    c.setStrokeColor(MUTE); c.setLineWidth(0.8); c.rect(x, y, s, s, stroke=1, fill=0)

def month_cal(c, x, y, w, year, month, cell_h=48, nospend=True):
    cw = w / 7; days = ["일", "월", "화", "수", "목", "금", "토"]
    c.setFont("B", 9)
    for i, d in enumerate(days):
        c.setFillColor(HexColor("#C0392B") if i == 0 else (HexColor("#2E6DB4") if i == 6 else INK))
        c.drawCentredString(x + cw * i + cw / 2, y - 12, d)
    y -= 18; c.setStrokeColor(LINE); c.setLineWidth(0.6)
    weeks = calendar.monthcalendar(year, month)
    for wi, wk in enumerate(weeks):
        for di, d in enumerate(wk):
            cx, cy = x + cw * di, y - cell_h * (wi + 1)
            c.rect(cx, cy, cw, cell_h, stroke=1, fill=0)
            if d:
                c.setFillColor(INK); c.setFont("R", 8.5); c.drawString(cx + 4, cy + cell_h - 11, str(d))
                if nospend:
                    c.setStrokeColor(HexColor("#B7D9C9")); c.circle(cx + cw - 11, cy + cell_h - 10, 6, stroke=1, fill=0); c.setStrokeColor(LINE)
    return y - cell_h * len(weeks)

def cover(d, title, sub, tag):
    c = d.c; d.new()
    c.setFillColor(GREEN); c.rect(0, 0, W, H, stroke=0, fill=1)
    c.setFillColor(HexColor("#2A8C68"))
    for i in range(7): c.circle(W - 40 - i * 18, H - 120 + i * 6, 80 - i * 6, stroke=0, fill=1)
    c.setFillColor(ACC); c.setFont("B", 12); c.drawString(M + 10, H / 2 + 90, tag)
    c.setFillColor(white); c.setFont("X", 40); c.drawString(M + 10, H / 2 + 40, title)
    c.setFont("R", 13); c.drawString(M + 10, H / 2 + 8, sub)
    c.setFont("R", 9); c.drawString(M + 10, 50, "인쇄용 A4 · 태블릿 필기 앱(굿노트, 노타빌리티 등)에서도 사용 가능")

# ================= 1) 머니 플래너 =================
def planner(path):
    d = Doc(path, f"{YEAR} 머니 플래너"); c = d.c
    cover(d, f"{YEAR} 머니 플래너", "1년 동안 돈 흐름을 잡는 재테크 플래너", "MONEY PLANNER")
    y = d.new("이렇게 쓰세요", "한 달에 20분이면 충분합니다.")
    tips = ["1월 첫 주: '올해의 돈 목표'와 '순자산 체크'를 먼저 채웁니다.",
            "매월 1일: 월간 예산 페이지에 이번 달 예산을 적고 고정지출을 확인합니다.",
            "매일: 돈을 한 푼도 쓰지 않은 날은 달력의 동그라미를 칠합니다(무지출 데이).",
            "매월 말일: 실제 지출을 적고 차이를 확인한 뒤 '이번 달 돌아보기'를 씁니다.",
            "분기마다: 순자산 체크 표를 업데이트해 자산이 늘고 있는지 봅니다.",
            "52주 저축 챌린지는 매주 정해진 금액을 저축하고 칸을 칠하면 1년 뒤 137만 8천 원이 모입니다."]
    c.setFont("R", 11); c.setFillColor(INK)
    for i, t in enumerate(tips):
        c.setFillColor(GREEN); c.circle(M + 8, y - 4 - i * 34, 9, stroke=0, fill=1)
        c.setFillColor(white); c.setFont("B", 9); c.drawCentredString(M + 8, y - 7 - i * 34, str(i + 1))
        c.setFillColor(INK); c.setFont("R", 11); c.drawString(M + 26, y - 8 - i * 34, t)
    y = d.new("올해의 돈 목표", "구체적인 금액과 기한을 적으면 달성 확률이 올라갑니다.")
    for i in range(3):
        box(c, M, y, W - 2 * M, 150, f"목표 {i+1}")
        for j, lab in enumerate(["무엇을", "얼마", "언제까지", "한 달에 얼마씩", "왜 이루고 싶은가"]):
            yy = y - 42 - j * 22
            c.setFont("R", 9.5); c.setFillColor(MUTE); c.drawString(M + 14, yy, lab)
            c.setStrokeColor(LINE); c.line(M + 110, yy - 3, W - M - 14, yy - 3)
        y -= 168
    y = d.new("순자산 체크", "자산 − 부채 = 순자산. 분기마다 적어 보세요.")
    rows = [[k, "", "", "", ""] for k in ["예금·적금", "투자(주식·펀드)", "연금", "보증금·부동산", "기타 자산", "자산 합계"]]
    y = table(c, M, y, [140, 94, 94, 94, 93], ["자산", "1분기", "2분기", "3분기", "4분기"], rows, rh=24)
    rows = [[k, "", "", "", ""] for k in ["신용카드 잔액", "학자금·신용대출", "주택·전세대출", "기타 부채", "부채 합계"]]
    y = table(c, M, y - 24, [140, 94, 94, 94, 93], ["부채", "1분기", "2분기", "3분기", "4분기"], rows, rh=24)
    y = table(c, M, y - 24, [140, 94, 94, 94, 93], ["", "1분기", "2분기", "3분기", "4분기"], [["순자산", "", "", "", ""]], rh=30)
    y = d.new("연간 예산 계획", "카테고리별 한 달 예산과 1년 총액")
    cats = ["주거·관리비", "식비", "카페·간식", "교통·차량", "통신", "생활용품", "의료·건강", "보험", "교육·자기계발", "문화·여가", "쇼핑·의류", "경조사·선물", "구독서비스", "저축·투자", "", "", "합계"]
    table(c, M, y, [150, 120, 120, 125], ["카테고리", "월 예산", "연간 예산(×12)", "메모"], [[k, "", "", ""] for k in cats], rh=26)
    for m in range(1, 13):
        y = d.new(f"{m}월 예산", f"{YEAR}년 {m}월 · 수입과 지출 계획")
        box(c, M, y, (W - 2 * M - 12) / 3, 56, "이번 달 수입")
        box(c, M + (W - 2 * M - 12) / 3 + 6, y, (W - 2 * M - 12) / 3, 56, "저축 목표")
        box(c, M + 2 * ((W - 2 * M - 12) / 3 + 6), y, (W - 2 * M - 12) / 3, 56, "쓸 수 있는 돈")
        y -= 72
        rows = [[k, "", "", ""] for k in cats[:14]] + [["", "", "", ""], ["합계", "", "", ""]]
        y = table(c, M, y, [150, 122, 122, 121], ["카테고리", "예산", "실제", "차이(+/−)"], rows, rh=22)
        y -= 18; c.setFont("B", 10.5); c.setFillColor(GREEN); c.drawString(M, y, "고정지출 체크")
        y -= 8; items = ["월세·관리비", "통신비", "보험료", "적금 자동이체", "카드대금", "구독서비스", "대출 상환", "기타"]
        for i, it in enumerate(items):
            col, row = i % 4, i // 4; xx = M + col * 129; yy = y - 22 - row * 22
            checkbox(c, xx, yy); c.setFont("R", 9.5); c.setFillColor(INK); c.drawString(xx + 15, yy + 1, it)
        y = d.new(f"{m}월 무지출 달력", "돈을 쓰지 않은 날은 오른쪽 위 동그라미를 칠하세요.")
        y = month_cal(c, M, y, W - 2 * M, YEAR, m, cell_h=62)
        c.setFont("B", 10); c.setFillColor(INK); c.drawString(M, y - 22, "무지출 데이:        일         목표:        일")
        lines(c, M, y - 48, W - 2 * M, 5, gap=24, label="이번 달 돌아보기 · 잘한 점, 아쉬운 점, 다음 달 다짐")
    y = d.new("구독 서비스 정리", "안 쓰는 구독만 정리해도 1년에 수십만 원이 남습니다.")
    table(c, M, y, [150, 90, 80, 100, 95], ["서비스", "월 요금", "결제일", "결제수단", "유지/해지"], [[""] * 5 for _ in range(20)], rh=26)
    y = d.new("비상금 만들기", "목표: 생활비 3~6개월치. 모일 때마다 칸을 칠하세요.")
    c.setFont("R", 10); c.setFillColor(INK); c.drawString(M, y, "목표 금액: ____________________ 원      한 칸 = ____________ 원")
    s = 24; gx = M + 8
    for i in range(100):
        r_, col = divmod(i, 10); x = gx + col * (s + 25); yy = y - 40 - r_ * (s + 22)
        c.setStrokeColor(GREEN); c.roundRect(x, yy, s + 18, s + 10, 6, stroke=1, fill=0)
        c.setFont("R", 7); c.setFillColor(MUTE); c.drawCentredString(x + (s + 18) / 2, yy + 3, f"{i+1}%")
    y = d.new("부채 상환 트래커", "작은 빚부터 갚는 '눈덩이' 방식이 동기 부여에 좋습니다.")
    table(c, M, y, [120, 85, 60, 85, 80, 85], ["부채 이름", "남은 금액", "금리", "월 상환액", "상환일", "완납 예정"], [[""] * 6 for _ in range(8)], rh=26)
    yy = y - 22 - 8 * 26 - 30
    table(c, M, yy, [70] + [37.1] * 12, ["부채"] + [f"{i}월" for i in range(1, 13)], [[""] * 13 for _ in range(8)], rh=26, fs=8)
    y = d.new("52주 저축 챌린지", "1주차 1,000원부터 매주 1,000원씩 늘려 저축 → 1년 뒤 1,378,000원")
    weekly_grid(c, y, 1000)
    y = d.new(f"{YEAR} 돌아보기", "한 해 동안 돈과 관련해 무엇이 달라졌나요?")
    for lab in ["올해 가장 잘한 돈 결정", "가장 후회되는 지출", "순자산 변화 (1월 → 12월)", "내년 돈 목표 3가지"]:
        y = lines(c, M, y, W - 2 * M, 4, gap=26, label=lab)
    d.save()

def weekly_grid(c, y, step, cols=4):
    total = 0; bw = (W - 2 * M - (cols - 1) * 8) / cols; bh = 40
    for i in range(52):
        r_, col = divmod(i, cols); x = M + col * (bw + 8); yy = y - (r_ + 1) * (bh + 6)
        amt = step * (i + 1); total += amt
        c.setStrokeColor(LINE); c.setFillColor(white); c.roundRect(x, yy, bw, bh, 6, stroke=1, fill=1)
        checkbox(c, x + 8, yy + bh / 2 - 5, 10)
        c.setFillColor(MUTE); c.setFont("R", 8); c.drawString(x + 26, yy + bh - 13, f"{i+1}주차")
        c.setFillColor(INK); c.setFont("B", 11); c.drawString(x + 26, yy + 8, f"{amt:,}원")
        c.setFillColor(MUTE); c.setFont("R", 7); c.drawRightString(x + bw - 6, yy + 8, f"누적 {total:,}")
    return total

# ================= 2) 저축 챌린지 팩 =================
def challenge(path):
    d = Doc(path, "저축 챌린지 팩"); c = d.c
    cover(d, "저축 챌린지 팩", "칠하면서 모으는 13가지 저축 챌린지 시트", "SAVING CHALLENGE")
    for step, label in [(1000, "1천원"), (5000, "5천원"), (10000, "1만원")]:
        y = d.new(f"52주 저축 챌린지 · {label}", f"1주차 {step:,}원부터 매주 {step:,}원씩 늘려 저축 → 1년 뒤 {step*1378:,}원")
        weekly_grid(c, y, step)
    y = d.new("52주 거꾸로 챌린지 · 1천원", "연초에 많이, 연말에 적게. 연말 지출이 많은 분께 추천 → 1,378,000원")
    total = 0; cols = 4; bw = (W - 2 * M - 24) / cols; bh = 40
    for i in range(52):
        r_, col = divmod(i, cols); x = M + col * (bw + 8); yy = y - (r_ + 1) * (bh + 6); amt = 1000 * (52 - i); total += amt
        c.setStrokeColor(LINE); c.roundRect(x, yy, bw, bh, 6, stroke=1, fill=0); checkbox(c, x + 8, yy + bh / 2 - 5, 10)
        c.setFillColor(MUTE); c.setFont("R", 8); c.drawString(x + 26, yy + bh - 13, f"{i+1}주차")
        c.setFillColor(INK); c.setFont("B", 11); c.drawString(x + 26, yy + 8, f"{amt:,}원")
        c.setFillColor(MUTE); c.setFont("R", 7); c.drawRightString(x + bw - 6, yy + 8, f"누적 {total:,}")
    for target, unit in [(1000000, 10000), (3000000, 30000), (5000000, 50000), (10000000, 100000)]:
        y = d.new(f"{target//10000:,}만원 모으기", f"한 칸 = {unit:,}원. 100칸을 모두 칠하면 {target//10000:,}만원!")
        s = 46
        for i in range(100):
            r_, col = divmod(i, 10); x = M + 4 + col * (s + 4); yy = y - 10 - (r_ + 1) * (s + 18)
            c.setStrokeColor(GREEN); c.setLineWidth(1); c.circle(x + s / 2, yy + s / 2, s / 2 - 2, stroke=1, fill=0)
            c.setFont("R", 7.5); c.setFillColor(MUTE); c.drawCentredString(x + s / 2, yy + s / 2 - 3, f"{(i+1)*unit//10000:,}만")
    y = d.new("100일 무지출 챌린지", "돈을 쓰지 않은 날마다 한 칸씩. 100칸을 채워 보세요.")
    s = 42
    for i in range(100):
        r_, col = divmod(i, 10); x = M + 6 + col * (s + 8); yy = y - 10 - (r_ + 1) * (s + 18)
        c.setStrokeColor(LINE); c.roundRect(x, yy, s, s, 6, stroke=1, fill=0)
        c.setFont("B", 9); c.setFillColor(GREEN); c.drawString(x + 4, yy + s - 12, str(i + 1))
        c.setFont("R", 6.5); c.setFillColor(MUTE); c.drawString(x + 4, yy + 4, "   /")
    y = d.new("배달 끊기 30일 챌린지", "배달 대신 집밥! 아낀 금액을 적고 저축하세요.")
    table(c, M, y, [50, 120, 140, 105, 100], ["일차", "날짜", "대신 먹은 것", "아낀 금액", "저축 완료"], [[str(i + 1), "", "", "", "□"] for i in range(30)], rh=21)
    y = d.new("카페 대신 30일 챌린지", "하루 커피 한 잔 = 한 달 약 15만원")
    table(c, M, y, [50, 120, 140, 105, 100], ["일차", "날짜", "대신 한 것", "아낀 금액", "저축 완료"], [[str(i + 1), "", "", "", "□"] for i in range(30)], rh=21)
    y = d.new("잔돈 저금통 기록표", "매일 남은 잔돈·포인트를 모아 기록하세요.")
    table(c, M, y, [100, 150, 130, 135], ["날짜", "모은 곳", "금액", "누적"], [[""] * 4 for _ in range(30)], rh=21)
    for m in [1]:
        pass
    y = d.new(f"{YEAR} 무지출 연간 트래커", "무지출 데이를 칠하세요. 1년이 한 장에!")
    cw = (W - 2 * M - 40) / 31
    c.setFont("B", 7)
    for dd in range(31): c.setFillColor(MUTE); c.drawCentredString(M + 40 + dd * cw + cw / 2, y - 8, str(dd + 1))
    for m in range(12):
        yy = y - 16 - (m + 1) * 26
        c.setFillColor(INK); c.setFont("B", 9); c.drawString(M, yy + 8, f"{m+1}월")
        nd = calendar.monthrange(YEAR, m + 1)[1]
        for dd in range(31):
            c.setStrokeColor(LINE if dd < nd else HexColor("#EEEEEE"))
            c.circle(M + 40 + dd * cw + cw / 2, yy + 11, cw / 2 - 1.5, stroke=1, fill=0)
    d.save()

# ================= 3) 무료 샘플 =================
def sample(path):
    d = Doc(path, "무료 샘플 · 무지출 달력"); c = d.c
    y = d.new(f"{YEAR}년 1월 무지출 달력 (무료 샘플)", "돈을 쓰지 않은 날은 동그라미를 칠하세요. 전체 버전은 머니템플릿 상점에서.")
    y = month_cal(c, M, y, W - 2 * M, YEAR, 1, cell_h=70)
    c.setFont("B", 10); c.setFillColor(INK); c.drawString(M, y - 22, "무지출 데이:        일         목표:        일")
    lines(c, M, y - 48, W - 2 * M, 4, gap=24, label="이번 달 돌아보기")
    d.save()

os.makedirs(OUT, exist_ok=True)
planner(os.path.join(OUT, f"{YEAR}_머니플래너.pdf"))
challenge(os.path.join(OUT, "저축챌린지팩.pdf"))
sample(os.path.join(OUT, "무료샘플_무지출달력.pdf"))
print("done")
