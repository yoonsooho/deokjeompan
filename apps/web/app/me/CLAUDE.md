# 내 정보 `/me`

- `page.tsx` 탭: 내 뱃지, 내 애니(`?tab=list`), 새 소식(`?tab=news`), 내 리뷰, 내 글
- `mark-news-seen.tsx` 새 소식을 본 것으로 표시
- `nickname-form.tsx`, `password-form.tsx`, `withdraw-form.tsx` 계정 관리. 저장은 `app/login/actions.ts`에 있다.

## 지킬 것
- 메뉴의 새 소식 숫자는 **보는 동안 남아 있고, 다른 화면으로 가면 사라진다.** 뒤로 가기로 나가도 사라져야 한다. `e2e/tabs.spec.ts`가 확인한다.
- 내 애니 목록은 본인에게만 보인다.
- 관리자 계정에는 회원 탈퇴를 보여주지 않는다.
