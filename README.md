# 돈계산기
정적 웹사이트(빌드 없음). `site/` 폴더를 그대로 호스팅하면 됩니다.

- 설정: `site/config.js` (사이트 주소, AdSense 번호, 연도별 요율)
- 계산 로직: `site/calc.js`
- 배포: Cloudflare Pages → 저장소 연결 → Build command 비움, Output directory `site`
- 배포 후 `config.js`의 url, `robots.txt`, `sitemap.xml`의 `claremarslovesmy.github.io/money-calc`를 실제 주소로 교체
