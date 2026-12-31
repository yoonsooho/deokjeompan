# 월드컵 하나 `/worldcups/[id]`

- `page.tsx` 권한과 안내, 링크 미리보기. 결과 링크는 `?pick=후보id`다.
- `cup-play.tsx` 시작 화면, 고르기, 결과. 고르는 부분은 `components/cup-game.tsx`를 쓴다.
- `delete-cup.tsx` 지우기 버튼
- `not-found.tsx` 지워졌거나 없는 월드컵 안내
- `hidden-cup.tsx` 가려진 월드컵 안내
- `results/` 모두의 1등과 댓글. 내용은 `components/cup-results.tsx`에 있다.
- `tier/` 후보를 줄에 나눠 담는 티어표. 내용은 `components/tier-board.tsx`, 모양은 `../tier.css`에 있다.
- `edit/` 고치기. 고칠 수 없는 사람은 월드컵 화면으로 보낸다.

## 지킬 것
- 고치고 지우고 신고할 수 있는지는 API가 준 `canEdit`, `canDelete`, `canReport`만 본다.
- 결과 링크에는 후보의 이름표만 담는다. 이름을 담으면 아무 말이나 띄울 수 있다.
- 링크 미리보기에 회원이 올린 사진을 쓰지 않는다. 가려진 월드컵은 주제도, 결과 화면은 순위와 후보 이름도 넣지 않는다.
- 처음 온 사람에게는 남들의 결과를 먼저 권하지 않는다. 자기 생각대로 고르게 하려는 것이다.
- 시작하면 두 후보가 휴대폰 한 화면에 보여야 해서 메뉴 탭과 설명을 빼고 주제만 남긴다.
