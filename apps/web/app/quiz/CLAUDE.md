# 퀴즈 목록 `/quiz`과 퀴즈 게임

- `page.tsx` 퀴즈가 있는 작품 목록
- `quiz-game.tsx` 문제 풀기와 결과 화면 (주소는 `/anime/[slug]/quiz`)
- `actions.ts` 답 제출, 다시 도전하기
- `ranking/` 덕력 랭킹

## 지킬 것
- 정답은 답을 모두 제출한 뒤에만 서버에서 받는다. 푸는 동안 브라우저에 정답을 보내지 않는다.
- 비회원이 푼 답은 `sessionStorage`에 두었다가 가입하고 돌아오면 자동으로 제출한다. 이 흐름은 `e2e/quiz-review.spec.ts`가 확인한다.
- 문제가 바뀌면 `quizVersion`이 달라져서 예전 답은 받지 않는다.
- 게임처럼 신나는 디자인을 유지한다.
