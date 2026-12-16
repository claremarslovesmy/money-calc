# 자소서핏 (AI 자기소개서 작성·첨삭 구독 서비스)

- 웹 화면: `site/` (정적, 빌드 없음) → GitHub Pages 자동 배포 (`.github/workflows/pages.yml`)
- 서버: Supabase 프로젝트 `jasofit` (cissoibkkwcixtiftobw, 서울), Edge Function `generate` (배포 완료)
- DB: `private.usage`(이용 횟수), `private.license`(이용권 확인 캐시). 자소서 본문은 저장하지 않음
- 차별점: 글자수 자동 맞춤, 채용공고를 붙여 넣으면 공고 키워드에 맞춰 쓰고 빠진 키워드를 알려 줌
- 검색 유입: check.html(문장 점검기), counter.html(글자수 세기), guide/(문항별 6종 + 직무별 6종, `python3 tools/make_guides.py`로 생성)
- 결제: Creem(판매 대리인, 한국 개인 가입·정산 가능) 월 구독 + 라이선스 키

## 수익 구조
무료 하루 2회 → 프로 월 9,900원(월 60회) 또는 7일 이용권 4,900원(단건, 공채 시즌용). 무료 글자수 세기 페이지(counter.html)로 검색 유입을 받아 AI 기능으로 전환.

## 오픈 전 남은 일 (본인 명의 필요)
1. GitHub에 공개 저장소 `jasofit` 만들기 → 이 폴더 내용을 올리면 자동 배포
   (Settings → Pages → Source: GitHub Actions)
2. Anthropic API 키 발급·크레딧 충전 → Supabase 대시보드 › Edge Functions › Secrets 에 `ANTHROPIC_API_KEY`
3. Creem 가입 → 상품(월 9,900원 구독, License key 켜기) 생성 → 결제 링크를 `site/config.js`의 `checkoutUrl`에,
   API 키를 Supabase Secrets `CREEM_API_KEY`에
4. (선택) Creem에 7일 이용권 단건 상품(4,900원, License key 유효기간 7일)을 만들고 결제 링크를 `checkoutUrl7`에
5. `site/config.js`의 `contactEmail` 입력 (결제사 심사용)

## 조정 가능한 설정 (Supabase Secrets)
CLAUDE_MODEL(기본 claude-opus-5-5), FREE_PER_DAY(2), PAID_PER_MONTH(60), GLOBAL_FREE_PER_DAY(30, 무료 사용자 전체 하루 상한 = 비용 안전장치), ALLOWED_ORIGINS
