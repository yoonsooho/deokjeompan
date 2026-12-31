const test = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { NestFactory } = require('@nestjs/core');

test('신고를 모아 관리자가 처리하고, 탈퇴하면 쓴 내용이 모두 사라진다', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'cutlog-test-'));
  process.env.DATABASE_PATH = join(directory, 'test.sqlite');
  process.env.SEED_SAMPLE_REVIEWS = 'false';
  process.env.ADMIN_USERNAMES = 'boss';
  const { AppModule } = require('../dist/main');
  const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
  t.after(async () => {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  });
  app.setGlobalPrefix('api');
  await app.listen(0, '127.0.0.1');
  const url = await app.getUrl();
  async function call(method, path, token, body) {
    const response = await fetch(url + '/api' + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
      body: body && JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  }
  const register = async (username, nickname) =>
    (await call('POST', '/auth/register', null, { username, nickname, password: 'test-password' })).body.token;
  const [leaver, reader, boss] = [await register('leaver', '떠날사람'), await register('reader', '독자'), await register('boss', '관리자')];

  const quiz = (await call('GET', '/anime/frieren/quiz')).body;
  await call('POST', '/anime/frieren/quiz/attempts', leaver, {
    quizVersion: quiz.quizVersion, choices: quiz.questions.map((q) => ({ questionId: q.id, optionId: q.options[0].id })),
  });
  const review = (await call('POST', '/anime/frieren/reviews', leaver, { rating: 8, comment: '감상', spoiler: false })).body;
  const mine = (await call('POST', '/board/posts', leaver, { title: '내 글', body: '내용' })).body.id;
  const other = (await call('POST', '/board/posts', reader, { title: '남의 글', body: '내용' })).body.id;
  const comment = async (token, body, parentId) => (await call('POST', `/board/posts/${other}/comments`, token, { body, parentId })).body.id;
  const parent = await comment(leaver, '나쁜 말');
  await comment(reader, '답글이에요', parent);
  await comment(leaver, '혼자 있는 댓글');

  // 신고: 로그인해야 하고, 내 글은 안 되고, 한 사람은 한 번으로 센다.
  const report = (token, kind, id, reason = '욕설·비방') => call('POST', '/reports', token, { kind, id, reason });
  assert.equal((await report(null, 'comments', parent)).status, 401);
  assert.equal((await report(leaver, 'comments', parent)).status, 400);
  assert.equal((await report(leaver, 'reviews', review.id)).status, 400);
  assert.equal((await report(reader, 'comments', parent, '그냥')).status, 400);
  assert.equal((await report(reader, 'comments', 'nothing')).status, 404);
  for (const token of [reader, reader, boss]) assert.equal((await report(token, 'comments', parent)).status, 204);
  assert.equal((await report(reader, 'reviews', review.id, '스포일러')).status, 204);

  assert.equal((await call('GET', '/admin/reports', reader)).status, 403);
  assert.equal((await call('DELETE', `/admin/reports/reviews/${review.id}/content`, reader)).status, 403);
  const reports = (await call('GET', '/admin/reports', boss)).body;
  assert.deepEqual(reports.map((item) => [item.kind, item.count, item.reasons, item.excerpt, item.link.id, item.hidden]),
    [['comments', 2, ['욕설·비방'], '나쁜 말', other, false], ['reviews', 1, ['스포일러'], '감상', review.id, false]]);
  const openReports = async (token) => (await call('GET', '/auth/me', token)).body.openReports;
  assert.deepEqual([await openReports(boss), await openReports(reader)], [2, null]);

  // 신고만 닫으면 내용은 남고, 내용을 지우면 신고도 사라진다.
  assert.equal((await call('DELETE', `/admin/reports/reviews/${review.id}`, boss)).status, 204);
  assert.equal((await call('GET', `/board/reviews/${review.id}`)).status, 200);
  await report(reader, 'posts', mine);
  assert.equal((await call('DELETE', `/admin/reports/posts/${mine}/content`, boss)).status, 204);
  assert.equal((await call('GET', `/board/posts/${mine}`)).status, 404);
  assert.equal(await openReports(boss), 1);

  // 내 애니 목록: 바꾸면 덮어쓰고, 나에게만 보인다.
  const watch = (token, slug, status) => call('PUT', `/watchlist/${slug}`, token, { status });
  assert.equal((await watch(null, 'frieren', 'want')).status, 401);
  assert.equal((await watch(leaver, 'nothing', 'want')).status, 404);
  assert.equal((await watch(leaver, 'frieren', 'later')).status, 400);
  await watch(leaver, 'dungeon-meshi', 'want');
  await watch(leaver, 'frieren', 'want');
  await watch(leaver, 'frieren', 'done');
  const watched = async (token) => (await call('GET', '/watchlist', token)).body.map((item) => [item.slug, item.status]);
  assert.deepEqual(await watched(leaver), [['frieren', 'done'], ['dungeon-meshi', 'want']]);
  assert.deepEqual(await watched(reader), []);
  assert.equal((await call('DELETE', '/watchlist/dungeon-meshi', leaver)).status, 204);
  assert.deepEqual(await watched(leaver), [['frieren', 'done']]);

  // 프로필: 로그인 아이디는 내보내지 않는다.
  const profile = (await call('GET', '/profiles/' + encodeURIComponent('떠날사람'))).body;
  assert.deepEqual([profile.nickname, profile.badges.length, profile.board.items.map((item) => item.id)], ['떠날사람', 1, [review.id]]);
  assert.equal(JSON.stringify(profile).includes('leaver'), false);
  assert.equal((await call('GET', '/profiles/nobody')).status, 404);

  // 게시판 검색: 특수문자는 글자 그대로 찾고, 스포일러 감상은 내용으로 찾아지지 않는다.
  const search = async (q) => (await call('GET', '/board?q=' + encodeURIComponent(q))).body.items.map((item) => item.id);
  assert.deepEqual([await search('남의'), await search('감상'), await search('프리렌'), await search('%'), await search('_')], [[other], [review.id], [review.id], [], []]);
  await call('POST', '/anime/frieren/reviews', leaver, { rating: 8, comment: '비밀 결말', spoiler: true });
  assert.deepEqual([await search('결말'), await search('프리렌')], [[], [review.id]]);

  // 인기순: 최신 글보다 좋아요와 댓글이 많은 글이 먼저 나온다.
  const fresh = (await call('POST', '/board/posts', reader, { title: '새 글', body: '방금 씀' })).body.id;
  const order = async (query) => (await call('GET', '/board?type=posts' + query)).body.items.map((item) => item.id);
  assert.deepEqual([await order(''), await order('&sort=popular')], [[fresh, other], [other, fresh]]);
  await call('DELETE', '/board/posts/' + fresh, reader);

  // 닉네임 바꾸기: 전에 쓴 리뷰와 나를 부른 답글도 따라 바뀐다.
  const thread = (await call('GET', '/board/posts/' + other)).body.comments[0];
  await call('POST', '/board/posts/' + other + '/comments', reader, { body: '@떠날사람 고마워요', parentId: thread.id });
  const rename = async (token, nickname) => (await call('POST', '/auth/nickname', token, { nickname })).status;
  assert.deepEqual([await rename(null, '새이름'), await rename(leaver, '가'), await rename(leaver, '독자'), await rename(leaver, '새이름')], [401, 400, 409, 204]);
  assert.equal((await call('GET', '/board/reviews/' + review.id)).body.item.nickname, '새이름');
  assert.ok((await call('GET', '/board/posts/' + other)).body.comments[0].replies.some((reply) => reply.body === '@새이름 고마워요'));
  assert.equal((await call('GET', '/profiles/' + encodeURIComponent('떠날사람'))).status, 404);
  assert.deepEqual([await rename(leaver, '떠날사람'), await rename(leaver, '떠날사람'), await rename(leaver, '또바꿈')], [204, 204, 429]);
  await call('DELETE', '/board/comments/' + (await call('GET', '/board/posts/' + other)).body.comments[0].replies.find((reply) => reply.body.startsWith('@')).id, reader);

  // 탈퇴: 비밀번호가 맞아야 하고, 관리자는 할 수 없다.
  assert.equal((await call('POST', '/auth/withdraw', leaver, { password: 'wrong-password' })).status, 403);
  assert.equal((await call('POST', '/auth/withdraw', boss, { password: 'test-password' })).status, 400);
  assert.equal((await call('POST', '/auth/withdraw', leaver, { password: 'test-password' })).status, 204);
  assert.equal((await call('GET', '/auth/me', leaver)).status, 401);
  assert.equal((await call('GET', `/board/reviews/${review.id}`)).status, 404);
  const left = (await call('GET', `/board/posts/${other}`)).body.comments;
  assert.deepEqual(left.map((item) => [item.deleted, item.nickname, item.body, item.replies.map((reply) => reply.body)]), [[true, '', '', ['답글이에요']]]);
  assert.equal(await openReports(boss), 0);
  assert.equal((await call('GET', '/ranking')).body.entries.some((entry) => entry.nickname === '떠날사람'), false);
  assert.equal((await call('GET', '/profiles/' + encodeURIComponent('탈퇴한 회원'))).status, 404);
  // 같은 아이디와 닉네임으로 다시 가입할 수 있다.
  assert.ok(await register('leaver', '떠날사람'));
});
