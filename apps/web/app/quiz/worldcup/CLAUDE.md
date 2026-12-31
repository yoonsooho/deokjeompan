# 최강자 월드컵 `/quiz/worldcup`

덕점판이 만든 월드컵이다. 회원이 만든 것은 `/worldcups`에 있고, 이것도 그 목록 맨 위에 나온다.

- `page.tsx` 후보에 사이트의 덕력 테스트를 붙이고 대진을 섞는다.
- `results/` 모두의 1등과 댓글. 내용은 `components/cup-results.tsx`에 있다.
- `tier/` 같은 후보로 만드는 티어표. 내용은 `components/tier-board.tsx`에 있다.
- `worldcup-game.tsx` 1등이 나온 뒤의 화면. 고르기는 `components/cup-game.tsx`, 후보와 계산은 `lib/worldcup.ts`에 있다.

## 지킬 것
- 1등 선택과 댓글은 `strongest`라는 id로 저장한다. 후보를 더하거나 빼면 API의 `worldcups/strongest.ts`도 고친다.
- 끝나면 우승 캐릭터 작품의 덕력 테스트로 이어진다. 다른 월드컵 사이트와 다른 점이다.
- 이름과 작품만 보여준다. 능력, 정체, 생사는 스포일러가 될 수 있어 적지 않는다.
- 그림은 AniList의 캐릭터 그림이다. 서버마다 등록된 작품이 달라서 사이트의 포스터를 쓰면 안 나오는 캐릭터가 생긴다. 후보를 더할 때는 그림이 스포일러가 아닌지 직접 본다.
- 후보는 서로 다른 작품에서 고르고, 이미 보낸 링크가 있으니 `id`는 바꾸지 않는다.
