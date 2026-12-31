# DB와 횟수 제한

- `schema.ts` 모든 테이블의 정의. 타입도 여기서 나온다. `database.ts` DB를 열고 마이그레이션을 적용한다. 마이그레이션 파일은 `apps/api/drizzle/`에 있다.
- `rate-limiter.service.ts` 짧은 시간에 할 수 있는 횟수. 한도는 `limits`에 모아 둔다.

## 지킬 것
- 테이블을 바꾸는 순서: `schema.ts` 고치기 → `npm run db:generate -w @cutlog/api -- --name 무엇을_했는지` → 생긴 SQL을 읽어 보기 → 함께 커밋. 서버가 켜질 때 아직 안 한 파일만 적용한다.
- **이미 머지한 마이그레이션 파일은 고치거나 지우지 않는다.** 서버는 한 번 적용한 파일을 다시 보지 않는다. 고칠 것이 있으면 새 파일을 만든다.
- 칸이나 테이블을 지우거나 이름을 바꿀 때는 배포를 두 번으로 나눈다. 먼저 코드에서 안 쓰게 하고, 다음 배포에서 지운다. 그래야 문제가 생겼을 때 앞 버전으로 되돌릴 수 있다.
- 트리거와 `STRICT`는 `schema.ts`에 적을 수 없다. 새 테이블의 SQL에는 `STRICT`를 직접 붙이고, 트리거는 `db:generate`에 `--custom`을 붙여 빈 파일을 만들어 쓴다. Drizzle이 `posts`나 `reviews`를 새로 만들어 바꾸는 SQL을 내면 트리거가 사라지니 그 파일에서 다시 만든다.
- `legacy-database.ts`와 `test/upgrade.test.cjs`의 예전 DB는 마이그레이션을 쓰기 전의 모양이다. 새 칸을 만들어도 고치지 않는다.
- 서비스에서는 `storage.db`로 Drizzle을 쓴다. `storage.connection`은 백업처럼 SQLite를 직접 다룰 때만 쓴다.
- `comments`, `likes`, `reports`의 `target_id`에는 외래 키가 없다. 리뷰나 글을 지우면 댓글과 좋아요는 트리거가 지우고, 신고는 관리자가 목록을 볼 때 정리된다.
- 횟수는 메모리에만 있어서 서버를 다시 켜면 처음부터 센다. 서버를 여러 대로 늘리면 공용 저장소로 옮겨야 한다.
