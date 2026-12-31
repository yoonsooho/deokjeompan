// 실제 AniList 대신 쓰는 가짜 서버. 인터넷이 끊기거나 AniList가 바뀌어도 테스트 결과가 흔들리지 않는다.
import { createServer } from 'node:http';

function media(id, korean, english) {
  return {
    id, isAdult: false, title: { romaji: english, english, native: english }, synonyms: [korean],
    format: 'TV', episodes: 12, nextAiringEpisode: null, seasonYear: 2026, startDate: { year: 2026 },
    genres: ['Comedy'],
    // 작품 화면에서 스크립트가 실행되지 않는지 확인하는 줄거리
    description: `${english} &lt;/script&gt;&lt;script&gt;window.hacked=1&lt;/script&gt;`, coverImage: { extraLarge: '/art/frieren.jpg', large: null },
  };
}
// 한 번 추가한 작품은 다시 추가할 수 없으므로, 다시 돌릴 때 쓸 것까지 넉넉히 둔다.
const works = Array.from({ length: 12 }, (_, index) => media(990001 + index, `오리의 모험 ${index + 1}기`, `Duck Adventure ${index + 1}`));

createServer((request, response) => {
  if (request.method === 'GET') return response.end('ok');
  let raw = '';
  request.on('data', (chunk) => { raw += chunk; });
  request.on('end', () => {
    const { variables = {} } = JSON.parse(raw);
    const pick = (ids) => works.filter((work) => ids.includes(work.id));
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify({ data: {
      known: { media: pick(variables.known ?? []) },
      Page: { pageInfo: { hasNextPage: false }, media: variables.ids ? pick(variables.ids) : works },
    } }));
  });
}).listen(4201, '127.0.0.1');
