const test = require('node:test');
const assert = require('node:assert/strict');
const { startApi } = require('./support.cjs');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { NestFactory } = require('@nestjs/core');

test('게시판에서 리뷰와 자유글을 함께 보고, 둘 다 댓글을 달 수 있다', async (t) => {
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
  const [writer, reader, boss] = [await register('writer', '글쓴이'), await register('reader', '독자'), await register('boss', '관리자')];

  // 리뷰 두 개(3화, 작품 전체)와 평점만 남긴 리뷰 하나
  const quiz = (await call('GET', '/anime/frieren/quiz', writer)).body;
  await call('POST', '/anime/frieren/quiz/attempts', writer, {
    quizVersion: quiz.quizVersion, choices: quiz.questions.map((q) => ({ questionId: q.id, optionId: q.options[0].id })),
  });
  const review = (rating, comment) => ({ rating, comment, spoiler: false });
  const third = (await call('POST', '/anime/frieren/episodes/3/reviews', writer, review(9, '3화 최고'))).body;
  await call('POST', '/anime/frieren/reviews', writer, review(8, '작품 감상'));
  await call('POST', '/anime/frieren/episodes/4/reviews', writer, review(7, ''));

  // 글쓰기: 로그인과 제목·내용이 필요하다.
  const post = { title: '이번 분기 뭐 봐요?', body: '추천 좀요\n두 번째 줄' };
  assert.equal((await call('POST', '/board/posts', null, post)).status, 401);
  assert.equal((await call('POST', '/board/posts', writer, { ...post, title: '  ' })).status, 400);
  const created = await call('POST', '/board/posts', writer, post);
  assert.equal(created.status, 201);
  const postPath = '/board/posts/' + created.body.id;

  // 탭: 전체, 애니 리뷰, 자유게시판. 평점만 남긴 리뷰는 나오지 않는다.
  const kinds = async (query) => (await call('GET', '/board' + query)).body.items.map((item) => item.kind);
  assert.deepEqual(await kinds(''), ['posts', 'reviews', 'reviews']);
  assert.deepEqual(await kinds('?type=reviews'), ['reviews', 'reviews']);
  assert.deepEqual(await kinds('?type=posts'), ['posts']);
  const filtered = (await call('GET', '/board?type=reviews&anime=frieren&episode=3')).body;
  assert.deepEqual(filtered.items.map((item) => [item.animeTitle, item.episode, item.comment]), [['장송의 프리렌', 3, '3화 최고']]);
  assert.deepEqual(await kinds('?type=reviews&anime=dungeon-meshi'), []);

  // 내 활동: 내가 쓴 것만, 평점만 남긴 리뷰까지
  assert.equal((await call('GET', '/board/mine')).status, 401);
  assert.equal((await call('GET', '/board/mine', reader)).body.total, 0);
  const mine = (await call('GET', '/board/mine', writer)).body.items;
  assert.deepEqual(mine.map((item) => item.kind), ['posts', 'reviews', 'reviews', 'reviews']);
  assert.equal((await call('GET', '/board/mine?type=posts', writer)).body.total, 1);

  // 댓글: 리뷰와 자유글 모두
  const reviewPath = '/board/reviews/' + third.id;
  assert.equal((await call('POST', reviewPath + '/comments', null, { body: '공감' })).status, 401);
  assert.equal((await call('POST', reviewPath + '/comments', reader, { body: '공감해요' })).status, 201);
  assert.equal((await call('POST', postPath + '/comments', reader, { body: '던전밥이요' })).status, 201);
  assert.equal((await call('POST', '/board/posts/none/comments', reader, { body: 'x' })).status, 404);
  assert.equal((await call('GET', '/anime/frieren/episodes/3')).body.reviews[0].commentCount, 1);
  const asReader = (await call('GET', postPath, reader)).body;
  assert.deepEqual([asReader.canEdit, asReader.canDelete, asReader.comments[0].canDelete], [false, false, true]);
  const asWriter = (await call('GET', postPath, writer)).body;
  assert.deepEqual([asWriter.canEdit, asWriter.canDelete, asWriter.comments[0].canDelete], [true, true, false]);

  // 답글: 답글에 단 답글도 같은 묶음에 들어간다. 다른 글의 댓글에는 달 수 없다.
  const rootId = asReader.comments[0].id;
  const reply = await call('POST', postPath + '/comments', writer, { body: '고마워요', parentId: rootId });
  assert.equal(reply.status, 201);
  const nested = await call('POST', postPath + '/comments', reader, { body: '@글쓴이 천만에요', parentId: reply.body.id });
  assert.equal((await call('POST', reviewPath + '/comments', writer, { body: 'x', parentId: rootId })).status, 404);
  const thread = (await call('GET', postPath)).body;
  assert.equal(thread.item.commentCount, 3);
  assert.deepEqual(thread.comments.map((item) => [item.body, item.replies.map((child) => child.body)]), [['던전밥이요', ['고마워요', '@글쓴이 천만에요']]]);
  // 새 소식: 내 글의 댓글, 내 댓글의 답글, @닉네임으로 부른 답글. 내가 쓴 것은 빼고 센다.
  const unread = async (token) => (await call('GET', '/auth/me', token)).body.unread;
  const news = (await call('GET', '/board/notifications', writer)).body;
  assert.deepEqual(news.map((item) => [item.type, item.body, item.target.title]),
    [['comment', '@글쓴이 천만에요', '이번 분기 뭐 봐요?'], ['comment', '던전밥이요', '이번 분기 뭐 봐요?'], ['comment', '공감해요', '장송의 프리렌 3화 감상']]);
  assert.deepEqual((await call('GET', '/board/notifications', reader)).body.map((item) => [item.type, item.body]), [['reply', '고마워요']]);
  assert.deepEqual([await unread(writer), await unread(reader), await unread(boss)], [3, 1, 0]);
  await call('POST', '/board/notifications/seen', writer, {});
  assert.deepEqual([await unread(writer), (await call('GET', '/board/notifications', writer)).body.length], [0, 3]);

  // 좋아요: 한 사람이 한 번만
  assert.equal((await call('PUT', postPath + '/like')).status, 401);
  for (const token of [reader, reader, boss]) assert.equal((await call('PUT', postPath + '/like', token)).status, 204);
  const likes = async (path, token) => { const { item, liked } = (await call('GET', path, token)).body; return [item.likeCount, liked]; };
  assert.deepEqual([await likes(postPath, reader), await likes(postPath, writer)], [[2, true], [2, false]]);
  await call('DELETE', postPath + '/like', reader);
  assert.deepEqual(await likes(postPath, reader), [1, false]);
  await call('PUT', reviewPath + '/like', reader);
  assert.equal((await call('GET', '/anime/frieren/episodes/3')).body.reviews[0].likeCount, 1);

  // 답글이 있는 댓글을 지우면 자리만 남고, 답글이 모두 지워지면 자리도 사라진다.
  assert.equal((await call('DELETE', '/board/comments/' + rootId, writer)).status, 403);
  assert.equal((await call('DELETE', '/board/comments/' + rootId, reader)).status, 204);
  const kept = (await call('GET', postPath, reader)).body;
  assert.deepEqual([kept.item.commentCount, kept.comments[0].deleted, kept.comments[0].body, kept.comments[0].nickname, kept.comments[0].canDelete], [2, true, '', '', false]);
  assert.equal((await call('POST', postPath + '/comments', writer, { body: 'x', parentId: rootId })).status, 404);
  await call('DELETE', '/board/comments/' + reply.body.id, writer);
  await call('DELETE', '/board/comments/' + nested.body.id, reader);
  assert.deepEqual((await call('GET', postPath)).body.comments, []);

  // 리뷰를 수정해도 댓글은 남는다.
  assert.equal((await call('POST', '/anime/frieren/episodes/3/reviews', writer, review(10, '다시 봐도 최고'))).body.commentCount, 1);

  // 수정은 쓴 사람만, 삭제는 쓴 사람과 관리자만
  assert.equal((await call('PUT', postPath, reader, post)).status, 403);
  assert.equal((await call('PUT', postPath, boss, post)).status, 403);
  assert.equal((await call('PUT', postPath, writer, { ...post, title: '제목 수정' })).status, 204);
  const edited = (await call('GET', postPath)).body.item;
  assert.equal(edited.title, '제목 수정');
  assert.ok(edited.editedAt);
  assert.equal((await call('DELETE', postPath, reader)).status, 403);
  assert.equal((await call('DELETE', postPath, boss)).status, 204);
  assert.equal((await call('GET', postPath)).status, 404);

  // 리뷰를 지우면 댓글도 지워진다. 같은 회차에 다시 써도 되살아나지 않는다.
  await call('DELETE', '/anime/frieren/episodes/3/reviews/mine', writer);
  assert.equal((await call('GET', reviewPath)).status, 404);
  assert.equal((await call('POST', '/anime/frieren/episodes/3/reviews', writer, review(9, '새 감상'))).body.commentCount, 0);

  // 페이지 나누기
  // API로는 5분에 5개까지만 쓸 수 있어서 서비스로 바로 넣는다.
  const { BoardService } = require('../dist/board/board.service');
  const account = (await call('GET', '/auth/me', writer)).body;
  for (let index = 0; index < 21; index++) app.get(BoardService).createPost(account, `글 ${index}`, '내용');
  const second = (await call('GET', '/board?type=posts&page=2')).body;
  assert.deepEqual([second.total, second.pageCount, second.items.length], [21, 2, 1]);
  // 같은 순간에 만든 글은 순서가 정해져 있지 않다. 두 페이지를 합쳤을 때 빠지거나 겹치는 글이 없으면 된다.
  const firstPage = (await call('GET', '/board?type=posts')).body.items;
  assert.equal(new Set([...firstPage, ...second.items].map((item) => item.title)).size, 21);

  // 전체 회차: 모든 작품의 회차가 평점과 함께 나온다.
  const works = (await call('GET', '/episodes')).body;
  assert.equal(works.length, 6);
  const frieren = works.find((work) => work.slug === 'frieren');
  assert.equal(frieren.episodes.length, 28);
  assert.deepEqual(frieren.episodes[2], { number: 3, average: 9, count: 1 });
});

test('인기순은 그 글에 달린 반응만 세고, 글이 많아도 표 전체를 훑지 않는다', async (t) => {
  const { app, call, register, database } = await startApi(t);
  const writer = await register('writer', '글쓴이');
  const write = async (title) => (await call('POST', '/board/posts', writer, { title, body: '내용' })).body.id;
  const [older, newer] = [await write('먼저 쓴 글'), await write('나중에 쓴 글')];
  // 번호가 같아도 종류가 다르면 이 글의 좋아요가 아니다.
  database.prepare("INSERT INTO likes (kind, target_id, account_id) SELECT 'reviews', ?, id FROM accounts").run(older);
  const popular = async () => (await call('GET', '/board?sort=popular')).body.items.map((item) => item.id);
  assert.deepEqual(await popular(), [newer, older]);
  await call('PUT', `/board/posts/${older}/like`, writer);
  assert.deepEqual(await popular(), [older, newer]);

  const { BoardService } = require('../dist/board/board.service');
  const { CutlogDatabase } = require('../dist/common/database');
  const { connection } = app.get(CutlogDatabase);
  const queries = [];
  const prepare = connection.prepare;
  connection.prepare = function (query) { queries.push(query); return prepare.call(this, query); };
  app.get(BoardService).list({ popular: true, page: 1 });
  connection.prepare = prepare;
  const query = queries.find((item) => /order by/i.test(item) && /likes/.test(item));
  const plan = prepare.call(connection, `EXPLAIN QUERY PLAN ${query}`).all(...Array(query.split('?').length - 1).fill(0)).map((row) => row.detail);
  assert.deepEqual(plan.filter((step) => /^SCAN (likes|comments)/.test(step)), []);
});
