# DB와 횟수 제한

- `database.ts` SQLite 연결과 대부분의 테이블. `anime`는 `anime/catalog.service.ts`, `reviews`는 `reviews/reviews.service.ts`에서 만든다.
- `rate-limiter.service.ts` 짧은 시간에 할 수 있는 횟수. 한도는 `limits`에 모아 둔다.

## 지킬 것
- 이미 돌고 있는 서버의 DB도 이어서 쓴다. 칸을 더할 때는 `CREATE TABLE`만 고치지 말고, `PRAGMA table_info`로 확인한 뒤 `ALTER TABLE` 한다. 빠뜨리면 `test/upgrade.test.cjs`가 실패한다. 그 테스트의 예전 DB는 고치지 않는다.
- `comments`, `likes`, `reports`의 `target_id`에는 외래 키가 없다. 리뷰나 글을 지우면 댓글과 좋아요는 트리거가 지우고, 신고는 관리자가 목록을 볼 때 정리된다.
- 횟수는 메모리에만 있어서 서버를 다시 켜면 처음부터 센다. 서버를 여러 대로 늘리면 공용 저장소로 옮겨야 한다.
