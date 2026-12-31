# 작품 `/anime/[slug]`

- `page.tsx` 작품 정보, 회차 목록, 작품 감상, 비슷한 작품
- `watch-buttons.tsx`, `watch-actions.ts` 내 애니 목록에 담기. 같은 버튼을 다시 누르면 빠진다.
- 리뷰 폼은 `components/review-access.tsx`, 비슷한 작품은 `lib/similar.ts`

## 지킬 것
- 퀴즈가 없는 작품(`hasQuiz`가 false)은 퀴즈 버튼을 숨기고, 로그인만 하면 리뷰를 쓸 수 있다.
- 검색엔진용 정보(JSON-LD)를 만들 때 `<`를 바꾸는 부분을 지우지 않는다. 줄거리로 스크립트를 넣는 공격을 막는다.
- 읽는 화면이므로 움직임과 두꺼운 테두리를 늘리지 않는다.
