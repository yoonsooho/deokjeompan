# 공통 함수

- `api.ts` 누구나 볼 수 있는 데이터 가져오기. `session.ts` 로그인한 회원의 데이터 가져오기
- `send.ts` 서버 액션에서 로그인한 회원의 요청을 API에 보내기. 게시판, 월드컵, 티어표가 쓴다.
- `request.ts` 서버 액션이 아닌 주소에서 보낸 곳과 크기 확인하기
- `tier.ts` 티어표의 줄, 넣기, 친구에게 보내는 링크. `tier-draft.ts` 티어표 만들기의 입력 확인. `connection-error.ts` 저장이나 지우기가 서버에 닿지 못했을 때의 안내. 이것 없이 서버 액션을 부르면 인터넷이 끊겼을 때 화면 전체가 오류로 바뀐다. `tier-picture.ts` 티어표를 그림으로 그리기
- `guest-cookie.ts` 가입하지 않은 사람의 월드컵 선택을 한 번만 세는 번호. 화면을 열 때 `proxy.ts`가 준다.
- `client-address.ts` 횟수 제한에 쓰는 접속 주소
- `return-path.ts` 로그인 뒤 돌아갈 주소. `internalPath`는 다른 사이트로 새는 것을 막는다.
- `site.ts` 사이트 주소, 링크 미리보기(`shareCard`), 글 줄이기
- `date.ts` 한국 시간으로 표시. 서버 시간대가 한국이 아니라서 항상 이것을 쓴다.
- `daily-pick.ts` 오늘의 작품. `similar.ts` 비슷한 작품
- `rank-title.ts` 덕력 칭호. `user-path.ts` 프로필 주소. `watch-labels.ts` 내 애니 목록 이름
- `worldcup.ts` 월드컵의 대진과 고르기, 링크, 조사 붙이기. 덕점판이 만든 월드컵과 회원이 만든 월드컵이 함께 쓴다.
- `worldcup-draft.ts` 월드컵 만들기의 입력 확인과 적던 글 기억하기. 길이는 API(`worldcups/worldcups.controller.ts`)와 똑같이 센다.
- `photo-upload.ts` 브라우저에서 사진을 줄여 우리 웹 서버의 `/worldcup-photos`로 보내기. API를 직접 부르지 않는다.
