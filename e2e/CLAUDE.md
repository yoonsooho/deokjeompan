# E2E 테스트 (Playwright)

- 실행: 루트에서 `npm run test:e2e`(빌드 포함). 빌드가 되어 있으면 `npx playwright test -g "이름 일부"`로 하나만 돌린다.
- 서버 설정은 `playwright.config.ts`. 포트 3200, 4200~4203과 매번 새 DB를 쓴다. AniList는 `fake-anilist.mjs`가, 메일은 `test/fake-smtp.mjs`가 대신한다.
- `helpers.ts`의 `join()`은 부를 때마다 다른 회원을 새 브라우저로 만든다. 같은 회원의 탭을 더 열려면 `member.context.newPage()`.
- 테스트는 동시에 돌고 DB를 함께 쓴다. 제목과 이름에 `uniqueId()`를 붙이고 전체 개수를 확인하지 않는다.
- 확인하려는 것만 화면에서 누르고, 준비는 `call()`로 API에 바로 한다.
- 정해진 시간만큼 기다리는 코드(`waitForTimeout`) 대신 `expect(...)`로 화면이 바뀌기를 기다린다.
