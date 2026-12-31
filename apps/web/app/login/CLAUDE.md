# 로그인과 회원가입 `/login`, `/login?mode=register`

- `page.tsx`, `auth-form.tsx` 화면과 입력칸
- `actions.ts` 로그인, 가입, 로그아웃, 비밀번호·닉네임 바꾸기, 탈퇴

## 지킬 것
- 로그인은 `cutlog_session` 쿠키 하나로 유지된다.
- `X-Client-IP`는 API가 비밀번호를 계속 찍어 보는 곳을 막는 데 쓴다. Caddy가 적어 준 주소를 넘긴다.
- 구글, 카카오 로그인은 아직 없다. 계획은 `docs/todo.md`에 있다.
