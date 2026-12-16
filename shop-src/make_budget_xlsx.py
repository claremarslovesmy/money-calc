"""2027 자동 가계부 엑셀 생성기. 사용: python3 make_budget_xlsx.py 출력경로.xlsx"""
import sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import DataBarRule, CellIsRule
from openpyxl.chart import BarChart, Reference
from openpyxl.utils import get_column_letter as L

YEAR = 2027
OUT = sys.argv[1] if len(sys.argv) > 1 else "2027_자동가계부.xlsx"
GREEN = "1F7A5A"; LIGHT = "E8F4EF"; GRAY = "F4F5F7"; RED = "C0392B"
F = "맑은 고딕"
thin = Side(style="thin", color="D0D5DD")
box = Border(left=thin, right=thin, top=thin, bottom=thin)
hdr_fill = PatternFill("solid", fgColor=GREEN)
hdr_font = Font(name=F, bold=True, color="FFFFFF")
won = '#,##0"원";[Red]-#,##0"원";"-"'

INCOME = ["월급", "부수입", "상여·보너스", "이자·배당", "용돈·기타수입"]
EXPENSE = [("주거·관리비", 600000), ("식비", 450000), ("카페·간식", 80000), ("교통·차량", 150000),
           ("통신", 70000), ("생활용품", 80000), ("의료·건강", 50000), ("보험", 150000),
           ("교육·자기계발", 100000), ("문화·여가", 100000), ("쇼핑·의류", 100000),
           ("경조사·선물", 50000), ("구독서비스", 30000), ("저축·투자", 500000), ("기타", 50000)]
PAY = ["현금", "체크카드", "신용카드", "계좌이체", "간편결제"]
ROWS = 150  # 월별 입력 가능 줄 수

wb = Workbook()

def header(ws, row, col, labels, widths=None):
    for i, t in enumerate(labels):
        c = ws.cell(row=row, column=col + i, value=t)
        c.fill = hdr_fill; c.font = hdr_font; c.alignment = Alignment(horizontal="center", vertical="center"); c.border = box
        if widths: ws.column_dimensions[L(col + i)].width = widths[i]

def title(ws, text, sub=None):
    ws["A1"] = text; ws["A1"].font = Font(name=F, size=18, bold=True, color=GREEN)
    if sub: ws["A2"] = sub; ws["A2"].font = Font(name=F, size=10, color="667085")
    ws.sheet_view.showGridLines = False

# ---------- 사용법 ----------
ws = wb.active; ws.title = "사용법"
title(ws, f"{YEAR} 자동 가계부", "입력만 하면 월별 합계, 예산 대비 지출, 연간 리포트가 자동으로 계산됩니다.")
steps = [
    "1. [설정] 시트에서 카테고리별 한 달 예산을 내 상황에 맞게 바꿔 주세요. 카테고리 이름도 바꿀 수 있습니다.",
    "2. 매일 또는 매주 [1월]~[12월] 시트에 날짜, 구분(수입/지출), 카테고리, 내용, 금액을 입력합니다.",
    "   구분·카테고리·결제수단은 칸을 누르면 나오는 목록에서 고르면 됩니다.",
    "3. 각 월 시트 오른쪽에서 이번 달 수입, 지출, 남은 돈, 카테고리별 예산 사용률을 바로 확인하세요.",
    "4. [연간요약] 시트에서 월별 저축률과 카테고리별 연간 지출, 그래프를 확인하세요.",
    "",
    "팁",
    "• 초록색 머리글 아래 흰 칸에만 입력하세요. 회색 칸은 자동 계산 칸입니다.",
    "• 예산 사용률이 100%를 넘으면 빨간색으로 표시됩니다.",
    "• 저축·투자도 '지출' 카테고리로 기록하면 실제 쓸 수 있는 돈이 정확히 보입니다.",
    "• Excel, Google 스프레드시트(파일 업로드 후 열기), Numbers, 한셀에서 사용할 수 있습니다.",
    "",
    "개인 사용 목적에 한해 사용할 수 있으며 재판매·재배포는 금지됩니다.",
]
for i, s in enumerate(steps):
    c = ws.cell(row=4 + i, column=1, value=s); c.font = Font(name=F, size=11, bold=(s == "팁"))
ws.column_dimensions["A"].width = 110

# ---------- 설정 ----------
st = wb.create_sheet("설정"); title(st, "설정", "카테고리 이름과 한 달 예산을 바꿀 수 있습니다.")
header(st, 4, 1, ["지출 카테고리", "월 예산"], [22, 16])
for i, (n, b) in enumerate(EXPENSE):
    st.cell(row=5 + i, column=1, value=n).border = box
    c = st.cell(row=5 + i, column=2, value=b); c.number_format = won; c.border = box
tot_r = 5 + len(EXPENSE)
st.cell(row=tot_r, column=1, value="합계").font = Font(name=F, bold=True)
c = st.cell(row=tot_r, column=2, value=f"=SUM(B5:B{tot_r-1})"); c.number_format = won; c.font = Font(name=F, bold=True); c.fill = PatternFill("solid", fgColor=GRAY)
header(st, 4, 4, ["수입 카테고리"], [22])
for i, n in enumerate(INCOME): st.cell(row=5 + i, column=4, value=n).border = box
header(st, 4, 6, ["결제수단"], [16])
for i, n in enumerate(PAY): st.cell(row=5 + i, column=6, value=n).border = box
header(st, 4, 8, ["구분"], [10])
st.cell(row=5, column=8, value="수입"); st.cell(row=6, column=8, value="지출")
# 구분에 따라 고를 카테고리: 전체 목록(지출+수입)
header(st, 4, 10, ["전체 카테고리(자동)"], [22])
allcats = [n for n, _ in EXPENSE] + INCOME
for i in range(len(allcats)):
    if i < len(EXPENSE): st.cell(row=5 + i, column=10, value=f"=A{5+i}")
    else: st.cell(row=5 + i, column=10, value=f"=D{5+i-len(EXPENSE)}")
E_RANGE = f"설정!$A$5:$A${4+len(EXPENSE)}"
B_RANGE = f"설정!$B$5:$B${4+len(EXPENSE)}"
I_RANGE = f"설정!$D$5:$D${4+len(INCOME)}"

# ---------- 월별 ----------
months = []
for m in range(1, 13):
    name = f"{m}월"; months.append(name)
    ws = wb.create_sheet(name)
    title(ws, f"{YEAR}년 {m}월 가계부")
    header(ws, 4, 1, ["날짜", "구분", "카테고리", "내용", "금액", "결제수단", "메모"], [12, 8, 16, 26, 14, 12, 20])
    last = 4 + ROWS
    for r in range(5, last + 1):
        for col in range(1, 8):
            c = ws.cell(row=r, column=col); c.border = box; c.font = Font(name=F)
        ws.cell(row=r, column=1).number_format = "m/d"
        ws.cell(row=r, column=5).number_format = won
    dv1 = DataValidation(type="list", formula1='"수입,지출"', allow_blank=True); dv1.add(f"B5:B{last}")
    dv2 = DataValidation(type="list", formula1=f"=설정!$J$5:$J${4+len(allcats)}", allow_blank=True); dv2.add(f"C5:C{last}")
    dv3 = DataValidation(type="list", formula1=f"=설정!$F$5:$F${4+len(PAY)}", allow_blank=True); dv3.add(f"F5:F{last}")
    for d in (dv1, dv2, dv3): ws.add_data_validation(d)
    ws.freeze_panes = "A5"
    B = f"$B$5:$B${last}"; C = f"$C$5:$C${last}"; E = f"$E$5:$E${last}"
    # 요약
    header(ws, 4, 9, ["이번 달 요약", ""], [18, 16])
    rows = [("수입", f'=SUMIFS({E},{B},"수입")'), ("지출", f'=SUMIFS({E},{B},"지출")'),
            ("남은 돈", "=J5-J6"), ("저축률", '=IF(J5=0,0,(J5-J6+SUMIFS(' + E + ',' + C + ',"저축·투자"))/J5)'),
            ("예산 총액", f"=SUM({B_RANGE})"), ("생활비 예산 사용률", "=IF(J9=0,0,(J6-SUMIFS(" + E + "," + C + ',"저축·투자"))/(J9-INDEX(' + B_RANGE + ',MATCH("저축·투자",' + E_RANGE + ',0))))')]
    for i, (k, f) in enumerate(rows):
        a = ws.cell(row=5 + i, column=9, value=k); a.border = box; a.font = Font(name=F, bold=True)
        b = ws.cell(row=5 + i, column=10, value=f); b.border = box; b.fill = PatternFill("solid", fgColor=GRAY); b.font = Font(name=F, bold=True)
        b.number_format = "0.0%" if k in ("저축률", "생활비 예산 사용률") else won
    ws.cell(row=8, column=10).font = Font(name=F, bold=True, color=GREEN)
    header(ws, 12, 9, ["카테고리", "지출", "예산", "사용률"], [18, 16, 14, 10])
    for i in range(len(EXPENSE)):
        r = 13 + i
        ws.cell(row=r, column=9, value=f"=설정!A{5+i}")
        ws.cell(row=r, column=10, value=f'=SUMIFS({E},{C},I{r},{B},"지출")').number_format = won
        ws.cell(row=r, column=11, value=f"=설정!B{5+i}").number_format = won
        ws.cell(row=r, column=12, value=f"=IF(K{r}=0,0,J{r}/K{r})").number_format = "0%"
        for col in range(9, 13):
            c = ws.cell(row=r, column=col); c.border = box; c.font = Font(name=F)
            if col > 9: c.fill = PatternFill("solid", fgColor=GRAY)
    er = 12 + len(EXPENSE)
    ws.conditional_formatting.add(f"L13:L{er}", CellIsRule(operator="greaterThan", formula=["1"], font=Font(color=RED, bold=True)))
    ws.conditional_formatting.add(f"J13:J{er}", DataBarRule(start_type="num", start_value=0, end_type="max", color="7CC4A4"))
    ir = er + 2
    header(ws, ir, 9, ["수입 카테고리", "금액"])
    for i in range(len(INCOME)):
        r = ir + 1 + i
        ws.cell(row=r, column=9, value=f"=설정!D{5+i}").border = box
        c = ws.cell(row=r, column=10, value=f'=SUMIFS({E},{C},I{r},{B},"수입")'); c.number_format = won; c.border = box; c.fill = PatternFill("solid", fgColor=GRAY)
    # 예시 데이터 (1월만)
    if m == 1:
        ex = [(f"{YEAR}-01-01", "수입", "월급", "1월 급여(예시)", 3200000, "계좌이체"),
              (f"{YEAR}-01-02", "지출", "식비", "장보기(예시)", 68000, "체크카드"),
              (f"{YEAR}-01-03", "지출", "카페·간식", "커피(예시)", 4800, "간편결제"),
              (f"{YEAR}-01-05", "지출", "주거·관리비", "월세·관리비(예시)", 620000, "계좌이체"),
              (f"{YEAR}-01-10", "지출", "저축·투자", "적금 자동이체(예시)", 500000, "계좌이체")]
        import datetime
        for i, row in enumerate(ex):
            for j, v in enumerate(row):
                if j == 0: v = datetime.date.fromisoformat(v)
                ws.cell(row=5 + i, column=1 + j, value=v)
        ws["D2"] = "※ 회색 글씨의 '(예시)' 줄은 지우고 사용하세요."; ws["D2"].font = Font(name=F, size=9, color="98A2B3")

# ---------- 연간요약 ----------
ys = wb.create_sheet("연간요약", 1); title(ys, f"{YEAR} 연간 요약", "월별 시트에 입력하면 자동으로 채워집니다.")
header(ys, 4, 1, ["월", "수입", "지출", "남은 돈", "저축·투자", "저축률"], [8, 16, 16, 16, 16, 10])
for i, mn in enumerate(months):
    r = 5 + i
    ys.cell(row=r, column=1, value=mn)
    ys.cell(row=r, column=2, value=f"='{mn}'!J5")
    ys.cell(row=r, column=3, value=f"='{mn}'!J6")
    ys.cell(row=r, column=4, value=f"=B{r}-C{r}")
    ys.cell(row=r, column=5, value=f"=SUMIFS('{mn}'!$E$5:$E${4+ROWS},'{mn}'!$C$5:$C${4+ROWS},\"저축·투자\")")
    ys.cell(row=r, column=6, value=f"='{mn}'!J8")
    for col in range(1, 7):
        c = ys.cell(row=r, column=col); c.border = box; c.font = Font(name=F)
        c.number_format = "0.0%" if col == 6 else won
tr = 17
ys.cell(row=tr, column=1, value="합계")
for col, f in [(2, "=SUM(B5:B16)"), (3, "=SUM(C5:C16)"), (4, "=SUM(D5:D16)"), (5, "=SUM(E5:E16)"), (6, "=IF(B17=0,0,(D17+E17)/B17)")]:
    ys.cell(row=tr, column=col, value=f)
for col in range(1, 7):
    c = ys.cell(row=tr, column=col); c.font = Font(name=F, bold=True); c.fill = PatternFill("solid", fgColor=LIGHT); c.border = box
    c.number_format = "0.0%" if col == 6 else won

cr = 20
ys.cell(row=cr - 1, column=1, value="카테고리별 월 지출").font = Font(name=F, size=13, bold=True, color=GREEN)
header(ys, cr, 1, ["카테고리"] + months + ["합계", "월평균"])
ys.column_dimensions["A"].width = 16
for j in range(2, 16): ys.column_dimensions[L(j)].width = max(ys.column_dimensions[L(j)].width or 0, 12)
for i in range(len(EXPENSE)):
    r = cr + 1 + i
    ys.cell(row=r, column=1, value=f"=설정!A{5+i}")
    for j, mn in enumerate(months):
        ys.cell(row=r, column=2 + j, value=f"=SUMIFS('{mn}'!$E$5:$E${4+ROWS},'{mn}'!$C$5:$C${4+ROWS},$A{r},'{mn}'!$B$5:$B${4+ROWS},\"지출\")")
    ys.cell(row=r, column=14, value=f"=SUM(B{r}:M{r})")
    ys.cell(row=r, column=15, value=f"=N{r}/12")
    for col in range(1, 16):
        c = ys.cell(row=r, column=col); c.border = box; c.font = Font(name=F, bold=(col >= 14))
        if col > 1: c.number_format = '#,##0;-#,##0;"-"'
ys.freeze_panes = "B5"

ch = BarChart(); ch.type = "col"; ch.title = "월별 수입과 지출"; ch.height = 8; ch.width = 18
ch.add_data(Reference(ys, min_col=2, max_col=3, min_row=4, max_row=16), titles_from_data=True)
ch.set_categories(Reference(ys, min_col=1, min_row=5, max_row=16))
ys.add_chart(ch, "H3")

for w in wb.worksheets:
    w.sheet_properties.tabColor = GREEN if w.title in ("사용법", "연간요약", "설정") else "7CC4A4"
wb.active = 0
wb.save(OUT); print("saved", OUT)
