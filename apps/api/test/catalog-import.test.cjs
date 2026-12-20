const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { NestFactory } = require('@nestjs/core');

// 실제 AniList 대신 쓰는 가짜 응답. 방영 중인 작품이라 episodes가 비어 있고 다음 화 번호만 있다.
let airedEpisodes = 5;
function media(id) {
  if (id === 154587) {
    return {
      id, title: { romaji: 'Sousou no Frieren', english: 'Frieren', native: '葬送のフリーレン' }, synonyms: ['장송의 프리렌'],
      format: 'TV', episodes: 28, nextAiringEpisode: null, seasonYear: 2023, startDate: { year: 2023 },
      genres: ['Fantasy'], description: 'Frieren', coverImage: { extraLarge: 'https://s4.anilist.co/frieren.jpg', large: null },
    };
  }
  return {
    id, title: { romaji: 'Test Hero Academy', english: 'Test Hero', native: 'テストヒーロー' },
    synonyms: ['Test Hero!', '테스트 히어로'], format: 'TV', episodes: null,
    nextAiringEpisode: { episode: airedEpisodes + 1 }, seasonYear: 2026, startDate: { year: 2026 },
    genres: ['Action', 'Comedy'], description: 'A <i>new</i> hero.<br><br>(Source: Test)',
    coverImage: { extraLarge: 'https://s4.anilist.co/test-large.jpg', large: 'https://s4.anilist.co/test.jpg' },
  };
}

function fakeAnilist() {
  return createServer((request, response) => {
    let raw = '';
    request.on('data', (chunk) => { raw += chunk; });
    request.on('end', () => {
      const { variables } = JSON.parse(raw);
      const list = variables.ids ? variables.ids.map(media) : [media(154587), media(9001)];
      response.setHeader('Content-Type', 'application/json');
      response.end(JSON.stringify({ data: { Page: { media: list } } }));
    });
  });
}

test('관리자는 AniList 작품을 가져오고, 퀴즈 없는 작품에는 바로 리뷰를 쓸 수 있다', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'cutlog-test-'));
  const anilist = fakeAnilist();
  await new Promise((resolve) => anilist.listen(0, '127.0.0.1', resolve));
  process.env.DATABASE_PATH = join(directory, 'test.sqlite');
  process.env.SEED_SAMPLE_REVIEWS = 'false';
  process.env.ADMIN_USERNAMES = 'admin';
  process.env.ANILIST_URL = `http://127.0.0.1:${anilist.address().port}`;
  const { AppModule } = require('../dist/main');
  const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
  t.after(async () => {
    await app.close();
    anilist.close();
    await rm(directory, { recursive: true, force: true });
  });
  app.setGlobalPrefix('api');
  await app.listen(0, '127.0.0.1');
  const url = await app.getUrl();

  async function call(path, { token, body } = {}) {
    const response = await fetch(url + '/api' + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
      body: body && JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  }
  async function register(username, nickname) {
    const { status, body } = await call('/auth/register', { body: { username, nickname, password: 'test-password' } });
    assert.equal(status, 201);
    return body.token;
  }
  const admin = await register('admin', '관리자');
  const reader = await register('reader', '독자');

  // 기본 작품 6개는 처음부터 DB에 있다.
  assert.equal((await call('/anime')).body.length, 6);

  // 일반 회원은 관리자 기능을 쓸 수 없다.
  assert.equal((await call('/admin/anilist?q=test', { token: reader })).status, 403);
  assert.equal((await call('/admin/anime', { token: reader, body: { anilistId: 9001 } })).status, 403);

  // 검색 결과: 한국어 제목은 별칭에서 고르고, 이미 있는 작품(프리렌)은 slug가 표시된다.
  const search = await call('/admin/anilist?q=test', { token: admin });
  assert.equal(search.status, 200);
  assert.deepEqual(search.body.map((item) => [item.title, item.importedSlug]), [
    ['장송의 프리렌', 'frieren'],
    ['테스트 히어로', null],
  ]);

  // 가져오기
  const imported = await call('/admin/anime', { token: admin, body: { anilistId: 9001 } });
  assert.equal(imported.status, 201);
  assert.equal(imported.body.slug, 'test-hero-academy');
  const again = await call('/admin/anime', { token: admin, body: { anilistId: 9001 } });
  assert.equal(again.body.slug, 'test-hero-academy', '같은 작품을 다시 가져와도 중복되지 않는다');
  assert.equal((await call('/anime')).body.length, 7);

  const detail = await call('/anime/test-hero-academy');
  assert.equal(detail.status, 200);
  assert.equal(detail.body.title, '테스트 히어로');
  assert.deepEqual(detail.body.genres, ['액션', '코미디']);
  assert.equal(detail.body.episodeCount, 5);
  assert.equal(detail.body.description, 'A new hero.');
  assert.equal(detail.body.hasQuiz, false);
  assert.equal((await call('/anime?q=Test%20Hero')).body.length, 1, '영어 별칭으로도 검색된다');

  // 퀴즈가 없는 작품은 퀴즈 없이 리뷰를 쓸 수 있고 뱃지는 붙지 않는다.
  assert.equal((await call('/anime/test-hero-academy/quiz', { token: reader })).status, 404);
  const review = await call('/anime/test-hero-academy/reviews', {
    token: reader, body: { rating: 9, comment: '신작 기대돼요', spoiler: false },
  });
  assert.equal(review.status, 201);
  assert.equal(review.body.badge, null);
  // 퀴즈가 있는 작품은 여전히 막혀 있다.
  assert.equal((await call('/anime/frieren/reviews', {
    token: reader, body: { rating: 9, comment: '', spoiler: false },
  })).status, 403);

  // 새로고침: 다음 화가 방영되면 화수가 늘어난다. 기본 작품(프리렌)은 건드리지 않는다.
  airedEpisodes = 6;
  const refresh = await call('/admin/anime/refresh', { token: admin, body: {} });
  assert.equal(refresh.status, 200);
  assert.deepEqual(refresh.body, { updated: 1 });
  assert.equal((await call('/anime/test-hero-academy')).body.episodeCount, 6);
  assert.deepEqual((await call('/admin/anime/refresh', { token: admin, body: {} })).body, { updated: 0 });
});
