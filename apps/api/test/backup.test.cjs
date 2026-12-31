const test = require('node:test');
const assert = require('node:assert/strict');
const { copyFileSync, existsSync } = require('node:fs');
const { password, startApi } = require('./support.cjs');

const secret = '백업 비밀번호 123';

async function start(t, options) {
  const api = await startApi(t, options);
  const { BackupService } = require('../dist/backup/backup.service');
  const service = api.app.get(BackupService);
  let restarts = 0;
  service.restart = () => { restarts++; };
  const url = `${await api.app.getUrl()}/api/admin/backup`;
  return {
    ...api, service, path: process.env.DATABASE_PATH, restarts: () => restarts,
    async download(token) {
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ password: secret }) });
      assert.equal(response.status, 200);
      assert.match(response.headers.get('content-disposition'), /deokjeompan-\d{4}-\d\d-\d\d\.duckbackup/);
      return Buffer.from(await response.arrayBuffer());
    },
    restore: async (token, file, key = secret) => (await fetch(`${url}/restore`, {
      method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-Backup-Password': encodeURIComponent(key), Authorization: `Bearer ${token}` }, body: file,
    })).status,
  };
}

test('백업을 새 서버에 되살리면 회원과 글이 돌아온다', async (t) => {
  const old = await start(t);
  const boss = await old.register('boss', '관리자');
  const writer = await old.register('writer', '글쓴이');
  const { id } = (await old.call('POST', '/board/posts', writer, { title: '지켜야 할 글', body: '내용이에요.' })).body;
  const file = await old.download(boss);

  const fresh = await start(t);
  const newBoss = await fresh.register('boss', '새관리자');
  await fresh.register('later', '나중회원');
  assert.equal(await fresh.restore(newBoss, file), 204);
  assert.equal(fresh.restarts(), 1);
  // 다시 켜기 전까지는 지금 DB를 그대로 쓴다.
  assert.equal((await fresh.call('GET', `/board/posts/${id}`)).status, 404);

  let current;
  const restarted = await start(t, { prepare: (path) => {
    current = path;
    for (const end of ['', '-wal', '.restore']) copyFileSync(fresh.path + end, path + end);
  } });
  assert.equal((await restarted.call('GET', `/board/posts/${id}`)).body.item.title, '지켜야 할 글');
  assert.equal((await restarted.call('POST', '/auth/login', null, { username: 'writer', password })).status, 200);
  assert.equal((await restarted.call('POST', '/auth/login', null, { username: 'later', password })).status, 401);
  assert.equal((await restarted.call('GET', '/auth/me', writer)).status, 401, '예전 로그인은 이어지지 않는다');
  assert.equal(existsSync(`${current}.restore`), false);
  assert.equal(existsSync(`${current}.before-restore`), true);
});

test('비밀번호가 다르거나 망가진 파일은 거절하고 지금 데이터를 지킨다', async (t) => {
  const { call, register, download, restore, path, restarts } = await start(t);
  const [boss, member] = [await register('boss', '관리자'), await register('member', '회원님')];
  assert.equal((await call('POST', '/admin/backup', boss, { password: 'short' })).status, 400);
  const file = await download(boss);
  assert.equal(file.includes('SQLite format'), false);
  assert.equal(file.includes('member'), false);

  const changed = Buffer.from(file);
  changed[changed.length - 1] ^= 1;
  const { seal } = require('../dist/backup/backup-file');
  const fake = await seal(Buffer.from('DB가 아닌 내용'), secret);
  for (const [body, key] of [[file, '다른 비밀번호'], [changed], [file.subarray(0, 100)], [Buffer.from('x')], [Buffer.alloc(0)], [fake]]) {
    assert.equal(await restore(boss, body, key), 400);
  }
  // 실패한 뒤에는 다시 할 수 있다(진행 중으로 남지 않는다).
  assert.equal(await restore(member, file), 403);
  assert.equal(await restore('none', file), 401);
  assert.equal(restarts(), 0);
  assert.deepEqual(['.restore', '.checking'].filter((end) => existsSync(path + end)), []);
});

test('매일 자동 백업은 메일과 비밀번호를 모두 설정했을 때만 메일함으로 간다', async (t) => {
  const { startSmtp } = await import('../../../test/fake-smtp.mjs');
  const smtp = await startSmtp();
  t.after(() => smtp.close());
  t.after(() => { delete process.env.BACKUP_PASSWORD; });
  const { service } = await start(t, { env: { SMTP_URL: smtp.url, MAIL_FROM: 'duck@example.com', BACKUP_PASSWORD: '' } });
  assert.equal(service.daily, false);
  await service.runDaily();
  assert.equal(smtp.messages.length, 0);

  process.env.BACKUP_PASSWORD = secret;
  assert.equal(service.daily, true);
  await service.runDaily();
  assert.equal(smtp.messages.length, 1);
  assert.equal(smtp.messages[0].to, 'duck@example.com');
  const attached = smtp.messages[0].raw.split(/Content-Disposition: attachment[\s\S]*?\r\n\r\n/)[1].split('\r\n--')[0];
  const { unseal } = require('../dist/backup/backup-file');
  assert.equal((await unseal(Buffer.from(attached, 'base64'), secret)).subarray(0, 13).toString(), 'SQLite format');
});

test('되살리기가 겹치면 하나만 하고 나머지에는 진행 중이라고 알린다', async (t) => {
  const { register, download, restore, restarts } = await start(t);
  const boss = await register('boss', '관리자');
  const file = await download(boss);
  const results = await Promise.all(Array.from({ length: 4 }, () => restore(boss, file)));
  assert.deepEqual(results.sort(), [204, 409, 409, 409]);
  assert.equal(restarts(), 1);
});
