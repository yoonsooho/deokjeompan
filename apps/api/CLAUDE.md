# API (NestJS + Drizzle + SQLite)

`src/`는 기능별 폴더로 나뉜다. 고칠 폴더의 `CLAUDE.md`를 먼저 본다.

- `auth` 회원, 로그인, 프로필 / `anime` 작품, AniList, 관리, 내 애니 목록 / `quiz` 퀴즈, 뱃지, 덕력
- `reviews` 리뷰 저장 / `board` 게시판, 댓글, 좋아요, 새 소식, 신고 / `worldcups` 회원이 만든 월드컵과 사진
- `backup` 백업과 되살리기 / `common` DB, 횟수 제한

## 지킬 것
- `*.controller.ts`는 주소와 입력 확인, `*.service.ts`는 처리와 DB 저장을 맡는다.
- 주소를 새로 만들면 `test/permissions.test.cjs`가 저절로 로그인과 관리자 확인을 검사한다. 로그인 없이 저장하는 주소만 거기에 따로 적는다.
- 새 컨트롤러와 서비스는 `src/main.ts`의 `controllers`, `providers`에 직접 등록한다. 모듈 파일은 따로 없다.
- 글을 만드는 요청에는 `RateLimiter`로 횟수 제한을 두고, 한도를 `test/rules.test.cjs`에서 확인한다.
- 테스트는 `test/*.test.cjs`이고 빌드된 `dist`를 불러온다. 새 테스트는 `test/support.cjs`의 `startApi`로 새 DB와 서버를 켠다. 루트의 `npm test`가 빌드까지 한다.
