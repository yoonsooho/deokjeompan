const test = require('node:test');
const assert = require('node:assert/strict');
const { password, startApi, worldcupDraft } = require('./support.cjs');

async function start(t, readers) {
  const api = await startApi(t);
  const { call, register } = api;
  const [maker, boss] = [await register('maker', '만든이'), await register('boss', '관리자')];
  const members = await Promise.all(Array.from({ length: readers }, (_, index) => register(`reader${index}`, `독자${index}`)));
  const { id } = (await call('POST', '/worldcups', maker, worldcupDraft({ size: 16 }))).body;
  return {
    ...api, maker, boss, members, id,
    report: async (token, reason = '기타') => (await call('POST', '/reports', token, { kind: 'worldcups', id, reason })).status,
    hide: async (hidden, token = boss, target = id) => (await call('PUT', `/admin/worldcups/${target}/hidden`, token, { hidden })).status,
    detail: (token) => call('GET', `/worldcups/${id}`, token),
    reports: async () => (await call('GET', '/admin/reports', boss)).body,
    open: async () => (await call('GET', '/auth/me', boss)).body.openReports,
    listed: async (path = '/worldcups', token) => (await call('GET', path, token)).body.items.map((item) => [item.id, item.hidden]),
  };
}

test('규칙 16·17: 한 사람은 한 번으로 세고, 신고가 많이 쌓여도 저절로 가려지지 않는다', async (t) => {
  const { maker, boss, members, id, report, detail, reports, open, listed, call } = await start(t, 6);
  assert.equal(await report(null), 401);
  assert.equal(await report(maker), 400, '내 것은 신고할 수 없다');
  assert.equal(await report(members[0], '그냥'), 400);
  assert.equal((await call('POST', '/reports', boss, { kind: 'worldcups', id: 'none', reason: '기타' })).status, 404);
  for (const token of [...members, members[0]]) assert.equal(await report(token), 204);
  assert.equal(await report(boss, '스포일러'), 204);

  assert.equal((await detail()).status, 200);
  assert.deepEqual(await listed(), [[id, false]]);
  const [item] = await reports();
  assert.deepEqual([item.kind, item.id, item.count, item.reasons.sort(), item.nickname, item.link, item.hidden],
    ['worldcups', id, 7, ['기타', '스포일러'], '만든이', { kind: 'worldcups', id }, false]);
  // 관리자가 보고 정할 수 있게 주제와 모든 후보의 이름이 나온다.
  for (const word of ['든든한 선배는?', '후보 1,', '후보 16']) assert.ok(item.excerpt.includes(word), word);
  assert.equal(await open(), 1);

  // 신고만 닫을 수 있다.
  assert.equal((await call('DELETE', `/admin/reports/worldcups/${id}`, boss)).status, 204);
  assert.deepEqual([await reports(), await open(), (await detail()).status], [[], 0, 200]);
});

test('규칙 17: 관리자가 가리면 만든 사람과 관리자만 보고, 고치거나 신고할 수 없다', async (t) => {
  const { maker, boss, members: [reader, late], id, report, hide, detail, listed, call } = await start(t, 2);
  await report(reader);
  assert.deepEqual([await hide(true, null), await hide(true, reader), await hide(true, maker), await hide(true, boss, 'none'), await hide('yes'), await hide(undefined)], [401, 403, 403, 404, 400, 400]);
  assert.equal((await detail()).body.hidden, false);

  assert.equal(await hide(true), 204);
  for (const token of [null, reader]) {
    const { status, body } = await detail(token);
    assert.deepEqual([status, body.message], [403, '관리자가 확인하고 가린 월드컵이에요.']);
    assert.equal(JSON.stringify(body).includes('든든한'), false);
  }
  const permissions = async (token) => { const { hidden, canEdit, canDelete, canReport } = (await detail(token)).body; return [hidden, canEdit, canDelete, canReport]; };
  assert.deepEqual([await permissions(maker), await permissions(boss)], [[true, false, true, false], [true, false, true, false]]);
  assert.deepEqual([await listed(), await listed('/worldcups', maker), await listed('/worldcups', boss), await listed('/worldcups/mine', maker)], [[], [], [], [[id, true]]]);
  assert.equal((await call('PUT', `/worldcups/${id}`, maker, worldcupDraft())).status, 409);
  assert.equal(await report(late), 403);
  assert.equal((await call('DELETE', `/worldcups/${id}`, maker)).status, 204);
});

test('규칙 18: 가린 것은 처리할 수에서 빠지고, 신고가 0개가 돼도 목록에 남아 다시 보이게 할 수 있다', async (t) => {
  const { boss, members: [reader, other], id, report, hide, detail, reports, open, listed, call } = await start(t, 2);
  await report(reader);
  await report(other);
  const post = (await call('POST', '/board/posts', other, { title: '글', body: '내용' })).body.id;
  await call('POST', '/reports', reader, { kind: 'posts', id: post, reason: '기타' });
  assert.equal(await open(), 2);
  await hide(true);
  assert.equal(await open(), 1);
  const summary = async () => (await reports()).map((item) => [item.id, item.count, item.hidden]);
  assert.deepEqual(await summary(), [[post, 1, false], [id, 2, true]]);

  for (const token of [reader, other]) assert.equal((await call('POST', '/auth/withdraw', token, { password })).status, 204);
  const [left] = await reports();
  assert.deepEqual([left.id, left.count, left.reasons, left.hidden], [id, 0, [], true]);
  assert.equal(Number.isNaN(Date.parse(left.latest)), false, '신고가 없으면 가린 때를 보여 준다');
  assert.equal(await open(), 0);

  assert.equal(await hide(false), 204);
  assert.deepEqual([await reports(), (await detail()).status, await listed()], [[], 200, [[id, false]]]);
});

test('규칙 18: 다시 보이게 하면 신고도 닫히고, 내용 지우기는 월드컵을 지운다', async (t) => {
  const { boss, members: [reader], id, report, hide, detail, reports, call, database } = await start(t, 1);
  await report(reader);
  await hide(true);
  await hide(false);
  assert.deepEqual([await reports(), database.prepare('SELECT COUNT(*) AS count FROM reports').get().count], [[], 0]);
  // 닫힌 뒤에는 다시 신고할 수 있다.
  assert.equal(await report(reader), 204);
  await hide(true);
  assert.equal((await call('DELETE', `/admin/reports/worldcups/${id}/content`, boss)).status, 204);
  assert.deepEqual([(await detail(boss)).status, await reports()], [404, []]);
});
