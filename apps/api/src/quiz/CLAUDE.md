# 퀴즈, 뱃지, 덕력

- `quiz.controller.ts` 문제 내기와 채점
- `quiz.service.ts` 문제 저장, 관리자가 보낸 문제 확인(`parseQuestions`)
- `quiz-content.ts` 기본 작품의 문제. DB에 없을 때만 들어가므로, 여기를 고쳐도 이미 있는 서버의 문제는 바뀌지 않는다.
- `badges.service.ts` 뱃지 등급, 최고 기록, 덕력 순위

## 지킬 것
- 뱃지 등급이나 덕력 계산을 바꾸면 웹의 랭킹 설명과 `README.md`도 고친다.
- `quizVersion`은 문제 내용으로 만든 값이다. 문제를 푸는 사이 내용이 바뀐 것을 알아내는 데 쓴다.
