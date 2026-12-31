const test = require('node:test');
const assert = require('node:assert/strict');
const { startApi } = require('./support.cjs');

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
