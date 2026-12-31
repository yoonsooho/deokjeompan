// 실제 AniList 대신 쓰는 가짜 서버. 인터넷이 끊기거나 AniList가 바뀌어도 테스트 결과가 흔들리지 않는다.
import { createServer } from 'node:http';

function media(id, korean, english) {
  return {
    id, isAdult: false, title: { romaji: english, english, native: english }, synonyms: [korean],
    format: 'TV', episodes: 12, nextAiringEpisode: null, seasonYear: 2026, startDate: { year: 2026 },
    genres: ['Comedy'], description: `${english} story`, coverImage: { extraLarge: '/art/frieren.jpg', large: null },
  };
}
const works = [media(990001, '오리의 모험', 'Duck Adventure'), media(990002, '오리의 휴일', 'Duck Holiday')];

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
