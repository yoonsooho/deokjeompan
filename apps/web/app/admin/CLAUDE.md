# 관리 `/admin`

- `page.tsx` 탭: 하나씩 찾기, 여러 개 가져오기(`?view=browse`), 등록한 작품(`?view=list`), 신고(`?view=reports`), 백업(`?view=backup`)
- `catalog-tools.tsx` 여러 개 고르기, 제목 고치기, 지우기
- `report-row.tsx` 신고 처리. 월드컵과 티어표는 가리거나 다시 보이게 할 수도 있다. 가린 것은 신고가 0개여도 목록에 남는다.
- `actions.ts` 위 기능의 저장
- `backup-view.tsx`, `backup-form.tsx` 백업 화면. 월드컵과 티어표 사진이 쓴 양도 여기 나온다. 파일을 주고받아서 서버 액션 대신 `backup/route.ts`, `backup/restore/route.ts`로 보낸다.
- `quiz/[slug]/` 퀴즈 만들기

## 지킬 것
- 관리자인지는 API가 확인한다(`ADMIN_USERNAMES`). 화면에서 버튼을 숨기는 것만으로 막지 않는다.
- 서버 액션이 아닌 `backup/route.ts` 같은 주소는 다른 사이트가 보낸 요청을 저절로 막지 못한다. `backup/form.ts`의 `checkRequest`(보낸 곳과 크기는 `lib/request.ts`)로 **본문을 읽기 전에** 보낸 곳, 관리자, 크기를 확인한다.
- `admin.css`는 `/add`도 함께 쓴다.
