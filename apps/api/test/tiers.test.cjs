const test = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const { startApi, tierDraft, worldcupDraft } = require('./support.cjs');

const image = () => sharp({ create: { width: 20, height: 20, channels: 3, background: 'red' } }).png().toBuffer();
const count = (database, table) => database.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count;

test('티어표는 로그인해야 만들고, 이름과 사진 중 하나만 있어도 된다', async (t) => {
  const { call, register, upload, database } = await startApi(t);
  const maker = await register('maker', '만든이');
  const make = (body, token = maker) => call('POST', '/tiers', token, body);
  assert.equal((await make(tierDraft(), null)).status, 401);
  const named = (name, index = 0) => { const draft = tierDraft(); draft.items[index].name = name; return draft; };
  const blanks = tierDraft({ size: 6 });
  for (const item of blanks.items.slice(2)) item.name = ' ';
  for (const body of [{}, [], tierDraft({ title: '가' }), tierDraft({ title: '가'.repeat(41) }), tierDraft({ size: 2 }), tierDraft({ size: 129 }), blanks,
    named('가'.repeat(21)), named('작품 2'), named(3), named('두\n줄'), { ...tierDraft(), items: 'x' }, { ...tierDraft(), items: [null, null, null] }, { ...tierDraft(), spoiler: 1 },
    { ...tierDraft(), candidates: tierDraft().items, items: undefined }]) {
    const result = await make(body);
    assert.equal(result.status, 400, JSON.stringify(body));
    assert.match(result.body.message, /[가-힣]/);
  }
  assert.equal(count(database, 'worldcups'), 0);

  // 사진만 있는 것 두 개, 이름만 있는 것 하나, 빈 칸 하나
  const photoIds = [(await upload(maker, await image())).body.id, (await upload(maker, await image())).body.id];
  const { status, body } = await make({ title: ' 사진 티어표 ', spoiler: false, items: [{ name: '', photoId: photoIds[0] }, { name: ' ', photoId: null }, { name: ' 이름만 ', photoId: null }, { name: '', photoId: photoIds[1] }] });
  assert.equal(status, 201);
  const detail = (await call('GET', `/tiers/${body.id}`)).body;
  assert.deepEqual([detail.title, detail.nickname, detail.itemCount, detail.items.map(({ name, photoId }) => [name, photoId])],
    ['사진 티어표', '만든이', 3, [['', photoIds[0]], ['이름만', null], ['', photoIds[1]]]]);
  assert.equal('accountId' in detail || 'candidates' in detail || 'size' in detail, false);
  // 이미 쓴 사진은 다른 티어표에 붙지 않는다.
  assert.equal((await make(tierDraft({ photoIds }))).status, 400);
  // 빈 칸을 빼고 보내도, 안내는 화면에서 본 칸 번호로 한다.
  const used = await make({ title: '번호 확인', spoiler: false, items: [{ name: '가', photoId: null, number: 1 }, { name: '나', photoId: null, number: 3 }, { name: '', photoId: photoIds[0], number: 5 }] });
  assert.match(used.body.message, /^5번 사진/);
  assert.equal((await make(tierDraft({ size: 128 }))).status, 201);
});

test('월드컵과 티어표는 서로의 목록과 주소에 나오지 않고, 티어표에는 1등과 댓글이 없다', async (t) => {
  const { call, register } = await startApi(t);
  const [maker, boss] = [await register('maker', '만든이'), await register('boss', '관리자')];
  const cup = (await call('POST', '/worldcups', maker, worldcupDraft())).body.id;
  const tier = (await call('POST', '/tiers', maker, tierDraft())).body.id;
  for (const token of [null, maker, boss]) assert.deepEqual([(await call('GET', `/worldcups/${tier}`, token)).status, (await call('GET', `/tiers/${cup}`, token)).status], [404, 404]);
  const ids = async (path, token) => { const { items, total } = (await call('GET', path, token)).body; assert.equal(total, items.length); return items.map(({ id }) => id); };
  assert.deepEqual([await ids('/worldcups'), await ids('/worldcups/mine', maker), await ids('/tiers'), await ids('/tiers/mine', maker)], [[cup], [cup], [tier], [tier]]);

  for (const [method, path, token, body] of [
    ['PUT', `/worldcups/${tier}`, maker, worldcupDraft()], ['DELETE', `/worldcups/${tier}`, maker], ['PUT', `/admin/worldcups/${tier}/hidden`, boss, { hidden: true }],
    ['PUT', `/tiers/${cup}`, maker, tierDraft()], ['DELETE', `/tiers/${cup}`, maker], ['PUT', `/admin/tiers/${cup}/hidden`, boss, { hidden: true }],
    ['GET', `/worldcups/${tier}/results`, maker], ['POST', `/board/worldcups/${tier}/comments`, maker, { body: '댓글' }],
    ['PUT', `/worldcups/${tier}/pick`, maker, { candidateId: (await call('GET', `/tiers/${tier}`)).body.items[0].id }],
    ['POST', '/reports', boss, { kind: 'worldcups', id: tier, reason: '기타' }], ['POST', '/reports', boss, { kind: 'tiers', id: cup, reason: '기타' }],
  ]) assert.equal((await call(method, path, token, body)).status, 404, `${method} ${path}`);
  // 관리자의 지우기 주소로도 다른 종류를 지울 수 없다.
  await call('DELETE', `/admin/reports/worldcups/${tier}/content`, boss);
  await call('DELETE', `/admin/reports/tiers/${cup}/content`, boss);
  assert.deepEqual([await ids('/worldcups'), await ids('/tiers')], [[cup], [tier]]);
});

test('한 사람이 티어표를 하루 5개, 모두 10개까지 만들고, 월드컵과 따로 센다', async (t) => {
  const { call, register, database } = await startApi(t);
  const maker = await register('maker', '만든이');
  const burst = async (path, draft, times) => (await Promise.all(Array.from({ length: times }, () => call('POST', path, maker, draft)))).map(({ status }) => status).sort();
  assert.deepEqual(await burst('/tiers', tierDraft(), 6), [201, 201, 201, 201, 201, 429]);
  assert.deepEqual(await burst('/worldcups', worldcupDraft(), 6), [201, 201, 201, 201, 201, 429]);
  const { id } = database.prepare("SELECT id FROM accounts WHERE username = 'maker'").get();
  for (let index = 0; index < 5; index++) database.prepare("INSERT INTO worldcups (id, account_id, title, spoiler, created_at, kind) VALUES (?, ?, '주제', 0, '', 'tier')").run(`t${index}`, id);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 24 * 60 * 60 * 1000 + 1000 });
  const full = await call('POST', '/tiers', maker, tierDraft());
  assert.deepEqual([full.status, full.body.message], [409, '티어표는 10개까지 만들 수 있어요. 안 쓰는 것을 지우고 다시 만들어 주세요.']);
  assert.deepEqual(await burst('/worldcups', worldcupDraft(), 1), [201]);
});

test('티어표는 만든 사람만 고치고, 남은 것의 id와 사진은 그대로다', async (t) => {
  const { call, register, upload } = await startApi(t);
  const [maker, other, boss] = [await register('maker', '만든이'), await register('other', '다른이'), await register('boss', '관리자')];
  const photoId = (await upload(maker, await image())).body.id;
  const { id } = (await call('POST', '/tiers', maker, tierDraft({ photoIds: [photoId] }))).body;
  const read = async (token) => (await call('GET', `/tiers/${id}`, token)).body;
  const permissions = async (token) => { const { canEdit, canDelete, canReport } = await read(token); return [canEdit, canDelete, canReport]; };
  assert.deepEqual([await permissions(null), await permissions(maker), await permissions(other), await permissions(boss)],
    [[false, false, false], [true, true, false], [false, false, true], [false, true, true]]);
  const put = async (body, token = maker, target = id) => (await call('PUT', `/tiers/${target}`, token, body)).status;
  assert.deepEqual([await put(tierDraft(), null), await put(tierDraft(), other), await put(tierDraft(), boss), await put(tierDraft(), maker, 'none')], [401, 403, 403, 404]);

  const { items } = await read();
  const seen = items.map((item) => item.id);
  const kept = [{ ...items[0], name: '' }, items[2], items[1]];
  assert.equal(await put({ title: '바꾼 주제', spoiler: true, items: kept, seen }), 204);
  const after = await read();
  assert.deepEqual([after.title, after.spoiler, after.preview, after.items], ['바꾼 주제', true, [], kept]);
  // 다른 탭에서 넣은 것을 모르고 저장하면 거절한다.
  const late = await call('PUT', `/tiers/${id}`, maker, { ...tierDraft(), seen: seen.slice(0, 1) });
  assert.deepEqual([late.status, late.body.message], [400, '넣을 것이 바뀌었어요. 화면을 새로 열고 다시 고쳐 주세요.']);
  assert.deepEqual(await read(), after);
});

test('티어표를 신고하면 관리자가 보고 가리거나 지우고, 지우면 사진과 신고도 없어진다', async (t) => {
  const { call, register, upload, photo, database } = await startApi(t);
  const [maker, reader, boss] = [await register('maker', '만든이'), await register('reader', '독자'), await register('boss', '관리자')];
  const photoId = (await upload(maker, await image())).body.id;
  const draft = tierDraft({ photoIds: [photoId] });
  draft.items[0].name = '';
  const { id } = (await call('POST', '/tiers', maker, draft)).body;
  const report = async (token) => (await call('POST', '/reports', token, { kind: 'tiers', id, reason: '기타' })).status;
  const reports = async () => (await call('GET', '/admin/reports', boss)).body;
  const hide = async (hidden, token = boss) => (await call('PUT', `/admin/tiers/${id}/hidden`, token, { hidden })).status;
  const listed = async (path = '/tiers', token) => (await call('GET', path, token)).body.items.map((item) => item.hidden);
  assert.deepEqual([await report(null), await report(maker), await report(reader), await report(reader)], [401, 400, 204, 204]);
  const [item] = await reports();
  assert.deepEqual([item.kind, item.count, item.link, item.excerpt], ['tiers', 1, { kind: 'tiers', id }, '올해 본 애니\n작품 2, 작품 3, 작품 4, 이름 없는 사진 1장']);
  assert.deepEqual(await listed(), [false]);

  assert.deepEqual([await hide(true, null), await hide(true, reader), await hide(true, maker), await hide('yes'), await hide(true)], [401, 403, 403, 400, 204]);
  for (const token of [null, reader]) {
    const { status, body } = await call('GET', `/tiers/${id}`, token);
    assert.deepEqual([status, body.message, (await photo(photoId, token)).status], [403, '관리자가 확인하고 가린 티어표예요.', 404]);
  }
  for (const token of [maker, boss]) assert.deepEqual([(await call('GET', `/tiers/${id}`, token)).body.hidden, (await photo(photoId, token)).status], [true, 200]);
  assert.deepEqual([await listed(), await listed('/tiers/mine', maker)], [[], [true]]);
  assert.equal((await call('PUT', `/tiers/${id}`, maker, tierDraft())).status, 409);
  const late = await call('POST', '/reports', boss, { kind: 'tiers', id, reason: '기타' });
  assert.deepEqual([late.status, late.body.message], [403, '관리자가 확인하고 가린 티어표예요.']);
  assert.equal((await call('GET', '/auth/me', boss)).body.openReports, 0);

  // 신고가 없어도 가린 것은 목록에 남아 다시 보이게 할 수 있다.
  await call('DELETE', `/admin/reports/tiers/${id}`, boss);
  assert.deepEqual((await reports()).map(({ kind, count: times, hidden }) => [kind, times, hidden]), [['tiers', 0, true]]);
  assert.equal(await hide(false), 204);
  assert.deepEqual([await reports(), await listed()], [[], [false]]);

  await report(reader);
  assert.equal((await call('DELETE', `/tiers/${id}`, reader)).status, 403);
  assert.equal((await call('DELETE', `/admin/reports/tiers/${id}/content`, boss)).status, 204);
  assert.equal((await call('GET', `/tiers/${id}`, maker)).body.message, '지워졌거나 없는 티어표예요.');
  assert.deepEqual(['worldcups', 'worldcup_candidates', 'worldcup_photos', 'reports'].map((table) => count(database, table)), [0, 0, 0, 0]);
});

test('티어표 목록은 최신순으로 12개씩이고, 스포일러는 사진과 이름을 보내지 않는다', async (t) => {
  const { call, register, database } = await startApi(t);
  const maker = await register('maker', '만든이');
  assert.deepEqual((await call('GET', '/tiers')).body, { items: [], total: 0, page: 1, pageCount: 1 });
  const { id: account } = database.prepare('SELECT id FROM accounts').get();
  const { id } = (await call('POST', '/tiers', maker, tierDraft({ spoiler: true }))).body;
  const open = (await call('POST', '/tiers', maker, tierDraft())).body.id;
  // 한 사람이 10개까지 만들 수 있어서 나머지는 DB에 바로 넣는다.
  for (let index = 0; index < 13; index++) database.prepare("INSERT INTO worldcups (id, account_id, title, spoiler, created_at, kind) VALUES (?, ?, '주제', 0, '2024', 'tier')").run(`o${index}`, account);
  const first = (await call('GET', '/tiers')).body;
  assert.deepEqual(first.items.slice(0, 2).map((item) => item.id).sort(), [open, id].sort());
  assert.deepEqual([first.items.length, first.total, first.pageCount], [12, 15, 2]);
  const secret = first.items.find((item) => item.id === id);
  assert.deepEqual([secret.spoiler, secret.preview], [true, []]);
  assert.deepEqual(first.items.find((item) => item.id === open).preview.map(({ name }) => name), ['작품 1', '작품 2']);
  assert.equal((await call('GET', '/tiers?page=2')).body.items.length, 3);
});
