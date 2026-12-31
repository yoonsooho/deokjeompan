# 할 일

끝난 것은 지운다. 저장소가 공개되어 있으니 **키나 비밀번호는 절대 여기에 적지 않는다.** 이름만 적고 값은 서버의 `.env`에 넣는다.

## 구글, 카카오 로그인

키가 있어야 시작할 수 있다. 키를 만들 때 사이트 주소를 등록해야 하므로, **서버를 다시 올리고 주소(되도록 도메인)를 정한 뒤**에 한다. 주소가 바뀌면 등록한 주소도 바꿔야 한다.

### 주인이 준비할 것

| 서비스 | 만드는 곳 | 필요한 값 | 등록할 돌아올 주소 |
|---|---|---|---|
| 구글 | [Google Cloud Console](https://console.cloud.google.com/apis/credentials) → OAuth 클라이언트 ID(웹 애플리케이션) | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | `https://사이트주소/login/google/callback` |
| 카카오 | [Kakao Developers](https://developers.kakao.com/console/app) → 앱 만들기 → 카카오 로그인 켜기 | `KAKAO_REST_API_KEY`, `KAKAO_CLIENT_SECRET` | `https://사이트주소/login/kakao/callback` |

내 컴퓨터에서 시험하려면 `http://127.0.0.1:3100/login/google/callback`(카카오도 같은 모양)도 등록한다.

### 만들 때 정할 것

- 처음 온 사람은 닉네임만 정하면 가입되게 한다.
- 이미 아이디로 가입한 사람은 `내 정보`에서 구글이나 카카오를 연결한다. 이메일이 같다고 저절로 합치지 않는다. (남의 계정에 들어가는 길이 될 수 있다)
- 비밀번호가 없는 회원의 탈퇴 확인 방법을 정한다. 지금은 비밀번호로 확인한다.
- E2E에서는 가짜 로그인 서버를 쓴다. 실제 구글과 카카오 화면은 자동 테스트를 막는다.

## 이메일 인증 켜기

기능은 만들어져 있다. 메일 계정을 만들어 서버에 적으면 켜진다. 순서는 `docs/email.md`. 매일 자동 백업도 이때 같이 켠다(`docs/backup.md`).

## 서버

- 첫 서버를 종료하고, 완성되면 `docs/server.md` 순서로 다시 올린다. 템플릿은 실제 AWS에서 아직 만들어 보지 않았다.

## 작은 것

- 한국 제목이 없는 작품은 영어로 나온다. TMDB 무료 키가 있으면 더 채울 수 있다.
