# API (NestJS + node:sqlite)

- 새 컨트롤러와 서비스는 `src/main.ts`의 `controllers`, `providers`에 직접 등록한다. 모듈 파일은 따로 없다.
- 테이블은 `src/database.ts`에서 만든다. 이미 돌고 있는 서버의 DB도 이어서 써야 하므로, 칸을 더할 때는 `PRAGMA table_info`로 확인한 뒤 `ALTER TABLE` 한다.
- 작성자는 항상 세션(`AccountsService`)에서 정한다. 요청 본문의 값을 믿지 않는다.
- 리뷰의 뱃지는 **처음 쓴 때의 것**으로 고정된다. 나중에 더 좋은 뱃지를 받아도 바꾸지 않는다.
- 글을 만드는 요청에는 `RateLimiter`로 횟수 제한을 둔다.
- AniList는 1분에 30번까지만 받는다. 전체 덤프는 약관 위반이다. 테스트에서는 `ANILIST_URL`로 가짜 서버를 쓴다.
- 한국 제목은 `korean-titles.ts`, 준비된 소개와 퀴즈는 `prepared-works.ts`에 있다.
- 테스트는 `test/*.test.cjs`이고 빌드된 `dist`를 불러온다. 루트의 `npm test`가 빌드까지 한다.
