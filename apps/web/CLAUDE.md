@AGENTS.md

# 웹 (Next.js App Router)

- 모든 화면은 요청마다 서버에서 그린다. 데이터는 `lib/api.ts`(누구나)와 `lib/session.ts`(로그인)로만 가져온다. 브라우저가 API를 직접 부르지 않는다.
- 저장은 각 화면 폴더의 서버 액션(예: `app/board/actions.ts`)에서 한다. 실패하면 사용자가 쓰던 내용을 지우지 말고 안내를 보여준다.
- 여러 화면에서 쓰는 부품은 `components/`, 한 화면에서만 쓰면 그 화면 폴더에 둔다.
- 저장하거나 지운 뒤 다른 화면으로 옮길 때는 `RedirectType.replace`나 `router.replace`를 쓴다. 뒤로 갔을 때 끝난 입력 화면이나 지운 글이 나오지 않게 하려는 것이다.
- 디자인: 홈과 퀴즈는 통통 튀게, 읽는 화면은 차분하게. 작품과 회차는 `detail-main`, 나머지는 `calm-main`을 쓴다. 마스코트는 오리 "덕이"(`components/duck.tsx`).
- 마우스를 올리면 떠오르는 것을 새로 만들면 `app/globals.css` 맨 아래의 떨림 막는 목록과 `e2e/pages.spec.ts`의 떨림 확인 목록에 넣는다.
- `proxy.ts`는 글자가 깨진 주소를 404로 보낸다. 여기를 지나는 요청은 본문이 10MB에서 잘리므로 주소를 넓게 걸지 않는다.
- 새 화면을 만들면 `e2e/pages.spec.ts`의 화면 목록에 넣는다. 360px 폭에서 넘치는지 확인한다.
- `lib/`의 계산은 `test/lib.test.mjs`에서 확인한다.
