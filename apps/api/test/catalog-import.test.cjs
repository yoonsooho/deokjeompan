const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { NestFactory } = require('@nestjs/core');

// 실제 AniList 대신 쓰는 가짜 응답. 방영 중인 작품이라 episodes가 비어 있고 다음 화 번호만 있다.
let airedEpisodes = 5;
let lastVariables;
function media(id) {
  if (id === 154587) {
    return {
      id, title: { romaji: 'Sousou no Frieren', english: 'Frieren', native: '葬送のフリーレン' }, synonyms: ['장송의 프리렌'],
      format: 'TV', episodes: 28, nextAiringEpisode: null, seasonYear: 2023, startDate: { year: 2023 },
      genres: ['Fantasy'], description: 'Frieren', coverImage: { extraLarge: 'https://s4.anilist.co/frieren.jpg', large: null },
    };
  }
  // 한국 제목과 퀴즈가 준비된 작품
  if (id === 1535) {
    return { ...media(9001), id, title: { romaji: 'DEATH NOTE', english: 'Death Note', native: 'DEATH NOTE' }, synonyms: [] };
  }
  return {
    id, isAdult: id === 9004, title: { romaji: 'Test Hero Academy', english: 'Test Hero', native: 'テストヒーロー' },
    synonyms: ['Test Hero!', '테스트 히어로'], format: 'TV', episodes: null,
    nextAiringEpisode: { episode: airedEpisodes + 1 }, seasonYear: id === 9003 ? null : 2026, startDate: { year: id === 9003 ? null : 2026 },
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
      // 9999는 AniList에 없는 작품, 9003은 연도가 없는 작품
      const list = variables.ids ? variables.ids.filter((id) => id !== 9999).map(media)
        : variables.page ? [media(9001), media(9002), media(154587), media(9003)] : [media(154587), media(9001)];
      lastVariables = variables;
      response.setHeader('Content-Type', 'application/json');
      response.end(JSON.stringify({ data: { known: { media: (variables.known ?? []).map(media) }, Page: { pageInfo: { hasNextPage: false }, media: list } } }));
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

  // 시즌별로 훑어보고 여러 개를 한꺼번에 가져온다.
  assert.equal((await call('/admin/anilist/browse', { token: reader })).status, 403);
  const browse = (await call('/admin/anilist/browse?year=2026&season=FALL', { token: admin })).body;
  assert.deepEqual([lastVariables.season, lastVariables.year], ['FALL', 2026]);
  assert.deepEqual(browse.items.map((item) => item.importedSlug), ['test-hero-academy', null, 'frieren', null]);
  assert.equal((await call('/admin/anime/bulk', { token: reader, body: { anilistIds: [9002] } })).status, 403);
  assert.equal((await call('/admin/anime/bulk', { token: admin, body: { anilistIds: [] } })).status, 400);
  assert.equal((await call('/admin/anime/bulk', { token: admin, body: { anilistIds: Array.from({ length: 51 }, (_, i) => i + 1) } })).status, 400);
  const bulk = await call('/admin/anime/bulk', { token: admin, body: { anilistIds: [9001, 9002, 9003, 9999, 9002] } });
  assert.deepEqual([bulk.status, bulk.body], [200, { added: 1, existing: 1, skipped: 2 }]);

  // 등록한 작품: 제목은 고칠 수 있고 새로고침해도 유지된다.
  const send = async (method, path, body) => (await fetch(url + '/api' + path, {
    method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + admin }, body: body && JSON.stringify(body),
  })).status;
  const second = 'test-hero-academy-9002';
  assert.equal(await send('PUT', '/admin/anime/' + second, { title: '새 한국어 제목' }), 204);
  airedEpisodes = 7;
  await call('/admin/anime/refresh', { token: admin, body: {} });
  const registered = (await call('/admin/anime', { token: admin })).body;
  assert.deepEqual(registered.filter((item) => item.source === 'anilist').map((item) => [item.title, item.episodeCount, item.reviewCount, item.canDelete]),
    [['테스트 히어로', 7, 1, false], ['새 한국어 제목', 7, 0, true]]);

  // 퀴즈 만들기: 만든 뒤에는 퀴즈를 풀어야 새 리뷰를 쓸 수 있다.
  const questions = Array.from({ length: 5 }, (_, index) => ({ prompt: `문제 ${index}`, answer: '정답', wrong: ['가', '나', '다'] }));
  const quizPath = `/admin/anime/${second}/quiz`;
  assert.equal((await call(quizPath, { token: reader })).status, 403);
  assert.deepEqual((await call(quizPath, { token: admin })).body, { slug: second, title: '새 한국어 제목', prepared: false, canDelete: false, questions: [] });
  assert.equal(await send('PUT', quizPath, { questions: questions.slice(1) }), 400);
  assert.equal(await send('PUT', quizPath, { questions: [{ ...questions[0], wrong: ['정답', '나', '다'] }, ...questions.slice(1)] }), 400);
  assert.equal(await send('PUT', quizPath, { questions }), 204);
  assert.equal((await call('/anime/' + second)).body.hasQuiz, true);
  const newReview = { token: reader, body: { rating: 7, comment: '', spoiler: false } };
  assert.equal((await call(`/anime/${second}/reviews`, newReview)).status, 403);
  const quiz = (await call(`/anime/${second}/quiz`, { token: reader })).body;
  assert.equal(quiz.questions.length, 5);
  assert.equal(JSON.stringify(quiz).includes('correct'), false, '정답은 문제와 함께 나가지 않는다');
  const attempt = await call(`/anime/${second}/quiz/attempts`, { token: reader, body: {
    quizVersion: quiz.quizVersion,
    choices: quiz.questions.map((q) => ({ questionId: q.id, optionId: q.options.find((option) => option.label === '정답').id })),
  } });
  assert.equal(attempt.body.badge.tier, 'gold');
  assert.equal(await send('DELETE', '/admin/anime/frieren/quiz'), 409);
  assert.equal(await send('DELETE', quizPath), 204);
  assert.equal((await call('/anime/' + second)).body.hasQuiz, false);

  // 준비된 인기작은 한국 제목, 한국어 소개, 퀴즈까지 함께 들어온다. 퀴즈를 없애도 준비된 문제로 다시 채울 수 있다.
  assert.equal((await call('/admin/anime', { token: admin, body: { anilistId: 1535 } })).body.title, '데스노트');
  const prepared = (await call('/anime/death-note')).body;
  assert.equal(prepared.hasQuiz, true);
  assert.match(prepared.description, /라이토/);
  assert.equal(await send('DELETE', '/admin/anime/death-note/quiz'), 204);
  const draft = (await call('/admin/anime/death-note/quiz', { token: admin })).body;
  assert.deepEqual([draft.prepared, draft.questions.length], [true, 5]);
  assert.equal((await call('/anime/death-note')).body.hasQuiz, false);
  assert.equal(await send('DELETE', '/admin/anime/death-note'), 204);

  // 준비된 퀴즈는 모두 관리 화면의 규칙(5문제, 서로 다른 보기 4개)을 지킨다.
  const { preparedWorks } = require('../dist/anime/prepared-works');
  const { parseQuestions } = require('../dist/quiz/quiz.service');
  for (const { quiz: list } of Object.values(preparedWorks)) {
    assert.deepEqual(parseQuestions({ questions: list.map(([prompt, answer, wrong]) => ({ prompt, answer, wrong })) }), list);
  }

  // 한글로 찾으면 준비된 한국 제목에서 먼저 찾는다. 띄어쓰기는 달라도 된다.
  assert.equal((await call('/admin/anilist?q=' + encodeURIComponent('데스 노트'), { token: admin })).body[0].title, '데스노트');

  // 회원도 AniList에서 찾아 하루 5개까지 추가할 수 있다.
  assert.equal((await call('/anilist?q=hero')).status, 401);
  const found = (await call('/anilist?q=hero', { token: reader })).body;
  assert.deepEqual([found.remaining, found.items[1].importedSlug], [5, 'test-hero-academy']);
  const add = (anilistId, token = reader) => call('/anime', { token, body: { anilistId } });
  assert.equal((await call('/anime', { body: { anilistId: 9010 } })).status, 401);
  assert.deepEqual([(await add(9001)).body.slug, (await call('/anilist?q=hero', { token: reader })).body.remaining], ['test-hero-academy', 5], '이미 있는 작품은 세지 않는다');
  assert.equal((await add(9004)).status, 400, '성인 작품');
  assert.equal((await add(1535)).status, 400, '관리자가 지운 작품');
  for (const id of [9010, 9011, 9012, 9013, 9014]) assert.equal((await add(id)).status, 201);
  assert.equal((await add(9015)).status, 429);
  const contributed = (await call('/admin/anime', { token: admin })).body.filter((item) => item.addedBy);
  assert.deepEqual(contributed.map((item) => item.addedBy), Array(5).fill('독자'));
  for (const item of contributed) assert.equal(await send('DELETE', '/admin/anime/' + item.slug), 204);

  // 리뷰가 있거나 처음부터 있던 작품은 지울 수 없다.
  assert.equal(await send('DELETE', '/admin/anime/test-hero-academy'), 409);
  assert.equal(await send('DELETE', '/admin/anime/frieren'), 409);
  assert.equal(await send('DELETE', '/admin/anime/' + second), 204);

  // 자동 추가: 꺼져 있으면 아무것도 안 하고, 켜져 있어도 관리자가 지운 작품은 되살리지 않는다.
  const sync = app.get(require('../dist/anime/catalog-sync.service').CatalogSyncService);
  assert.deepEqual(await sync.importCurrentSeason(), { added: 0, existing: 0, skipped: 0 });
  process.env.ANILIST_AUTO_IMPORT = '3';
  assert.deepEqual(await sync.importCurrentSeason(), { added: 0, existing: 2, skipped: 0 });
  assert.equal((await call('/anime')).body.length, 7);
  const { currentSeason } = require('../dist/anime/catalog-sync.service');
  assert.deepEqual(currentSeason(new Date('2026-12-31T15:30:00Z')), { year: 2027, season: 'WINTER' }, '한국은 이미 1월 1일');
});
