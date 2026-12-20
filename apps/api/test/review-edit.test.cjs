const test = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { NestFactory } = require('@nestjs/core');

test('내가 쓴 리뷰를 불러와 수정하고 삭제할 수 있다', async (t) => {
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
    const { body } = await call('POST', '/auth/register', { body: { username, nickname, password: 'test-password' } });
    return body.token;
  }
  async function solveQuiz(token, slug) {
    const quiz = (await call('GET', `/anime/${slug}/quiz`, { token })).body;
    await call('POST', `/anime/${slug}/quiz/attempts`, {
      token,
      body: { quizVersion: quiz.quizVersion, choices: quiz.questions.map((q) => ({ questionId: q.id, optionId: q.options[0].id })) },
    });
  }

  const reader = await register('reader', '독자');
  const other = await register('other', '다른독자');
  await solveQuiz(reader, 'frieren');
  await solveQuiz(other, 'frieren');
  const episodePath = '/anime/frieren/episodes/3/reviews';

  // 로그인하지 않으면 내 리뷰를 볼 수 없다.
  assert.equal((await call('GET', episodePath + '/mine')).status, 401);
  // 아직 쓴 리뷰가 없다.
  assert.deepEqual((await call('GET', episodePath + '/mine', { token: reader })).body, { review: null });

  // 작성 → 불러오기
  await call('POST', episodePath, { token: reader, body: { rating: 6, comment: '처음 감상', spoiler: false } });
  await call('POST', episodePath, { token: other, body: { rating: 10, comment: '다른 사람 감상', spoiler: false } });
  const first = (await call('GET', episodePath + '/mine', { token: reader })).body.review;
  assert.equal(first.rating, 6);
  assert.equal(first.comment, '처음 감상');

  // 수정: 같은 리뷰가 바뀌고 새로 생기지 않는다.
  await call('POST', episodePath, { token: reader, body: { rating: 9, comment: '다시 보니 명장면', spoiler: true } });
  const edited = (await call('GET', episodePath + '/mine', { token: reader })).body.review;
  assert.equal(edited.id, first.id);
  assert.deepEqual([edited.rating, edited.comment, edited.spoiler], [9, '다시 보니 명장면', true]);
  const episode = (await call('GET', '/anime/frieren/episodes/3')).body;
  assert.equal(episode.count, 2);
  assert.equal(episode.average, 9.5);

  // 작품 전체 리뷰와 회차 리뷰는 따로다.
  assert.deepEqual((await call('GET', '/anime/frieren/reviews/mine', { token: reader })).body, { review: null });

  // 삭제: 내 리뷰만 지워지고 평점 집계에서도 빠진다.
  assert.equal((await call('DELETE', episodePath + '/mine', { token: reader })).status, 204);
  assert.deepEqual((await call('GET', episodePath + '/mine', { token: reader })).body, { review: null });
  assert.equal((await call('GET', episodePath + '/mine', { token: other })).body.review.comment, '다른 사람 감상');
  const after = (await call('GET', '/anime/frieren/episodes/3')).body;
  assert.deepEqual([after.count, after.average], [1, 10]);
  assert.equal((await call('DELETE', episodePath + '/mine', { token: reader })).status, 404);
});
