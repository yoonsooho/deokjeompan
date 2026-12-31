# 작품과 AniList

- `anime.controller.ts` 작품, 회차, 최근 감상, 랭킹 주소. **리뷰 쓰기와 지우기 주소도 여기 있다.** `/api/health`는 배포가 확인하는 주소다.
- `catalog.service.ts` 작품 저장. `catalog.ts` 기본 작품 6개와 예시 감상
- `anilist.client.ts` AniList 요청과 변환. `catalog-sync.service.ts` 여러 개 가져오기, 매일 새벽 4시 갱신
- `admin.controller.ts` 관리자 기능. `anime-request.controller.ts` 회원이 작품 추가하기(하루 5개)
- `korean-titles.ts` 한국 제목. `prepared-works.ts` 인기작의 한국어 소개와 퀴즈
- `watchlist.controller.ts` 내 애니 목록

## 지킬 것
- AniList는 1분에 30번까지만 받는다. 전체 덤프는 약관 위반이라 하지 않는다. 테스트에서는 `ANILIST_URL`로 가짜 서버를 쓴다.
- 갱신(`refresh`)은 화수, 포스터, 연도, 장르만 바꾼다. 관리자가 고친 제목과 줄거리를 덮어쓰지 않는다.
- 관리자가 지운 작품(`removed_anime`)은 자동 추가나 회원 추가로 되살리지 않는다. 관리자가 직접 가져올 때만 돌아온다.
- `korean-titles.ts`와 `prepared-works.ts`의 번호는 AniList ID다. AniList에서 확인한 번호만 넣는다. 문제에는 결말을 드러내지 않는다.
- 새 관리자 주소에는 `requireAdmin`을 꼭 넣는다.
