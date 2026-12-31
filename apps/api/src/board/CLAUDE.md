# 게시판, 댓글, 신고

- `board.controller.ts`, `board.service.ts` 글, 댓글과 답글, 좋아요, 새 소식
- `reports.controller.ts`, `reports.service.ts` 신고와 관리자 처리

`kind`는 `posts`(자유글)와 `reviews`(애니 리뷰)다. 댓글과 좋아요는 둘 다 같은 테이블을 쓴다.

## 지킬 것
- 고치고 지울 수 있는지는 여기서 정해 `canEdit`, `canDelete`로 알려 준다. 리뷰는 신고 처리로만 지운다.
- 답글은 한 단계만 있다. 답글이 달린 댓글을 지우면 대화가 끊기지 않게 자리만 남긴다.
- 새 소식은 `news_seen_at` 뒤에 달린 댓글을 센다. `@닉네임 `으로 시작하는 답글도 그 사람의 새 소식이다.
