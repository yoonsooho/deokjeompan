const test = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const { startApi, password, tierDraft, worldcupDraft } = require('./support.cjs');

/** 서버에 등록된 모든 주소. 새 주소를 만들면 저절로 확인 대상이 된다. */
function routes(app) {
  const sample = { slug: 'frieren', episode: '1', kind: 'posts' };
  return app.getHttpAdapter().getInstance().router.stack.filter((layer) => layer.route).flatMap(({ route }) =>
    Object.keys(route.methods).map((method) => ({
      method: method.toUpperCase(),
      name: `${method.toUpperCase()} ${route.path.replace(/^\/api/, '')}`,
      path: route.path.replace(/^\/api/, '').replace(/:(\w+)/g, (_, name) => sample[name] ?? 'none'),
    })));
}

test('관리자 주소는 모두 관리자만, 저장하는 주소는 모두 로그인해야 쓸 수 있다', async (t) => {
  const { app, call, register } = await startApi(t);
  const reader = await register('reader', '독자');
  const all = routes(app);
  const admin = all.filter(({ path }) => path.startsWith('/admin/'));
  assert.ok(admin.length > 10);
  for (const { method, name, path } of admin) {
    assert.equal((await call(method, path)).status, 401, name);
    assert.equal((await call(method, path, reader)).status, 403, name);
  }

  // 로그인하지 않아도 되는 저장 주소는 여기에 적은 것뿐이다. 늘릴 때는 정말 괜찮은지 한 번 더 생각한다.
  const open = ['POST /auth/register', 'POST /auth/email-code', 'POST /auth/login', 'POST /auth/logout', 'POST /anime/:slug/quiz/attempts', 'PUT /worldcups/:id/pick'];
  const saving = all.filter(({ method, name, path }) => method !== 'GET' && !path.startsWith('/admin/') && !open.includes(name));
  assert.ok(saving.length > 10);
  for (const { method, name, path } of saving) assert.equal((await call(method, path)).status, 401, name);

  // 내 것만 보여주는 주소
  for (const path of ['/auth/me', '/auth/badges', '/board/mine', '/board/notifications', '/watchlist', '/anilist', '/worldcups/mine', '/tiers/mine',
    '/anime/frieren/reviews/mine', '/anime/frieren/episodes/1/reviews/mine']) assert.equal((await call('GET', path)).status, 401, path);
});

test('작성자는 요청에 적힌 이름이 아니라 로그인한 회원이다', async (t) => {
  const { call, register, earnBadge } = await startApi(t);
  const [reader, victim] = [await register('reader', '독자'), await register('victim', '남의이름')];
  const victimId = (await call('GET', '/auth/me', victim)).body.id;
  const forged = { nickname: '남의이름', username: 'victim', accountId: victimId, account_id: victimId, viewerId: `account:${victimId}` };

  await earnBadge(reader, 'frieren');
  const review = (await call('POST', '/anime/frieren/reviews', reader, { rating: 8, comment: '감상', spoiler: false, ...forged })).body;
  assert.equal(review.nickname, '독자');
  const { id } = (await call('POST', '/board/posts', reader, { title: '제목', body: '내용', ...forged })).body;
  await call('POST', `/board/posts/${id}/comments`, reader, { body: '댓글', ...forged });
  const post = (await call('GET', `/board/posts/${id}`)).body;
  assert.deepEqual([post.item.nickname, post.comments[0].nickname], ['독자', '독자']);
  assert.equal((await call('GET', '/board/mine', victim)).body.total, 0);
});

test('로그인 정보가 새지 않는다', async (t) => {
  const { call, register, database } = await startApi(t);
  const token = await register('reader', '독자');
  // 가입한 아이디인지 알아낼 수 없게 안내가 똑같다.
  const attempt = async (username) => (await call('POST', '/auth/login', null, { username, password: 'wrong-password' }));
  const [known, unknown] = [await attempt('reader'), await attempt('nobody')];
  assert.equal(known.status, 401);
  assert.deepEqual(known, unknown);
  // DB가 새어 나가도 그대로 쓸 수 있는 비밀번호나 로그인 토큰이 없다.
  const dump = JSON.stringify([database.prepare('SELECT * FROM accounts').all(), database.prepare('SELECT * FROM sessions').all()]);
  assert.ok(dump.includes('reader'));
  assert.equal(dump.includes(token), false);
  assert.equal(dump.includes(password), false);
});

test('탈퇴하면 어느 테이블에도 그 회원이 남지 않는다', async (t) => {
  const { app, call, register, earnBadge, database, upload } = await startApi(t);
  const [leaver, reader] = [await register('leaver', '떠날사람'), await register('reader', '독자')];
  const { id } = (await call('GET', '/auth/me', leaver)).body;

  await earnBadge(leaver, 'frieren');
  await call('POST', '/anime/frieren/reviews', leaver, { rating: 8, comment: '감상', spoiler: false });
  await call('POST', '/board/posts', leaver, { title: '내 글', body: '내용' });
  const post = (await call('POST', '/board/posts', reader, { title: '남의 글', body: '내용' })).body.id;
  const comment = (await call('POST', `/board/posts/${post}/comments`, leaver, { body: '댓글' })).body.id;
  await call('POST', `/board/posts/${post}/comments`, reader, { body: '답글', parentId: comment });
  await call('PUT', `/board/posts/${post}/like`, leaver);
  await call('PUT', '/watchlist/frieren', leaver, { status: 'want' });
  await call('POST', '/reports', leaver, { kind: 'posts', id: post, reason: '기타' });
  const image = await sharp({ create: { width: 20, height: 20, channels: 3, background: 'red' } }).png().toBuffer();
  const photoIds = [(await upload(leaver, image)).body.id];
  assert.equal((await upload(leaver, image)).status, 201, '붙이지 않은 사진');
  const worldcup = (await call('POST', '/worldcups', leaver, worldcupDraft({ photoIds }))).body.id;
  await call('POST', '/reports', reader, { kind: 'worldcups', id: worldcup, reason: '기타' });
  const picked = (await call('GET', `/worldcups/${worldcup}`)).body.candidates[0].id;
  for (const token of [leaver, reader]) assert.equal((await call('PUT', `/worldcups/${worldcup}/pick`, token, { candidateId: picked })).status, 200);
  assert.equal((await call('PUT', '/worldcups/strongest/pick', leaver, { candidateId: 'luffy' })).status, 200);
  for (const target of [worldcup, 'strongest']) assert.equal((await call('POST', `/board/worldcups/${target}/comments`, leaver, { body: '월드컵 댓글' })).status, 201);
  await call('POST', `/board/worldcups/${worldcup}/comments`, reader, { body: '남의 월드컵 댓글' });
  const tier = (await call('POST', '/tiers', leaver, tierDraft({ photoIds: [(await upload(leaver, image)).body.id] }))).body.id;
  assert.equal((await call('POST', '/reports', reader, { kind: 'tiers', id: tier, reason: '기타' })).status, 204);
  const { CatalogService } = require('../dist/anime/catalog.service');
  app.get(CatalogService).import({
    anilistId: 990001, romajiTitle: 'Duck', title: '오리', originalTitle: 'Duck', aliases: [], year: 2026, genres: [], episodeCount: 1, cover: '', description: '',
  }, id);

  const tables = database.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row) => row.name);
  const holding = () => tables.filter((table) => JSON.stringify(database.prepare(`SELECT * FROM ${table}`).all()).includes(id));
  // 회원 정보를 담는 테이블을 새로 만들면, 위에서 그 기능을 한 번 쓰게 해야 이 줄을 통과한다.
  const personal = tables.filter((table) => table === 'accounts'
    || database.prepare(`PRAGMA table_info(${table})`).all().some(({ name }) => ['account_id', 'added_by'].includes(name)));
  assert.deepEqual(holding().sort(), personal.sort());

  assert.equal((await call('POST', '/auth/withdraw', leaver, { password })).status, 204);
  assert.deepEqual(holding(), []);
  // 만든 월드컵에 딸린 후보와 사진, 남이 한 신고도 남지 않는다.
  for (const table of ['worldcups', 'worldcup_candidates', 'worldcup_photos', 'worldcup_picks', 'reports']) {
    assert.equal(database.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count, 0, table);
  }
  assert.equal(database.prepare("SELECT COUNT(*) AS count FROM comments WHERE kind = 'worldcups'").get().count, 0);
  assert.equal((await call('GET', '/anime/duck')).status, 200, '추가한 작품은 남는다');
});
