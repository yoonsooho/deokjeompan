# 로그인과 회원가입 `/login`, `/login?mode=register`

- `page.tsx`, `auth-form.tsx` 화면과 입력칸
- `actions.ts` 로그인, 가입, 로그아웃, 비밀번호·닉네임 바꾸기, 탈퇴

## 지킬 것
- 로그인 표시는 `cutlog_session` 쿠키 하나다. `httpOnly`라서 브라우저 코드에서 읽을 수 없다. 이 설정을 풀지 않는다.
- `?next=`로 돌아갈 곳은 반드시 `internalPath`로 확인한다. 다른 사이트로 보내는 데 쓰일 수 있다.
- 접속 주소(`X-Client-IP`)를 API에 넘기는 부분을 지우지 않는다. 비밀번호를 계속 찍어 보는 것을 막는 데 쓴다.
- 구글, 카카오 로그인은 아직 없다. 계획은 `docs/todo.md`에 있다.
