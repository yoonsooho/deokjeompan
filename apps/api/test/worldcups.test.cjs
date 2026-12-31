const test = require('node:test');
const assert = require('node:assert/strict');
const { startApi, worldcupDraft } = require('./support.cjs');

/** 횟수 제한을 거치지 않고 월드컵을 여러 개 넣는다. 뒤의 것일수록 새것이다. */
function insertWorldcups(database, nickname, count, prefix = 'w') {
  const { id } = database.prepare('SELECT id FROM accounts WHERE nickname = ?').get(nickname);
  for (let index = 1; index <= count; index++) {
    const worldcup = `${prefix}${index}`;
    database.prepare('INSERT INTO worldcups (id, account_id, title, spoiler, created_at) VALUES (?, ?, ?, 0, ?)').run(worldcup, id, `주제 ${index}`, new Date(Date.UTC(2025, 0, 1, 0, index)).toISOString());
    for (let position = 0; position < 8; position++) database.prepare('INSERT INTO worldcup_candidates VALUES (?, ?, ?, ?)').run(`${worldcup}-${position}`, worldcup, position, `후보 ${position}`);
  }
}

const count = (database, table) => database.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count;

test('규칙 1·2·3: 로그인해야 만들고, 주제와 이름과 인원이 맞아야 한다', async (t) => {
  const { call, register, database } = await startApi(t);
  const maker = await register('maker', '만든이');
  const make = (body, token = maker) => call('POST', '/worldcups', token, body);
  assert.equal((await make(worldcupDraft(), null)).status, 401);

  const named = (name, index = 0) => {
    const draft = worldcupDraft();
    draft.candidates[index].name = name;
    return draft;
  };
  const wrong = [
    {}, [], worldcupDraft({ title: ' 가 ' }), worldcupDraft({ title: '가'.repeat(41) }), worldcupDraft({ title: '\u3164\u3164\u3164' }), worldcupDraft({ title: '두\n줄' }),
    ...[0, 2, 129].map((size) => worldcupDraft({ size })),
    named('  '), named('가'.repeat(21)), named(' 후보 2 '), named(3), { ...worldcupDraft(), candidates: 'x' }, { ...worldcupDraft(), candidates: Array(8).fill(null) },
    { ...worldcupDraft(), spoiler: 'yes' }, { ...worldcupDraft(), title: 12 },
  ];
  // 조합형과 완성형으로 적은 같은 이름도 겹친 것이다.
  const composed = named('나루');
  composed.candidates[1].name = '나루'.normalize('NFD');
  for (const body of [...wrong, composed]) {
    const result = await make(body);
    assert.equal(result.status, 400, JSON.stringify(body));
    assert.match(result.body.message, /[가-힣]/);
  }
  const unknownId = worldcupDraft();
  unknownId.candidates[0].id = 'mine';
  assert.equal((await make(unknownId)).status, 400);
  assert.deepEqual([count(database, 'worldcups'), count(database, 'worldcup_candidates')], [0, 0]);

  // 거절된 것은 하루 5개에 세지 않는다. 앞뒤 빈칸은 빼고 센다.
  const draft = worldcupDraft({ title: `  ${'가'.repeat(40)}  `, size: 16 });
  draft.candidates[0].name = ` ${'나'.repeat(20)} `;
  const { status, body } = await make(draft);
  assert.equal(status, 201);
  assert.deepEqual(Object.keys(body), ['id']);
  const detail = (await call('GET', `/worldcups/${body.id}`)).body;
  assert.deepEqual([detail.title, detail.size, detail.candidates.length, detail.candidates[0].name, detail.nickname], ['가'.repeat(40), 16, 16, '나'.repeat(20), '만든이']);
  assert.deepEqual(detail.candidates.slice(1).map(({ name }) => name), draft.candidates.slice(1).map(({ name }) => name), '적은 순서대로다');
  assert.equal((await make(worldcupDraft({ title: '가나' }))).status, 201);
});

test('후보는 3개부터 128개까지 넣고, 모두 들어가는 가장 작은 강이 된다', async (t) => {
  const { call, register } = await startApi(t);
  const maker = await register('maker', '만든이');
  for (const [count, size] of [[3, 4], [13, 16], [128, 128]]) {
    const { status, body } = await call('POST', '/worldcups', maker, worldcupDraft({ size: count }));
    assert.equal(status, 201);
    const detail = (await call('GET', `/worldcups/${body.id}`)).body;
    assert.deepEqual([detail.size, detail.candidateCount, detail.candidates.length], [size, count, count]);
    // 후보를 하나 빼도 남은 후보의 id는 그대로다.
    if (count === 13) {
      const candidates = detail.candidates.slice(1);
      assert.equal((await call('PUT', `/worldcups/${body.id}`, maker, { ...worldcupDraft(), candidates })).status, 204);
      const after = (await call('GET', `/worldcups/${body.id}`)).body;
      assert.deepEqual([after.size, after.candidateCount, after.candidates], [16, 12, candidates]);
      // 다른 탭에서 넣은 후보를 모르고 저장하면, 그 후보와 표가 조용히 사라지지 않게 거절한다.
      const seen = candidates.slice(1).map(({ id }) => id);
      const late = await call('PUT', `/worldcups/${body.id}`, maker, { ...worldcupDraft(), candidates: candidates.slice(1), seen });
      assert.equal(late.status, 400);
      assert.match(late.body.message, /후보가 바뀌었어요/);
      assert.equal((await call('GET', `/worldcups/${body.id}`)).body.candidateCount, 12);
      assert.equal((await call('PUT', `/worldcups/${body.id}`, maker, { ...worldcupDraft(), candidates, seen: [candidates[0].id, ...seen] })).status, 204);
    }
  }
});

test('규칙 4: 한꺼번에 보내도 24시간에 5개, 모두 10개까지만 만든다', async (t) => {
  const { call, register, database } = await startApi(t);
  const [maker, other] = [await register('maker', '만든이'), await register('other', '다른이')];
  const burst = async (token, times) => (await Promise.all(Array.from({ length: times }, () => call('POST', '/worldcups', token, worldcupDraft())))).map(({ status }) => status).sort();
  assert.deepEqual(await burst(maker, 8), [201, 201, 201, 201, 201, 429, 429, 429]);
  // 지워도 오늘 만든 수는 줄지 않는다.
  const mine = (await call('GET', '/worldcups/mine', maker)).body.items;
  assert.equal((await call('DELETE', `/worldcups/${mine[0].id}`, maker)).status, 204);
  assert.deepEqual(await burst(maker, 1), [429]);
  // 하루를 기다려야 하는데 '잠시 후'라고 하면 헛되이 다시 누르게 된다.
  assert.match((await call('POST', '/worldcups', maker, worldcupDraft())).body.message, /내일/);

  insertWorldcups(database, '다른이', 8);
  assert.deepEqual(await burst(other, 5), [201, 201, 409, 409, 409]);
  assert.equal((await call('GET', '/worldcups/mine', other)).body.total, 10);

  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 24 * 60 * 60 * 1000 + 1000 });
  assert.deepEqual(await burst(maker, 1), [201], '하루가 지나면 다시 만들 수 있다');
});

test('규칙 13·14: 만든 사람만 고치고, 원래 있던 후보의 id는 그대로다', async (t) => {
  const { call, register, database } = await startApi(t);
  const [maker, other, boss] = [await register('maker', '만든이'), await register('other', '다른이'), await register('boss', '관리자')];
  const { id } = (await call('POST', '/worldcups', maker, worldcupDraft({ size: 16 }))).body;
  const foreign = (await call('POST', '/worldcups', maker, worldcupDraft())).body.id;
  const read = async (token) => (await call('GET', `/worldcups/${id}`, token)).body;
  const before = await read();
  const put = async (body, token = maker, target = id) => (await call('PUT', `/worldcups/${target}`, token, body)).status;

  const permissions = async (token) => { const { canEdit, canDelete, canReport } = await read(token); return [canEdit, canDelete, canReport]; };
  assert.deepEqual([await permissions(null), await permissions(maker), await permissions(other), await permissions(boss)],
    [[false, false, false], [true, true, false], [false, false, true], [false, true, true]]);
  assert.deepEqual([await put(worldcupDraft(), null), await put(worldcupDraft(), other), await put(worldcupDraft(), boss), await put(worldcupDraft(), maker, 'none')], [401, 403, 403, 404]);

  // 16명에서 8명으로 줄이고 순서와 이름을 바꾼다. 새 후보 한 명을 넣는다.
  const kept = before.candidates.slice(0, 7).reverse().map((candidate, index) => ({ ...candidate, name: `새 이름 ${index}` }));
  const next = { title: '바꾼 주제', spoiler: true, candidates: [...kept, { name: '새 후보', photoId: null }] };
  assert.equal(await put(next), 204);
  const after = await read();
  assert.deepEqual([after.title, after.spoiler, after.size, after.createdAt], ['바꾼 주제', true, 8, before.createdAt]);
  assert.deepEqual(after.candidates.slice(0, 7), kept);
  assert.equal(before.candidates.some((candidate) => candidate.id === after.candidates[7].id), false);

  // 모르는 id, 남의 월드컵 후보 id, 같은 id 두 번, 이미 빠진 후보 id는 거절하고 아무것도 바꾸지 않는다.
  const foreignId = (await call('GET', `/worldcups/${foreign}`)).body.candidates[0].id;
  for (const candidateId of ['none', foreignId, after.candidates[1].id, before.candidates[15].id, null, 3]) {
    const draft = { title: '안 되는 주제', spoiler: false, candidates: after.candidates.map((candidate) => ({ ...candidate })) };
    draft.candidates[0].id = candidateId;
    assert.equal(await put(draft), 400, String(candidateId));
  }
  assert.deepEqual(await read(), after);
  assert.equal(count(database, 'worldcup_candidates'), 16);
});

test('규칙 13·15: 만든 사람과 관리자만 지우고, 지우면 후보와 신고도 없어진다', async (t) => {
  const { call, register, database } = await startApi(t);
  const [maker, other, boss] = [await register('maker', '만든이'), await register('other', '다른이'), await register('boss', '관리자')];
  for (const token of [maker, boss]) {
    const { id } = (await call('POST', '/worldcups', maker, worldcupDraft())).body;
    await call('POST', '/reports', other, { kind: 'worldcups', id, reason: '기타' });
    assert.equal(count(database, 'reports'), 1);
    const remove = async (who) => (await call('DELETE', `/worldcups/${id}`, who)).status;
    assert.deepEqual([await remove(null), await remove(other), await remove(token), await remove(token)], [401, 403, 204, 404]);
    const gone = await call('GET', `/worldcups/${id}`);
    assert.deepEqual([gone.status, gone.body.message], [404, '지워졌거나 없는 월드컵이에요.']);
    assert.deepEqual(['worldcups', 'worldcup_candidates', 'reports'].map((table) => count(database, table)), [0, 0, 0]);
  }
});

test('규칙 20·23: 목록은 최신순으로 12개씩이고, 고쳐도 순서가 그대로고, 스포일러는 후보를 보여 주지 않는다', async (t) => {
  const { call, register, database } = await startApi(t);
  const [maker] = [await register('maker', '만든이'), await register('other', '다른이')];
  assert.deepEqual((await call('GET', '/worldcups')).body, { items: [], total: 0, page: 1, pageCount: 1 });
  insertWorldcups(database, '만든이', 2, 'a');
  insertWorldcups(database, '다른이', 14, 'b');
  const { id } = (await call('POST', '/worldcups', maker, worldcupDraft({ spoiler: true }))).body;
  const first = (await call('GET', '/worldcups')).body;
  assert.deepEqual([first.items.length, first.total, first.page, first.pageCount], [12, 17, 1, 2]);
  assert.deepEqual([first.items[0].id, first.items[0].spoiler, first.items[0].preview], [id, true, []]);
  assert.deepEqual([first.items[1].id, first.items[1].size, first.items[1].preview.map(({ name }) => name)], ['b14', 8, ['후보 0', '후보 1']]);
  assert.equal('accountId' in first.items[0] || 'candidates' in first.items[0], false);
  const second = (await call('GET', '/worldcups?page=2')).body;
  assert.equal(new Set([...first.items, ...second.items].map((item) => item.id)).size, 17);
  for (const page of ['0', '-1', 'abc', '1.5', '', '2&page=2']) assert.equal((await call('GET', `/worldcups?page=${page}`)).body.page, 1, page);

  const draft = (await call('GET', '/worldcups/a1')).body;
  assert.equal((await call('PUT', '/worldcups/a1', maker, { ...draft, title: '고친 주제' })).status, 204);
  assert.deepEqual((await call('GET', '/worldcups?page=2')).body.items.map((item) => item.id), second.items.map((item) => item.id));

  const mine = (await call('GET', '/worldcups/mine', maker)).body;
  assert.deepEqual(mine.items.map((item) => item.id), [id, 'a2', 'a1']);
});
