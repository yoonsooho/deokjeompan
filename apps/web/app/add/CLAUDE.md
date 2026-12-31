# 회원이 작품 추가하기 `/add`

- `page.tsx` AniList 검색 결과
- `actions.ts` 추가하고 그 작품 화면으로 이동

## 지킬 것
- 하루에 추가할 수 있는 수와 남은 횟수는 API가 정한다.
- AniList는 한글을 잘 못 찾아서, 한글 제목은 `apps/api/src/anime/korean-titles.ts`에서 먼저 찾는다.
- 모양은 관리 화면의 `app/admin/admin.css`를 함께 쓴다.
