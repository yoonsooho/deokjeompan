# 여러 화면이 같이 쓰는 부품

한 화면에서만 쓰는 부품은 여기 말고 그 화면 폴더에 둔다. 여기 것을 고치면 쓰는 화면을 모두 확인한다.

## 틀
- `session-header.tsx` 화면마다 맨 위에 넣는 메뉴. 로그인 상태와 새 소식 수를 가져온다. `current`로 지금 메뉴를 표시한다.
- `site-shell.tsx` 메뉴 모양(`Header`), 로고, 검색창, 아래쪽. 로그인, 404, 오류 화면은 로그인 상태가 필요 없어서 `Header`를 직접 쓴다.
- `back-button.tsx` 메뉴의 뒤로 가기. 홈을 뺀 모든 화면에 나온다. 앞서 본 화면이 없을 때 갈 곳은 `lib/back-path.ts`에 있다. 새 화면을 만들면 거기도 본다.
- `pager.tsx` 이전·다음 버튼(`Pager`)과 목록 나누기(`paginate`)

## 창
- `modal.tsx` 화면 위에 뜨는 창의 바탕. 새 창은 모두 이것으로 만든다.
- `confirm.tsx` 물어보기 `await ask(제목, { body, ok })`와 알리기 `tell(글)`. 버튼에는 "확인"보다 누르면 일어날 일을 적는다. 취소가 앞에 있어야 Enter를 잘못 눌러도 지워지지 않는다.

## 리뷰와 글
- `review-access.tsx` 리뷰를 쓸 수 있는지 보고 폼이나 안내를 보여준다. 퀴즈가 있는 작품은 뱃지가 있어야 한다.
- `review-form.tsx` 평점과 감상 입력. 쓰기, 고치기, 지우기가 한 폼에 있다.
- `reviews.tsx` 평점 별(`Rating`), 감상 카드와 목록. 스포일러는 접어서 보여준다.
- `board-row.tsx` 게시판, 내 정보, 프로필 목록의 한 줄

## 월드컵과 티어표
- `cup-card.tsx` 두 목록의 카드. `photo-zoom.tsx` 만들기에서 올린 사진을 눌러 크게 보기
- `cup-game.tsx` 둘 중 하나씩 고르기. `/quiz/worldcup`과 `/worldcups/[id]`가 함께 쓰고, 1등이 나온 뒤의 내용은 화면마다 넘긴다. 모양은 `app/quiz/quiz.css`에 있다.
- `cup-others.tsx` 1등이 나온 뒤 내 선택을 저장하고 모두의 1등을 보여준다. 저장에 실패해도 나머지 결과는 그대로 둔다.
- `cup-talk.tsx` 1등 바로 옆(휴대폰은 바로 아래)의 댓글. 댓글을 보려고 다른 화면으로 옮기게 하지 않는다. 방금 뽑은 1등이 사라지고 다시 볼 수 없어서다.
- `cup-ranks.tsx` 후보별 사람 수. `cup-results.tsx` 결과 화면의 내용. 모양은 `app/worldcups/worldcups.css`에 있다.
- `tier-board.tsx` 줄에 나눠 담는 티어표. 넣은 결과는 서버에 저장하지 않고 이 탭과 링크(`lib/tier.ts`)에만 담는다. 휴대폰에서는 끌기가 화면 넘기기와 부딪혀서 누르기로 한다.
- `tier-picture.tsx` 티어표 그림 창. 그림은 `lib/tier-picture.ts`가 브라우저에서 그린다. 다른 사이트의 그림은 우리 주소를 거쳐 받아야 파일로 만들 수 있다.
- `cup-picture.tsx` 후보 그림. 늦거나 못 받으면 이름 첫 글자를 보여준다. 회원 사진은 얼굴이 잘리지 않게 전체를 보여주고(`whole`), 가려지면 바로 안 보이도록 Next.js의 그림 저장을 쓰지 않는다.

## 뱃지
- `quiz-badge.tsx` 참여, 브론즈, 실버, 골드 표시. 리뷰 옆에는 **리뷰를 처음 쓴 때의 뱃지**를 넘긴다.
- `badge-grid.tsx` 모은 뱃지 모음

## 덕이와 배경
- `duck.tsx` 마스코트 덕이. 빈 화면 안내에 함께 쓴다. `mood`는 `happy`, `oops`
- `jumping-duck.tsx`, `scenery.tsx` 홈에서만 쓰는 점프하는 덕이와 하늘 배경
