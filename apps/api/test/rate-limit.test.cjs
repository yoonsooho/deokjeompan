const test = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { NestFactory } = require('@nestjs/core');

test('비밀번호 무차별 시도와 도배를 막는다', async (t) => {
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
  const post = async (path, body, headers = {}) => {
    const response = await fetch(url + '/api' + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
  const from = (ip) => ({ 'X-Client-IP': ip });
  const right = { username: 'reader', password: 'test-password' };
  const { body } = await post('/auth/register', { ...right, nickname: '독자' }, from('1.1.1.1'));
  const token = { Authorization: 'Bearer ' + body.token };

  // 맞게 로그인하면 실패 횟수가 지워진다.
  const wrong = { ...right, password: 'wrong-password' };
  for (let index = 0; index < 9; index++) assert.equal((await post('/auth/login', wrong, from('6.6.6.6'))).status, 401);
  assert.equal((await post('/auth/login', right, from('6.6.6.6'))).status, 200);
  // 10번 틀리면 맞는 비밀번호도 잠시 막힌다. 다른 곳에서 접속한 본인은 막히지 않는다.
  for (let index = 0; index < 10; index++) assert.equal((await post('/auth/login', wrong, from('6.6.6.6'))).status, 401);
  assert.equal((await post('/auth/login', right, from('6.6.6.6'))).status, 429);
  assert.equal((await post('/auth/login', { ...right, username: ' READER ' }, from('6.6.6.6'))).status, 429);
  assert.equal((await post('/auth/login', right, from('1.1.1.1'))).status, 200);

  // 한꺼번에 보내도 10번까지만 비밀번호를 확인한다.
  const burst = await Promise.all(Array.from({ length: 15 }, () => post('/auth/login', wrong, from('7.7.7.7'))));
  assert.equal(burst.filter((result) => result.status === 401).length, 10);
  assert.equal(burst.filter((result) => result.status === 429).length, 5);

  // 비밀번호 바꾸기: 지금 쓰는 로그인만 남고 다른 기기는 로그아웃된다.
  const other = { Authorization: 'Bearer ' + (await post('/auth/login', right, from('2.2.2.2'))).body.token };
  const change = (body, headers = token) => fetch(url + '/api/auth/password', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
  }).then((response) => response.status);
  assert.equal(await change({ current: 'wrong-password', next: 'brand-new-password' }), 403);
  assert.equal(await change({ current: right.password, next: 'short' }), 400);
  assert.equal(await change({ current: right.password, next: 'brand-new-password' }), 204);
  const me = async (headers) => (await fetch(url + '/api/auth/me', { headers })).status;
  assert.deepEqual([await me(token), await me(other)], [200, 401]);
  assert.equal((await post('/auth/login', right, from('2.2.2.2'))).status, 401);
  assert.equal((await post('/auth/login', { ...right, password: 'brand-new-password' }, from('2.2.2.2'))).status, 200);

  // 글은 5분에 5개까지. 잘못 입력해서 거절된 글은 세지 않는다.
  assert.equal((await post('/board/posts', { title: '', body: '' }, token)).status, 400);
  for (let index = 0; index < 5; index++) assert.equal((await post('/board/posts', { title: '글', body: '내용' }, token)).status, 201);
  const blocked = await post('/board/posts', { title: '글', body: '내용' }, token);
  assert.equal(blocked.status, 429);
  assert.match(blocked.body.message, /잠시 후/);
});
