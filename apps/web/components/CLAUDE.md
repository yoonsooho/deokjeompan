# 여러 화면이 같이 쓰는 부품

한 화면에서만 쓰는 부품은 여기 말고 그 화면 폴더에 둔다. 여기 것을 고치면 쓰는 화면을 모두 확인한다.

## 틀
- `session-header.tsx` 화면마다 맨 위에 넣는 메뉴. 로그인 상태와 새 소식 수를 가져온다. `current`로 지금 메뉴를 표시한다.
- `site-shell.tsx` 메뉴 모양(`Header`), 로고, 검색창, 아래쪽. 로그인, 404, 오류 화면은 로그인 상태가 필요 없어서 `Header`를 직접 쓴다.
- `pager.tsx` 이전·다음 버튼(`Pager`)과 목록 나누기(`paginate`)

## 리뷰와 글
- `review-access.tsx` 리뷰를 쓸 수 있는지 보고 폼이나 안내를 보여준다. 퀴즈가 있는 작품은 뱃지가 있어야 한다.
- `review-form.tsx` 평점과 감상 입력. 쓰기, 고치기, 지우기가 한 폼에 있다. `form`의 `action`으로 바꾸면 제출한 뒤 고른 평점이 풀리므로 `onSubmit`을 유지한다.
- `reviews.tsx` 평점 별(`Rating`), 감상 카드와 목록. 스포일러는 접어서 보여준다.
- `board-row.tsx` 게시판, 내 정보, 프로필 목록의 한 줄

## 뱃지
- `quiz-badge.tsx` 참여, 브론즈, 실버, 골드 표시. 리뷰 옆에는 **리뷰를 처음 쓴 때의 뱃지**를 넘긴다.
- `badge-grid.tsx` 모은 뱃지 모음

## 덕이와 배경
- `duck.tsx` 마스코트 덕이. 빈 화면 안내에 함께 쓴다. `mood`는 `happy`, `oops`
- `jumping-duck.tsx`, `scenery.tsx` 홈에서만 쓰는 점프하는 덕이와 하늘 배경
