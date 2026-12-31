# 퀴즈 만들기 `/admin/quiz/[slug]`

- `page.tsx` 저장된 문제를 불러온다. 없으면 준비된 문제(`apps/api/src/anime/prepared-works.ts`)로 채운다.
- `quiz-editor.tsx` 문제 5개, 문제마다 정답 1개와 오답 3개

## 지킬 것
- 저장하는 순간부터 그 작품은 퀴즈를 풀어야 새 리뷰를 쓸 수 있다. 이미 쓴 리뷰와 받은 뱃지는 그대로 둔다.
