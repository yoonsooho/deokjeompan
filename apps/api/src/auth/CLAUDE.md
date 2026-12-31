# 회원과 로그인

- `auth.controller.ts` 가입, 로그인, 닉네임·비밀번호 바꾸기, 탈퇴, 내 정보, 내 뱃지
- `accounts.service.ts` 비밀번호 확인, 세션, 관리자 확인(`isAdmin`, 환경변수 `ADMIN_USERNAMES`)
- `profiles.controller.ts` 누구나 보는 프로필

## 지킬 것
- 로그인이 꼭 필요하면 `requireAccount`, 없어도 되면 `findAccount`를 쓴다.
- 비밀번호와 로그인 토큰을 로그로 남기지 않는다.
- 회원 정보를 담는 테이블을 새로 만들면 `withdraw`에서 지우고, 탈퇴 테스트(`test/permissions.test.cjs`)에서 그 기능을 한 번 쓰게 한다.
