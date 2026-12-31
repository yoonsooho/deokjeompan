const test = require('node:test');
const assert = require('node:assert/strict');
const { startApi, worldcupDraft, tierDraft } = require('./support.cjs');

test('덕점판이 만든 월드컵과 티어표는 새 서버에도 5개씩 있다', async (t) => {
  const { call } = await startApi(t);
  for (const [path, items] of [['worldcups', 'candidates'], ['tiers', 'items']]) {
    const { status, body } = await call('GET', `/${path}/official`);
    assert.equal(status, 200);
    assert.equal(body.length, 5);
    assert.equal(new Set(body.map(({ title }) => title)).size, 5);
    for (const summary of body) {
      assert.match(summary.id, /^duck-[a-z]+$/, '웹이 이 모양으로 구별한다');
      assert.equal(summary.preview.length, 2);
      const detail = (await call('GET', `/${path}/${summary.id}`)).body;
      assert.equal(detail[items].length, 16);
      for (const key of ['id', 'name', 'photoId']) assert.equal(new Set(detail[items].map((item) => item[key])).size, 16, `${summary.id} ${key}`);
      for (const { name, photoId } of detail[items]) {
        assert.ok(name.length <= 20, name);
        assert.match(photoId, /^https:\/\/s4\.anilist\.co\/file\/anilistcdn\/(media\/anime\/cover|character\/large)\/[\w/-]+\.(png|jpg)$/);
      }
    }
    assert.equal((await call('GET', `/${path}`)).body.total, 0, '회원이 만든 목록에는 세지 않는다');
  }
});

test('덕점판이 만든 것은 관리자도 고치거나 지우거나 가리거나 신고할 수 없다', async (t) => {
  const { call, register } = await startApi(t);
  const boss = await register('boss', '관리자');
  for (const [path, draft] of [['worldcups', worldcupDraft()], ['tiers', tierDraft()]]) {
    const { id } = (await call('GET', `/${path}/official`)).body[0];
    const { canEdit, canDelete, canReport } = (await call('GET', `/${path}/${id}`, boss)).body;
    assert.deepEqual([canEdit, canDelete, canReport], [false, false, false]);
    assert.equal((await call('PUT', `/${path}/${id}`, boss, draft)).status, 404);
    assert.equal((await call('DELETE', `/${path}/${id}`, boss)).status, 404);
    assert.equal((await call('PUT', `/admin/${path}/${id}/hidden`, boss, { hidden: true })).status, 404);
    assert.equal((await call('POST', `/board/${path}/${id}/report`, boss, { reason: '이상해요' })).status, 404);
  }
});

test('덕점판이 만든 월드컵에도 1등과 댓글을 남기고, 새 소식에 제목이 나온다', async (t) => {
  const { call, register } = await startApi(t);
  const [reader, other] = [await register('reader', '독자'), await register('other', '다른이')];
  const { id, title, preview: [first] } = (await call('GET', '/worldcups/official')).body[0];
  assert.equal((await call('PUT', `/worldcups/${id}/pick`, reader, { candidateId: first.id })).body.myPick, first.id);
  assert.equal((await call('PUT', `/worldcups/${id}/pick`, reader, { candidateId: 'luffy' })).status, 409);
  const parent = await call('POST', `/board/worldcups/${id}/comments`, reader, { body: '이거죠', parentId: null });
  assert.equal(parent.status, 201);
  await call('POST', `/board/worldcups/${id}/comments`, other, { body: '맞아요', parentId: parent.body.id });
  assert.deepEqual((await call('GET', '/board/notifications', reader)).body.map(({ target }) => target), [{ kind: 'worldcups', id, title }]);
  assert.equal((await call('GET', `/worldcups/${id}/results`)).body.commentCount, 2);
});
