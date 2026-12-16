// ===== 자소서핏 설정: 이 파일만 고치면 됩니다 =====
window.JF = {
  name: "자소서핏",
  url: "https://claremarslovesmy.github.io/jasofit",          // 배포 주소
  api: "https://cissoibkkwcixtiftobw.supabase.co/functions/v1/generate",
  checkoutUrl: "",          // Creem 결제 링크 (예: https://www.creem.io/payment/prod_xxx). 비어 있으면 '오픈 준비 중' 표시
  price: "월 9,900원",
  checkoutUrl7: "",         // 7일 이용권 결제 링크 (Creem 단건 상품, 라이선스 유효기간 7일). 비어 있으면 7일권 칸을 숨김
  price7: "4,900원",
  proLimit: 60,             // 서버 PAID_PER_MONTH 와 같게
  freeLimit: 2,             // 서버 FREE_PER_DAY 와 같게
  contactEmail: "",         // 고객 문의 메일 (결제사 심사에 필요)
  gaId: ""                  // 선택: Google Analytics 측정 ID
};
