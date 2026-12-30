const test = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { NestFactory } = require('@nestjs/core');

test('리뷰에는 처음 쓴 그때의 뱃지가 남고, 나중에 뱃지가 올라가도 바뀌지 않는다', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'cutlog-test-'));
  process.env.DATABASE_PATH = join(directory, 'test.sqlite');
  process.env.SEED_SAMPLE_REVIEWS = 'false';
  const { AppModule } = require('../dist/main');
  const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
  t.after(async () => {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  });
  app.setGlobalPrefix('api');
  await app.listen(0, '127.0.0.1');
  const url = await app.getUrl();

  async function call(method, path, { token, body } = {}) {
    const response = await fetch(url + '/api' + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
      body: body && JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  }
  async function register(username, nickname) {
    return (await call('POST', '/auth/register', { body: { username, nickname, password: 'test-password' } })).body.token;
  }
  // 퀴즈를 풀어서 정답 개수만큼 맞히기. 정답은 다른 계정으로 한 번 풀어서 알아낸다.
  const helper = await register('helper', '도우미');
  const quiz = (await call('GET', '/anime/frieren/quiz', { token: helper })).body;
  const graded = (await call('POST', '/anime/frieren/quiz/attempts', {
    token: helper,
    body: { quizVersion: quiz.quizVersion, choices: quiz.questions.map((q) => ({ questionId: q.id, optionId: q.options[0].id })) },
  })).body;
  const correct = new Map(graded.feedback.map((f) => [f.questionId, f.correctOptionId]));
  async function solve(token, correctCount) {
    const choices = quiz.questions.map((q, index) => ({
      questionId: q.id,
      optionId: index < correctCount ? correct.get(q.id) : q.options.find((o) => o.id !== correct.get(q.id)).id,
    }));
    return (await call('POST', '/anime/frieren/quiz/attempts', { token, body: { quizVersion: quiz.quizVersion, choices } })).body.bestBadge.tier;
  }
  const badgeOnReview = async (path) =>
    (await call('GET', path)).body.reviews.find((review) => review.nickname === '독자')?.badge?.tier;

  const reader = await register('reader', '독자');
  assert.equal(await solve(reader, 1), 'bronze');
  const review = { rating: 8, comment: '브론즈일 때 쓴 감상', spoiler: false };
  const saved = await call('POST', '/anime/frieren/reviews', { token: reader, body: review });
  assert.equal(saved.body.badge.tier, 'bronze');

  // 퀴즈를 다시 풀어 골드를 따도, 이미 쓴 리뷰는 브론즈로 남는다.
  assert.equal(await solve(reader, 5), 'gold');
  assert.equal(await badgeOnReview('/anime/frieren'), 'bronze');
  assert.equal((await call('GET', '/reviews/recent')).body[0].badge.tier, 'bronze');

  // 내용을 수정해도 처음 뱃지 그대로
  await call('POST', '/anime/frieren/reviews', { token: reader, body: { ...review, comment: '수정한 감상' } });
  assert.equal(await badgeOnReview('/anime/frieren'), 'bronze');

  // 골드를 딴 뒤 새로 쓴 리뷰(다른 회차)에는 골드가 붙는다.
  await call('POST', '/anime/frieren/episodes/1/reviews', { token: reader, body: { ...review, comment: '골드일 때 쓴 감상' } });
  assert.equal(await badgeOnReview('/anime/frieren/episodes/1'), 'gold');

  // 덕력 순위: 다 맞히면 5문제 × 10점 + 30점. 최고 기록만 센다.
  await solve(reader, 2);
  const ranking = (await call('GET', '/ranking', { token: reader })).body;
  assert.deepEqual(ranking.me, { rank: 1, nickname: '독자', score: 80, golds: 1, quizzes: 1, mine: true });
  assert.equal((await call('GET', '/ranking')).body.me, null);

  // 지우고 다시 쓰면 새 리뷰라서 지금 뱃지(골드)가 붙는다.
  await call('DELETE', '/anime/frieren/reviews/mine', { token: reader });
  await call('POST', '/anime/frieren/reviews', { token: reader, body: review });
  assert.equal(await badgeOnReview('/anime/frieren'), 'gold');
});
