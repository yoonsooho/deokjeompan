# 퀴즈 풀기 `/anime/[slug]/quiz`

- `page.tsx` 문제를 받아 넘기기만 한다. 실제 게임은 `app/quiz/quiz-game.tsx`에 있다.
- `?next=`는 퀴즈를 마치고 리뷰를 쓰러 갈 곳이다. `internalPath`로 우리 사이트 주소인지 확인한다.
- 로그인하지 않아도 풀 수 있어야 한다.
