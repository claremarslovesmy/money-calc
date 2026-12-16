# 머니템플릿 상점 (디지털 상품 판매)
- 상점 페이지: `site/shop/` (돈계산기와 함께 배포, 주소 `/shop/`)
- 결제 링크 설정: `site/shop/shop-config.js`의 `buyUrl` (Gumroad 상품 주소)
- 상품 파일 재생성 (판매 파일은 공개 사이트에 올리지 않습니다):
  - `python3 make_budget_xlsx.py 2027_자동가계부.xlsx`
  - `python3 make_pdfs.py 출력폴더 폰트폴더` (NanumGothic-Regular/Bold/ExtraBold.ttf, OFL 라이선스)
  - `python3 make_shop_pages.py` (상점 HTML 재생성)
