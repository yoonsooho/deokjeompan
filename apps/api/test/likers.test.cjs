const test = require('node:test');
const assert = require('node:assert/strict');
const { password, startApi } = require('./support.cjs');

test('로그인한 회원만 리뷰에 좋아요를 누른 사람을 볼 수 있다', async (t) => {
  const { call, register, earnBadge, database } = await startApi(t);
  const [writer, na, ga] = [await register('writer', '글쓴이'), await register('reader_b', '나나'), await register('reader_a', '가가')];
  await earnBadge(writer, 'frieren');
  const { id } = (await call('POST', '/anime/frieren/reviews', writer, { rating: 9, comment: '좋았어요', spoiler: true })).body;
  const path = `/board/reviews/${id}`;
  const likers = async () => (await call('GET', `${path}/likes`, writer)).body;

  assert.deepEqual(await likers(), { nicknames: [], total: 0 });
  await call('PUT', `${path}/like`, na);
  await call('PUT', `${path}/like`, ga);
  await call('PUT', `${path}/like`, ga);
  // 가나다순이고, 닉네임과 수 말고는 아무것도 내보내지 않는다.
  assert.deepEqual(await likers(), { nicknames: ['가가', '나나'], total: 2 });

  // 로그인하지 않으면 없는 리뷰인지도 알려 주지 않는다. 자유글은 볼 수 없다.
  assert.equal((await call('GET', `${path}/likes`)).status, 401);
  assert.equal((await call('GET', '/board/reviews/none/likes')).status, 401);
  assert.equal((await call('GET', '/board/reviews/none/likes', writer)).status, 404);
  const post = (await call('POST', '/board/posts', writer, { title: '제목', body: '내용' })).body.id;
  assert.equal((await call('GET', `/board/posts/${post}/likes`, writer)).status, 404);

  // 취소하거나 탈퇴하면 빠진다.
  await call('DELETE', `${path}/like`, na);
  assert.deepEqual(await likers(), { nicknames: ['가가'], total: 1 });
  assert.equal((await call('POST', '/auth/withdraw', ga, { password })).status, 204);
  assert.deepEqual(await likers(), { nicknames: [], total: 0 });

  // 100명까지만 이름을 주고, 전체 수는 그대로 알려 준다.
  for (let index = 100; index < 203; index++) {
    database.prepare("INSERT INTO accounts (id, username, nickname, nickname_key, password_hash, password_salt) VALUES (?, ?, ?, ?, '', '')")
      .run(`many-${index}`, `many_${index}`, `회원${index}`, `회원${index}`);
    database.prepare("INSERT INTO likes (kind, target_id, account_id) VALUES ('reviews', ?, ?)").run(id, `many-${index}`);
  }
  const many = await likers();
  assert.deepEqual([many.nicknames.length, many.nicknames[0], many.nicknames.at(-1), many.total], [100, '회원100', '회원199', 103]);
});
