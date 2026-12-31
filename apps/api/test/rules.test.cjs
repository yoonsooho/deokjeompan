const test = require('node:test');
const assert = require('node:assert/strict');
const { password, startApi } = require('./support.cjs');

test('뱃지 등급은 맞힌 비율로 정해진다', () => {
  const { badgeFromScore } = require('../dist/quiz/badges.service');
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((score) => badgeFromScore(score, 5).tier),
    ['participant', 'bronze', 'bronze', 'silver', 'silver', 'gold']);
});

test('문제가 바뀌면 예전 문제로 낸 답은 받지 않는다', async (t) => {
  const { call, register, earnBadge } = await startApi(t);
  const [boss, reader] = [await register('boss', '관리자'), await register('reader', '독자')];
  const quiz = (await call('GET', '/anime/frieren/quiz', reader)).body;
  const questions = Array.from({ length: 5 }, (_, index) => ({ prompt: `새 문제 ${index}`, answer: '정답', wrong: ['가', '나', '다'] }));
  assert.equal((await call('PUT', '/admin/anime/frieren/quiz', boss, { questions })).status, 204);
  const old = { quizVersion: quiz.quizVersion, choices: quiz.questions.map((q) => ({ questionId: q.id, optionId: q.options[0].id })) };
  assert.equal((await call('POST', '/anime/frieren/quiz/attempts', reader, old)).status, 409);
  assert.equal((await earnBadge(reader, 'frieren')).status, 200);
});

test('평점만 남긴 리뷰는 평점에만 들어가고, 작품과 회차 평점은 따로 센다', async (t) => {
  const { call, register, earnBadge } = await startApi(t);
  const [reader, boss] = [await register('reader', '독자'), await register('boss', '관리자')];
  await earnBadge(reader, 'frieren');
  await call('POST', '/anime/frieren/episodes/1/reviews', reader, { rating: 4, comment: '', spoiler: false });
  const review = (await call('POST', '/anime/frieren/reviews', reader, { rating: 10, comment: '감상', spoiler: false })).body;
  const episode = (await call('GET', '/anime/frieren/episodes/1')).body;
  assert.deepEqual([episode.average, episode.count, episode.reviews], [4, 1, []]);
  const anime = (await call('GET', '/anime/frieren')).body;
  assert.deepEqual([anime.average, anime.count, anime.reviews.length], [10, 1, 1]);

  // 리뷰는 관리자도 게시판에서 바로 지울 수 없다. 신고 처리로만 지운다.
  assert.equal((await call('GET', `/board/reviews/${review.id}`, boss)).body.canDelete, false);
  assert.equal((await call('DELETE', `/board/reviews/${review.id}`, boss)).status, 404);
});

test('AniList 갱신은 고친 제목과 줄거리를 지키고, 지운 작품은 관리자가 가져올 때만 돌아온다', async (t) => {
  const { app } = await startApi(t);
  const { CatalogService } = require('../dist/anime/catalog.service');
  const catalog = app.get(CatalogService);
  const work = {
    anilistId: 990001, romajiTitle: 'Duck', title: '오리', originalTitle: 'Duck', aliases: [], year: 2025, genres: ['코미디'], episodeCount: 1, cover: '/a.jpg', description: '줄거리',
  };
  const { slug } = catalog.import(work);
  catalog.updateTitle(slug, '고친 제목');
  assert.equal(catalog.refresh({ ...work, title: 'Duck!', description: 'story', year: 2026, genres: ['액션'], episodeCount: 12, cover: '/b.jpg' }), true);
  const { title, description, year, genres, episodeCount, cover } = catalog.find(slug);
  assert.deepEqual([title, description, year, genres, episodeCount, cover], ['고친 제목', '줄거리', 2026, ['액션'], 12, '/b.jpg']);

  catalog.remove(slug);
  assert.ok(catalog.removedIds().has(work.anilistId));
  catalog.import(work);
  assert.equal(catalog.removedIds().has(work.anilistId), false);
});

test('준비된 소개와 제목은 한국어다', () => {
  const { preparedWorks } = require('../dist/anime/prepared-works');
  for (const [id, { description, quiz }] of Object.entries(preparedWorks)) {
    assert.match(description, /[가-힣]/, id);
    assert.equal(quiz.length, 5, id);
  }
  const { koreanTitles } = require('../dist/anime/korean-titles');
  for (const [id, title] of Object.entries(koreanTitles)) assert.match(title, /[가-힣]/, id);
});

test('글을 남기거나 AniList를 부르는 횟수에는 한도가 있다', async (t) => {
  const { call, register, earnBadge } = await startApi(t);
  const [reader, other] = [await register('reader', '독자'), await register('other', '다른독자')];
  await earnBadge(reader, 'frieren');
  const post = (await call('POST', '/board/posts', other, { title: '글', body: '내용' })).body.id;
  /** 429가 나올 때까지 몇 번 되는지 */
  const allowed = async (request) => {
    for (let count = 0; count <= 40; count++) if ((await request()).status === 429) return count;
    return Infinity;
  };
  assert.equal(await allowed(() => call('POST', `/board/posts/${post}/comments`, reader, { body: '댓글' })), 20);
  assert.equal(await allowed(() => call('POST', '/anime/frieren/reviews', reader, { rating: 8, comment: '', spoiler: false })), 30);
  assert.equal(await allowed(() => call('POST', '/reports', reader, { kind: 'posts', id: post, reason: '기타' })), 10);
  // AniList는 1분에 30번까지만 받는다. 회원 한 명은 15번, 모든 회원을 합쳐서 20번이다.
  assert.equal(await allowed(() => call('GET', '/anilist?q=duck', reader)), 15);
  assert.equal(await allowed(() => call('GET', '/anilist?q=duck', other)), 5);
});

test('퀴즈를 풀기 전에 받는 값에는 정답의 흔적이 없다', async (t) => {
  const { call, register } = await startApi(t);
  const boss = await register('boss', '관리자');
  const save = (answer, wrong) => call('PUT', '/admin/anime/frieren/quiz', boss, {
    questions: Array.from({ length: 5 }, (_, index) => ({ prompt: `문제 ${index}`, answer, wrong })),
  });
  const seen = async () => {
    const { bestBadge, ...quiz } = (await call('GET', '/anime/frieren/quiz')).body;
    const byId = (a, b) => a.id.localeCompare(b.id);
    return { ...quiz, questions: quiz.questions.map((q) => ({ ...q, options: q.options.sort(byId) })).sort(byId) };
  };
  await save('가', ['나', '다', '라']);
  const before = await seen();
  // 보기는 같고 정답만 다른 퀴즈는, 밖에서 볼 때 똑같아야 한다.
  await save('라', ['다', '나', '가']);
  assert.deepEqual(await seen(), before);
});

test('퀴즈가 나중에 생겨도 전에 쓴 내 리뷰는 고치고 지울 수 있다', async (t) => {
  const { app, call, register, database } = await startApi(t);
  const { CatalogService } = require('../dist/anime/catalog.service');
  const { slug } = app.get(CatalogService).import({
    anilistId: 999001, romajiTitle: 'Late Quiz', title: '늦은 퀴즈', originalTitle: 'Late Quiz', aliases: [], year: 2024, genres: [], episodeCount: 3, cover: '', description: '',
  });
  const [boss, reader] = [await register('boss', '관리자'), await register('reader', '독자')];
  const review = (comment) => ({ rating: 8, comment, spoiler: false });
  const { id } = (await call('POST', `/anime/${slug}/reviews`, reader, review('처음'))).body;
  const questions = Array.from({ length: 5 }, (_, index) => ({ prompt: `문제 ${index}`, answer: '정답', wrong: ['가', '나', '다'] }));
  assert.equal((await call('PUT', `/admin/anime/${slug}/quiz`, boss, { questions })).status, 204);

  const edited = await call('POST', `/anime/${slug}/reviews`, reader, review('고침'));
  assert.deepEqual([edited.status, edited.body.id, edited.body.comment, edited.body.badge], [201, id, '고침', null]);
  // 새 리뷰는 퀴즈를 풀어야 한다. 지운 뒤 다시 쓰는 것도 새 리뷰다.
  assert.equal((await call('POST', `/anime/${slug}/episodes/1/reviews`, reader, review('새 글'))).status, 403);
  assert.equal((await call('DELETE', `/anime/${slug}/reviews/mine`, reader)).status, 204);
  assert.equal((await call('POST', `/anime/${slug}/reviews`, reader, review('다시'))).status, 403);
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM reviews').get().count, 0);
});

test('지운 예시 감상은 서버를 다시 켜도 돌아오지 않는다', async (t) => {
  const { app, database } = await startApi(t, { env: { SEED_SAMPLE_REVIEWS: 'true' } });
  t.after(() => { process.env.SEED_SAMPLE_REVIEWS = 'false'; });
  const { ReviewsService } = require('../dist/reviews/reviews.service');
  const { CutlogDatabase } = require('../dist/common/database');
  const count = () => database.prepare('SELECT COUNT(*) AS count FROM reviews WHERE sample = 1').get().count;
  const all = count();
  assert.ok(all > 0);
  app.get(ReviewsService).removeById('sample-1');
  // 같은 DB 파일을 다시 연다.
  const reopened = new CutlogDatabase();
  new ReviewsService(reopened);
  reopened.onModuleDestroy();
  assert.equal(count(), all - 1);
});

test('새 소식: 남의 스포일러 리뷰에 달린 답글은 내용을 가리고, 탈퇴한 회원의 소식은 넘겨주지 않는다', async (t) => {
  const { call, register, earnBadge } = await startApi(t);
  const [writer, reader, friend] = [await register('writer', '글쓴이'), await register('reader', '독자'), await register('friend', '친구')];
  await earnBadge(writer, 'frieren');
  const { id } = (await call('POST', '/anime/frieren/reviews', writer, { rating: 9, comment: '결말 이야기', spoiler: true })).body;
  const path = `/board/reviews/${id}/comments`;
  const parentId = (await call('POST', path, reader, { body: '안 펼쳐 봤어요' })).body.id;
  const first = (await call('POST', path, friend, { body: '범인은 그 사람', parentId })).body.id;
  await call('POST', path, friend, { body: '@독자 정말이에요', parentId: first });
  const news = async (token) => (await call('GET', '/board/notifications', token)).body.map(({ hidden, body }) => [hidden, body]);
  assert.deepEqual(await news(reader), [[true, ''], [true, '']]);
  // 리뷰를 쓴 사람은 내용을 이미 아니까 그대로 보여 준다.
  assert.deepEqual((await news(writer)).at(-1), [false, '안 펼쳐 봤어요']);

  assert.equal((await call('POST', '/auth/withdraw', reader, { password })).status, 204);
  const next = await register('newcomer', '독자');
  assert.deepEqual(await news(next), []);
  assert.equal(JSON.stringify((await call('GET', `/board/reviews/${id}`)).body.comments).includes('@독자'), false);
});

test('보이지 않는 글자만으로는 글을 올릴 수 없다', async (t) => {
  const { call, register } = await startApi(t);
  const writer = await register('writer', '글쓴이');
  for (const blank of ['\u200b', '\u3164\u3164', '\u0000', ' \u2800 ']) {
    assert.equal((await call('POST', '/board/posts', writer, { title: blank, body: '내용' })).status, 400, JSON.stringify(blank));
  }
  assert.equal((await call('POST', '/board/posts', writer, { title: '👨‍👩‍👧 가족', body: '내용' })).status, 201);
});
