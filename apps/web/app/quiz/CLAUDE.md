# 퀴즈 목록 `/quiz`과 퀴즈 게임

- `page.tsx` 퀴즈가 있는 작품 목록
- `quiz-game.tsx` 문제 풀기와 결과 화면 (주소는 `/anime/[slug]/quiz`)
- `actions.ts` 답 제출, 다시 도전하기
- `ranking/` 덕력 랭킹

## 지킬 것
- 비회원이 푼 답은 `sessionStorage`에 두었다가 가입하고 돌아오면 자동으로 제출한다.
- 게임처럼 신나는 디자인을 유지한다.
