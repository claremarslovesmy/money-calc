// ===== 사이트 설정: 이 파일만 고치면 됩니다 =====
window.SITE = {
  name: "돈계산기",
  url: "https://claremarslovesmy.github.io/money-calc",     // 배포 후 실제 주소로 교체
  adsenseClient: "",                    // 예: "ca-pub-1234567890123456" (승인 후 입력하면 광고 자동 표시)
  gaId: "",                             // 선택: Google Analytics 측정 ID (예: "G-XXXXXXX")
  // 수익원 2: 제휴 링크 (쿠팡 파트너스 등). url이 비어 있으면 자동으로 숨김
  affiliates: {
    salary:    [{ title: "직장인 재테크 베스트셀러 보기", url: "" }],
    loan:      [{ title: "부동산·대출 공부 필독서 보기", url: "" }],
    savings:   [{ title: "가계부 다이어리 인기 상품 보기", url: "" }],
    hourly:    [{ title: "알바·자영업 필수템 보기", url: "" }],
    invest:    [{ title: "주식·ETF 투자 베스트셀러 보기", url: "" }]
  },
  // 수익원 3: 자매 서비스(디지털 상품 판매 사이트) 링크. 비어 있으면 숨김
  productUrl: "shop/",
  // 수익원 4: 후원 링크 (토스 익명 송금 링크, Buy Me a Coffee 등). 비어 있으면 숨김
  donateUrl: ""
};
// ===== 2027년 요율 (매년 1월 갱신) =====
window.RATES = {
  year: 2027,
  pension: 0.05,            // 국민연금 근로자 부담 (총 10%의 절반)
  pensionCap: 6590000,      // 기준소득월액 상한 (추정, 매년 7월 변경)
  pensionFloor: 410000,     // 기준소득월액 하한 (추정)
  health: 0.03595,          // 건강보험 근로자 부담 (총 7.19%의 절반, 2027 동결)
  ltcOfHealth: 0.139,       // 장기요양보험 = 건강보험료 × 이 비율 (2027 인상 반영 추정)
  employment: 0.009,        // 고용보험 근로자 부담
  interestTax: 0.154,       // 이자소득세 (지방세 포함)
  minWage: 10700            // 2027 최저시급
};
