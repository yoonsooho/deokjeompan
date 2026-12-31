# 관리 `/admin`

- `page.tsx` 탭: 하나씩 찾기, 여러 개 가져오기(`?view=browse`), 등록한 작품(`?view=list`), 신고(`?view=reports`)
- `catalog-tools.tsx` 여러 개 고르기, 제목 고치기, 지우기
- `report-row.tsx` 신고 처리
- `actions.ts` 위 기능의 저장
- `quiz/[slug]/` 퀴즈 만들기

## 지킬 것
- 관리자인지는 API가 확인한다(`ADMIN_USERNAMES`). 화면에서 버튼을 숨기는 것만으로 막지 않는다.
- 기본 작품과 리뷰가 있는 작품은 지울 수 없다.
- `admin.css`는 `/add`도 함께 쓴다.
