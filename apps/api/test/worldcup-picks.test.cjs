const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { startApi, worldcupDraft } = require('./support.cjs');

async function start(t, draft) {
  const api = await startApi(t);
  const { call, register } = api;
  const [maker, reader, boss] = [await register('maker', '만든이'), await register('reader', '독자'), await register('boss', '관리자')];
  const { id } = (await call('POST', '/worldcups', maker, worldcupDraft(draft))).body;
  const { candidates } = (await call('GET', `/worldcups/${id}`)).body;
  const guest = (who) => who && { 'X-Guest-Id': who };
  return {
    ...api, maker, reader, boss, id, candidates, ids: candidates.map((candidate) => candidate.id),
    pick: (candidateId, { token, who, cup = id, client = randomUUID() } = {}) =>
      call('PUT', `/worldcups/${cup}/pick`, token, { candidateId }, { ...guest(who), 'X-Client-IP': client }),
    results: ({ token, who, cup = id } = {}) => call('GET', `/worldcups/${cup}/results`, token, undefined, guest(who)),
    comment: (token, body = '댓글', { cup = id, parentId = null } = {}) => call('POST', `/board/worldcups/${cup}/comments`, token, { body, parentId }),
    hide: (hidden) => call('PUT', `/admin/worldcups/${id}/hidden`, boss, { hidden }),
    news: async (token) => (await call('GET', '/board/notifications', token)).body,
    unread: async (token) => (await call('GET', '/auth/me', token)).body.unread,
  };
}

test('한 사람은 한 표이고, 다시 하면 마지막 선택으로 바뀐다', async (t) => {
  const { pick, results, ids, reader, database } = await start(t);
  const [one, two] = [randomUUID(), randomUUID()];
  assert.deepEqual((await results()).body, { total: 0, ranks: [], myPick: null, commentCount: 0, comments: [], canComment: false });

  assert.deepEqual((await pick(ids[3], { who: one })).body, { total: 1, ranks: [{ candidateId: ids[3], count: 1, rank: 1 }], myPick: ids[3], commentCount: 0 });
  await pick(ids[1], { who: one });
  await pick(ids[5], { who: two });
  // 수가 같으면 순위도 같고 후보 순서대로다.
  assert.deepEqual((await pick(ids[1], { token: reader })).body.ranks,
    [{ candidateId: ids[1], count: 2, rank: 1 }, { candidateId: ids[5], count: 1, rank: 2 }]);
  await pick(ids[5], { token: reader });
  assert.deepEqual((await results({ token: reader })).body.ranks.map(({ candidateId, count, rank }) => [candidateId, count, rank]), [[ids[5], 2, 1], [ids[1], 1, 2]]);
  assert.equal((await results({ who: two })).body.myPick, ids[5]);
  assert.equal((await results()).body.myPick, null);
  // 브라우저 번호는 그대로 저장하지 않는다.
  assert.equal(JSON.stringify(database.prepare('SELECT * FROM worldcup_picks').all()).includes(one), false);
});

test('가입 전에 뽑고 로그인해서 다시 하면 한 표로 합친다', async (t) => {
  const { pick, results, ids, reader } = await start(t);
  const who = randomUUID();
  await pick(ids[0], { who });
  assert.equal((await results({ token: reader, who })).body.myPick, ids[0]);
  const { total, myPick } = (await pick(ids[2], { token: reader, who })).body;
  assert.deepEqual([total, myPick], [1, ids[2]]);
});

test('누가 뽑았는지는 관리자에게도 보내지 않고, 잘못된 선택은 받지 않는다', async (t) => {
  const { pick, results, ids, reader, boss, call, id } = await start(t);
  await pick(ids[0], { token: reader });
  assert.equal(JSON.stringify((await results({ token: boss })).body).includes('독자'), false);

  const who = randomUUID();
  assert.equal((await pick(ids[0])).status, 400, '번호가 없는 비회원');
  assert.equal((await pick(ids[0], { who: 'x' })).status, 400);
  assert.equal((await pick(undefined, { who })).status, 400);
  assert.equal((await pick('none', { who })).status, 409);
  assert.equal((await pick('none', { who, cup: 'none' })).status, 404);
  assert.equal((await results({ cup: 'none' })).status, 404);
  assert.equal((await call('POST', '/board/worldcups/none/comments', reader, { body: '댓글' })).status, 404);
  assert.equal((await call('POST', `/board/worldcups/${id}/comments`, null, { body: '댓글' })).status, 401);
  // 댓글만 달 수 있고, 게시판 글처럼 열거나 좋아요를 누를 수는 없다.
  assert.equal((await call('GET', `/board/worldcups/${id}`, reader)).status, 404);
  assert.equal((await call('PUT', `/board/worldcups/${id}/like`, reader)).status, 404);
});

test('같은 곳에서 10분에 60번까지만 저장한다', async (t) => {
  const { pick, ids } = await start(t);
  const all = await Promise.all(Array.from({ length: 62 }, () => pick(ids[0], { who: randomUUID(), client: 'same' })));
  assert.deepEqual([200, 429].map((status) => all.filter((item) => item.status === status).length), [60, 2]);
});

test('이름만 고치면 표가 남고, 빠진 후보의 표만 없어진다', async (t) => {
  const { pick, results, ids, candidates, call, id, maker, comment, reader, database } = await start(t);
  for (const index of [0, 0, 1]) await pick(ids[index], { who: randomUUID() });
  await comment(reader);
  const edit = (list) => call('PUT', `/worldcups/${id}`, maker, { ...worldcupDraft(), candidates: list });
  assert.equal((await edit(candidates.map((item, index) => index ? item : { ...item, name: '고친 이름' }))).status, 204);
  assert.equal((await results()).body.total, 3);
  assert.equal((await edit(candidates.map((item, index) => index ? item : { name: '새 후보', photoId: null }))).status, 204);
  const { total, ranks, commentCount } = (await results()).body;
  assert.deepEqual([total, ranks, commentCount], [1, [{ candidateId: ids[1], count: 1, rank: 1 }], 1]);
  assert.equal((await pick(ids[0], { who: randomUUID() })).status, 409);

  assert.equal((await call('DELETE', `/worldcups/${id}`, maker)).status, 204);
  for (const table of ['worldcup_picks', 'comments']) assert.equal(database.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count, 0, table);
});

test('가려진 동안에는 만든 사람과 관리자만 보고, 아무도 새로 남길 수 없다', async (t) => {
  const { pick, results, ids, maker, reader, boss, hide, comment, news, unread } = await start(t);
  await pick(ids[0], { token: reader });
  await comment(reader, '가려질 댓글');
  assert.equal(await unread(maker), 1);
  await hide(true);
  for (const token of [undefined, reader]) {
    assert.equal((await results({ token })).status, 403);
    assert.equal((await pick(ids[1], { token, who: randomUUID() })).status, 403);
  }
  assert.equal((await comment(reader)).status, 403);
  for (const token of [maker, boss]) {
    const { body } = await results({ token });
    assert.deepEqual([body.total, body.comments[0].body, body.canComment], [1, '가려질 댓글', false]);
    assert.equal((await pick(ids[1], { token })).status, 409);
    assert.equal((await comment(token)).status, 409);
  }
  assert.deepEqual([await unread(maker), await news(maker)], [0, []]);
  await hide(false);
  assert.deepEqual([(await results()).body.total, await unread(maker)], [1, 1]);
});

test('댓글은 쓴 사람과 관리자만 지우고, 신고와 새 소식이 결과 화면을 가리킨다', async (t) => {
  const { results, id, maker, reader, boss, call, comment, news } = await start(t, { spoiler: true });
  const first = (await comment(reader, '첫 댓글')).body.id;
  await comment(maker, '답글', { parentId: first });
  assert.deepEqual((await news(maker)).map(({ type, body, hidden, target }) => [type, body, hidden, target]), [['comment', '첫 댓글', false, { kind: 'worldcups', id, title: '든든한 선배는?' }]]);
  // 남의 스포일러 월드컵에서 온 답글은 내용을 숨긴다.
  assert.deepEqual((await news(reader)).map(({ type, body, hidden }) => [type, body, hidden]), [['reply', '', true]]);

  assert.equal((await call('POST', '/reports', maker, { kind: 'comments', id: first, reason: '기타' })).status, 204);
  assert.deepEqual((await call('GET', '/admin/reports', boss)).body[0].link, { kind: 'worldcups', id });
  assert.equal((await call('DELETE', `/board/comments/${first}`, maker)).status, 403, '월드컵을 만든 사람도 남의 댓글은 못 지운다');
  assert.equal((await call('DELETE', `/board/comments/${first}`, reader)).status, 204);
  const { comments, commentCount } = (await results()).body;
  assert.deepEqual([comments[0].deleted, comments[0].body, comments[0].replies.length, commentCount], [true, '', 1, 1]);
  assert.equal((await call('GET', '/board')).body.total, 0, '게시판 목록에는 나오지 않는다');
});

test('최강자 월드컵에도 표와 댓글을 남긴다', async (t) => {
  const { pick, results, reader, maker, comment, news } = await start(t);
  const cup = 'strongest';
  assert.equal((await pick('luffy', { token: reader, cup })).body.myPick, 'luffy');
  assert.equal((await pick('none', { token: reader, cup })).status, 409);
  const parentId = (await comment(reader, '루피!', { cup })).body.id;
  await comment(maker, '인정', { cup, parentId });
  assert.deepEqual((await news(reader)).map(({ type, target }) => [type, target]), [['reply', { kind: 'worldcups', id: cup, title: '애니 최강자 월드컵' }]]);
  assert.equal((await results({ cup })).body.commentCount, 2);
});
