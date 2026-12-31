# 덕점판 (Deokjeompan)

"그 애니, 진짜 봤어요?" 작품마다 5문제로 덕력을 확인하고 친구에게 도전장을 보내는 사이트입니다. 테스트를 마치면 뱃지를 달고 작품과 회차에 평점과 감상을 남길 수 있습니다.

## 로컬 실행

Node.js 24.12 이상과 npm을 사용합니다. nvm을 쓰는 경우 프로젝트 루트에서 `nvm use`로 버전을 전환할 수 있습니다.

```bash
npm ci
npm run dev
```

- 웹 앱은 [127.0.0.1:3100](http://127.0.0.1:3100)에서 열립니다.
- API 상태는 [127.0.0.1:4000/api/health](http://127.0.0.1:4000/api/health)에서 확인할 수 있습니다.
- `npm run dev:web`과 `npm run dev:api`로 각각 실행할 수 있습니다. 두 프로세스가 모두 실행 중이어야 웹에서 데이터를 확인할 수 있습니다.
- 프로덕션 빌드는 `npm run build`, 빌드 결과를 가동할 때는 `npm start`, 타입 검사는 `npm run typecheck`를 사용합니다.

## 테스트

```bash
npm test
```

API 규칙을 빠르게 확인합니다. 푸시할 때 자동으로 돕니다.

```bash
npm run test:e2e
```

실제 브라우저로 가입, 퀴즈, 리뷰, 게시판, 여러 탭 로그인을 눌러 봅니다. 처음 한 번은 `npx playwright install chromium`이 필요합니다. 테스트 전용 DB와 포트를 쓰므로 개발 중인 데이터는 바뀌지 않습니다. PR마다 자동으로 돌고, 실패하면 배포되지 않습니다.

## 모노레포

| 경로 | 역할 |
| --- | --- |
| `apps/web` | Next.js App Router. 작품 검색, 장르 필터, 평점순 목록, 작품·회차 상세, 감상 작성 UI, 회원가입·로그인, 작품 퀴즈, 내 정보 |
| `apps/api` | NestJS REST API. 작품 카탈로그, 평점 집계, 리뷰 작성 권한, 계정·세션, 퀴즈 출제·채점과 뱃지 저장 |
| `packages/contracts` | 양쪽에서 쓰는 TypeScript 응답 타입 |

Next.js 서버가 `API_URL`을 사용해 NestJS에 요청합니다. 환경을 바꾸려면 `apps/web/.env.example`을 `apps/web/.env.local`로, `apps/api/.env.example`을 `apps/api/.env`로 복사해 수정합니다. HTTPS 환경에서 운영할 때는 웹의 `SITE_URL`을 HTTPS 주소로 지정해 세션 쿠키를 Secure로 설정합니다.

## 데이터

작품 목록은 SQLite의 `anime` 테이블에 저장됩니다. 처음 실행하면 기본 작품 6개(`apps/api/src/anime/catalog.ts`)가 들어가고, 이후 작품은 관리자가 AniList에서 가져옵니다. 작품 정보와 이미지는 [AniList](https://anilist.co/)를 사용했습니다. 예시 감상에는 샘플 표시가 붙으며 초기 평점에 포함됩니다. 빈 데이터로 시작하려면 새 `DATABASE_PATH`를 지정하고 `SEED_SAMPLE_REVIEWS=false`를 설정합니다.

DB는 [Drizzle](https://orm.drizzle.team/)로 다룹니다. 테이블은 `apps/api/src/common/schema.ts`에 정의하고, 바꾼 뒤 `npm run db:generate -w @cutlog/api`를 실행하면 `apps/api/drizzle/`에 마이그레이션 파일이 생깁니다. 서버가 켜질 때 아직 적용하지 않은 파일만 순서대로 적용합니다.

SQLite 파일은 기본적으로 `apps/api/data/cutlog.sqlite`에 저장됩니다. 첫 실행에 생성되며 서버를 재시작해도 감상이 보존됩니다. 같은 계정으로 같은 작품 또는 회차에 다시 저장하면 기존 평가가 갱신됩니다. 작품과 회차 평점은 별도로 집계되며, 스포일러로 표시한 감상은 방문자가 펼쳐 볼 수 있습니다.

## 리뷰 작성과 뱃지

퀴즈는 가입하지 않아도 풀 수 있습니다. 결과 화면에서 가입하면 다시 풀지 않아도 뱃지가 저장됩니다.

1. 아이디, 닉네임, 비밀번호로 가입하거나 로그인합니다. 가입 비밀번호는 9~128자입니다.
2. 리뷰를 남길 작품의 퀴즈 5문제를 모두 풀고 결과를 확인합니다. 해당 작품과 그 회차의 리뷰 폼이 열립니다.
3. 정답 수에 따라 참여(0개), 브론즈(1~2개), 실버(3~4개), 골드(5개) 뱃지를 받습니다. 다시 풀어 점수를 올리면 그 작품의 최고 뱃지가 갱신됩니다.
4. 리뷰의 닉네임 옆에는 그 리뷰를 처음 쓴 때의 뱃지가 표시됩니다. 상단 **내 정보**에서 모은 작품별 뱃지를 볼 수 있습니다.

기존 게스트와 샘플 감상은 계속 조회할 수 있습니다. 새 리뷰는 로그인 계정에 연결됩니다. 계정·세션·뱃지도 같은 SQLite 파일에 저장됩니다.

문제는 제작사와 공식 배급사의 작품 소개 및 캐릭터 자료를 바탕으로 작성했습니다.

- [장송의 프리렌](https://madhouse.co.jp/english/works/tv_frieren-anime/) · [던전밥](https://www.netflix.com/tudum/articles/delicious-in-dungeon-release-date-news) · [약사의 혼잣말](https://www.ntv.co.jp/english/pc/2023/10/The-Apothecary-Diaries.html)
- [봇치 더 록!](https://www.aniplus-asia.com/show/bocchi-the-rock/) · [모브사이코 100 II](https://mobpsycho100.com/2nd/) · [바이올렛 에버가든](https://www.kyotoanimation.co.jp/en/works/violet/)

## 전체 회차와 게시판

- `/episodes`: 모든 작품의 회차별 평점을 한 화면에서 봅니다. 평점 있는 회차만 볼 수도 있습니다.
- `/board`: **전체 / 애니 리뷰 / 자유게시판** 탭이 있습니다. 전체에서는 둘을 최신순으로 합쳐 보여줍니다. 애니 리뷰는 작품과 회차로 거를 수 있고, 평점만 남긴 리뷰는 목록에 나오지 않습니다.
- 자유게시판 글쓰기와 댓글은 로그인한 회원이면 누구나 할 수 있습니다(퀴즈 불필요). 댓글은 애니 리뷰와 자유게시판 글 모두에 달립니다. 댓글에는 답글을 달 수 있고, 답글이 있는 댓글을 지우면 "삭제된 댓글이에요"로 자리가 남습니다.
- 글 수정은 쓴 사람만, 글과 댓글 삭제는 쓴 사람과 관리자(`ADMIN_USERNAMES`)가 할 수 있습니다. 글이나 리뷰를 지우면 댓글도 함께 지워집니다.

## AniList에서 작품 가져오기

API의 `ADMIN_USERNAMES`에 관리자 아이디를 적고(쉼표로 여러 명) 그 아이디로 로그인하면 `/admin`을 쓸 수 있습니다.

- **하나씩 찾기**: 작품을 검색해서 하나씩 추가합니다.
- **여러 개 가져오기**: 시즌별 또는 전체 인기순 목록에서 골라 한 번에 최대 50개를 추가합니다.
- **등록한 작품**: 제목을 고치거나, 리뷰가 없는 작품을 지우거나, 전체를 새로고침합니다.
- **새 서버의 첫 실행**: 가져온 작품이 하나도 없고 `ANILIST_AUTO_IMPORT`가 0이 아니면, 퀴즈가 준비된 유명작과 이번 시즌 인기작을 자동으로 채웁니다.
- **매일 새벽 4시(한국 시간) 자동 작업**: 이번 시즌 인기작 상위 `ANILIST_AUTO_IMPORT`개를 추가하고, 가져온 작품의 화수·포스터·장르를 갱신합니다. 관리자가 지운 작품은 다시 추가하지 않습니다.

작품은 AniList ID로 구분하므로 같은 작품이 두 번 등록되지 않습니다. 한국어 제목은 미리 정리해 둔 인기작 제목(`apps/api/src/anime/korean-titles.ts`)을 먼저 쓰고, 없으면 AniList 별칭 중 한글이 들어간 첫 번째 값, 그것도 없으면 영어 또는 로마자 제목을 씁니다. 고친 제목은 갱신해도 유지됩니다. 줄거리는 AniList의 영어 설명을 쓰되, 준비된 작품(`apps/api/src/anime/prepared-works.ts`)은 한국어 소개와 퀴즈가 함께 들어갑니다.

[AniList 이용약관](https://docs.anilist.co/guide/terms-of-use)은 데이터를 대량으로 모으는 것을 금지합니다. 그래서 전체 목록을 덤프하지 않고 필요한 작품만 가져옵니다.

가져온 작품에는 처음에 퀴즈가 없으므로, 관리자가 만들기 전까지 로그인한 회원은 퀴즈 없이 바로 리뷰를 쓸 수 있고, 리뷰에 뱃지는 붙지 않습니다. 기본 작품 6개는 지금처럼 퀴즈를 마쳐야 리뷰를 쓸 수 있습니다.

## 덕력 테스트와 도전장

결과 화면의 **친구에게 도전장 보내기**를 누르면 내 점수가 담긴 링크(`/anime/작품/quiz?score=4`)가 바로 복사되고, 다시 복사하거나 휴대폰의 공유 창으로 보낼 수 있습니다. 받은 사람에게는 "친구는 5문제 중 4개 맞혔어요. 이길 수 있어요?"가 미리보기와 화면에 나오고, 다 풀면 점수를 견줘 줍니다. 가입은 필요 없습니다. 점수는 주소에 적힌 값이라 순위나 뱃지에는 쓰지 않습니다.

## 최강자 월드컵

`/quiz/worldcup`에서 애니 캐릭터 16명 중 더 센 쪽을 15번 골라 최강자를 뽑습니다. 가입은 필요 없습니다. 결과 링크(`?pick=saitama`)를 받은 친구는 내가 뽑은 최강자를 보고 자기 월드컵을 하고, 끝나면 둘의 생각이 같은지 보여 줍니다. 결과는 저장하지 않으며 덕력과 뱃지에도 영향이 없습니다. 후보는 `apps/web/lib/worldcup.ts`에 있습니다.

## 오늘의 작품

홈 맨 위에는 퀴즈가 있는 작품 중 하나가 나오고, 한국 시간 자정마다 바뀝니다. (`apps/web/lib/daily-pick.ts`)

## 비슷한 작품

작품 화면 아래에 장르가 많이 겹치는 작품을 6개까지 보여 줍니다. (`apps/web/lib/similar.ts`)

## 회원 프로필과 게시판 검색

- 닉네임을 누르면 `/users/닉네임`에서 뱃지, 덕력 순위, 쓴 리뷰와 글을 볼 수 있습니다. 로그인 아이디와 내 애니 목록은 보이지 않습니다.
- 게시판의 인기순은 좋아요와 댓글을 더한 수가 많은 순서입니다.
- 게시판은 제목, 내용, 작품 이름으로 찾습니다. 스포일러 감상은 작품 이름으로만 찾아집니다.

## 닉네임 바꾸기

`내 정보`에서 하루 3번까지 바꿀 수 있습니다. 전에 쓴 글과 나를 부른 답글(`@닉네임`)에도 새 닉네임이 보입니다. 로그인 아이디는 바뀌지 않습니다.

## 내 애니 목록

작품 화면에서 보고 싶어요, 보는 중, 다 봤어요 중 하나를 표시하면 `내 정보 → 내 애니`에 모입니다. 같은 버튼을 다시 누르면 빠집니다. 본인에게만 보입니다.

## 신고와 회원 탈퇴

- 로그인한 회원은 다른 사람의 리뷰, 자유글, 댓글을 신고할 수 있습니다. 관리자는 `/admin?view=reports`에서 내용을 지우거나 신고만 닫습니다.
- `내 정보 → 회원 탈퇴`는 비밀번호를 확인한 뒤 계정과 쓴 내용을 모두 지웁니다. 남의 답글이 달린 댓글은 "삭제된 댓글" 자리만 남습니다. 관리자 계정은 탈퇴할 수 없습니다.

## 덕력 랭킹, 좋아요, 새 소식

- 덕력은 맞힌 문제 하나에 10점, 5문제를 모두 맞히면 30점을 더합니다. 작품마다 최고 기록만 세고 `/quiz/ranking`에서 순위와 칭호를 보여줍니다.
- 리뷰와 자유글에 한 사람이 한 번씩 좋아요를 누를 수 있습니다.
- 로그인한 회원은 리뷰 화면에서 좋아요를 누른 사람의 닉네임을 볼 수 있습니다. 자유글에서는 수만 보입니다.
- 내 리뷰나 글에 달린 댓글, 내 댓글에 달린 답글은 `내 정보 → 새 소식`에 모이고, 보지 않은 수가 메뉴에 표시됩니다.

## 회원이 작품 추가하기

로그인한 회원은 `/add`에서 AniList 작품을 찾아 하루(24시간) 5개까지 추가할 수 있습니다. 성인 작품과 관리자가 지운 작품은 추가할 수 없고, 제목 수정과 삭제는 관리자만 합니다. 관리 화면의 등록한 작품에는 누가 추가했는지 표시됩니다.

## 퀴즈 만들기

관리자는 `/admin`의 **등록한 작품**에서 작품마다 퀴즈 5문제를 만들거나 고칠 수 있습니다. 퀴즈가 생긴 작품은 그때부터 퀴즈를 풀어야 새 리뷰를 쓸 수 있고, 퀴즈를 없애면 다시 로그인만으로 쓸 수 있습니다. 이미 쓴 리뷰와 받은 뱃지는 그대로 남습니다. 기본 작품 6개의 퀴즈는 처음 실행할 때 DB에 들어가며, 고칠 수는 있지만 없앨 수는 없습니다.

## 백업

관리자는 `/admin?view=backup`에서 모든 데이터를 비밀번호로 잠근 파일로 받고, 그 파일로 되살릴 수 있습니다. 매일 새벽 메일로 받게 할 수도 있습니다. 자세한 순서는 [docs/backup.md](docs/backup.md)에 있습니다.

## 안전 장치

- 메일 계정을 연결하면 가입할 때 이메일로 받은 6자리 번호를 적어야 합니다. 이메일 하나로 계정 하나만 만들 수 있습니다. 켜는 방법은 [docs/email.md](docs/email.md)에 있습니다.
- 로그인은 같은 곳에서 같은 아이디로 15분에 10번 틀리면 잠시 막힙니다. 가입, 리뷰, 글, 댓글도 짧은 시간에 할 수 있는 횟수가 정해져 있습니다(`apps/api/src/common/rate-limiter.service.ts`).
- 횟수는 서버 메모리에만 기억하므로 재시작하면 지워집니다. 서버를 여러 대로 늘리면 공용 저장소로 옮겨야 합니다.

## API

| 메서드 | 경로 | 기능 |
| --- | --- | --- |
| GET | `/api/health` | 상태 확인 |
| GET | `/api/anime?q=&genre=&sort=rating` | 작품 검색, 장르 필터, 평점순 정렬 |
| GET | `/api/anime/:slug` | 작품 정보, 회차별 평점, 작품 감상 |
| GET | `/api/anime/:slug/episodes/:episode` | 회차 정보와 감상 |
| GET | `/api/reviews/recent` | 최근 감상 |
| POST | `/api/anime/:slug/reviews` | 작품 평점·감상 저장 |
| POST | `/api/anime/:slug/episodes/:episode/reviews` | 회차 평점·감상 저장 |
| POST | `/api/auth/register` · `/api/auth/login` · `/api/auth/logout` | 계정 생성, 세션 시작·종료 |
| GET · POST | `/api/auth/signup` · `/api/auth/email-code` | 이메일 인증이 필요한지, 인증번호 보내기 |
| GET | `/api/auth/me` · `/api/auth/badges` | 내 계정과 작품별 뱃지 |
| GET | `/api/anime/:slug/quiz` | 작품의 문제와 내 최고 뱃지 |
| POST | `/api/anime/:slug/quiz/attempts` | 제출한 답안 전체를 채점하고 최고 기록 저장 |
| GET | `/api/episodes` | 모든 작품의 회차별 평점 |
| GET | `/api/board?type=&anime=&episode=&page=` | 게시판 목록. `type`은 `reviews`, `posts`, 없으면 전체 |
| GET | `/api/board/:kind/:id` | 글 또는 리뷰 하나와 댓글 |
| POST · PUT · DELETE | `/api/board/posts` · `/api/board/posts/:id` | 자유게시판 글 쓰기, 수정, 삭제 |
| POST · DELETE | `/api/board/:kind/:id/comments` · `/api/board/comments/:id` | 댓글 쓰기, 삭제 |
| GET | `/api/admin/anilist?q=` | (관리자) AniList 작품 검색 |
| POST | `/api/admin/anime` | (관리자) `anilistId`로 작품 추가 |
| GET | `/api/admin/anilist/browse?year=&season=&page=` | (관리자) 시즌별 또는 전체 인기순 목록 |
| POST | `/api/admin/anime/bulk` | (관리자) `anilistIds`로 여러 작품 추가 |
| GET · PUT · DELETE | `/api/admin/anime` · `/api/admin/anime/:slug` | (관리자) 등록한 작품 목록, 제목 수정, 삭제 |
| POST | `/api/admin/anime/refresh` | (관리자) 가져온 작품 정보 갱신 |

Next.js는 로그인 세션 쿠키를 읽어 보호된 API에 Bearer 헤더를 보냅니다. 리뷰의 JSON 본문에는 `rating`(정수 1~10), `comment`, `spoiler`만 전달하고 작성자는 API에서 세션의 계정으로 결정합니다. 퀴즈는 `quizVersion`과 `choices`(각 `questionId`, `optionId`)를 제출합니다.

## 서버와 배포

- 서버를 만들고 지우는 방법: [`docs/server.md`](docs/server.md)
- `main`에 머지하면 자동으로 배포되는 구조: [`docs/cd.md`](docs/cd.md)
