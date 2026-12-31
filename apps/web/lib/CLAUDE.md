# 공통 함수

- `api.ts` 누구나 볼 수 있는 데이터 가져오기. `session.ts` 로그인한 회원의 데이터 가져오기
- `return-path.ts` 로그인 뒤 돌아갈 주소. `internalPath`는 다른 사이트로 새는 것을 막으므로 느슨하게 바꾸지 않는다.
- `site.ts` 사이트 주소, 링크 미리보기(`shareCard`), 글 줄이기
- `date.ts` 한국 시간으로 표시. 날짜는 항상 이것을 쓴다. 서버 시간대는 한국이 아니다.
- `daily-pick.ts` 오늘의 작품. `similar.ts` 비슷한 작품
- `rank-title.ts` 덕력 칭호. `user-path.ts` 프로필 주소. `watch-labels.ts` 내 애니 목록 이름

`session.ts`는 서버에서만 쓴다. `'use client'` 파일에서 불러오지 않는다.
