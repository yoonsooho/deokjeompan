# 회원이 작품 추가하기 `/add`

- `page.tsx` AniList 검색 결과
- `actions.ts` 추가하고 그 작품 화면으로 이동

## 지킬 것
- 로그인한 회원이 하루 5개까지 추가할 수 있다. 남은 횟수는 API가 준다.
- 성인 작품과 관리자가 지운 작품은 추가할 수 없다. (API가 막는다)
- 한글 검색이 되어야 한다. 한글 제목은 `apps/api/src/anime/korean-titles.ts`에서 찾는다.
- 모양은 관리 화면의 `app/admin/admin.css`를 함께 쓴다.
