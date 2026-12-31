# 리뷰

- `reviews.service.ts` 리뷰 저장, 평점 계산, 예시 감상 넣기. 주소는 `anime/anime.controller.ts`에 있다.

## 지킬 것
- 리뷰의 뱃지(`badge_score`, `badge_total`)는 **처음 쓴 때의 것**이다. 쓴 당시의 뱃지를 보여주는 것이 의도다.
- `episode`가 0이면 작품 전체 감상이다.
