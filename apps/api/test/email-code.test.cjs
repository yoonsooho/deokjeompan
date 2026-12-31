const test = require('node:test');
const assert = require('node:assert/strict');
const { password, startApi } = require('./support.cjs');

async function start(t) {
  const { startSmtp } = await import('../../../test/fake-smtp.mjs');
  let broken = false;
  const smtp = await startSmtp(0, () => broken);
  t.after(() => smtp.close());
  const api = await startApi(t, { env: { SMTP_URL: smtp.url, MAIL_FROM: 'duck@example.com' } });
  const send = (email) => api.call('POST', '/auth/email-code', null, { email });
  return {
    ...api, smtp, send, breakMail: (value) => { broken = value; },
    /** 번호를 받아서 돌려준다. */
    code: async (email) => {
      assert.equal((await send(email)).status, 204);
      return smtp.messages.at(-1).text.match(/\d{6}/)[0];
    },
    join: (username, email, code) => api.call('POST', '/auth/register', null, { username, nickname: `${username}님`, password, email, code }),
  };
}
const other = (code) => (code === '000000' ? '111111' : '000000');

test('메일을 설정하면 이메일로 받은 번호가 있어야 가입할 수 있다', async (t) => {
  const { call, smtp, send, code, join, database } = await start(t);
  assert.deepEqual((await call('GET', '/auth/signup')).body, { emailRequired: true });
  assert.equal((await join('reader')).status, 400);
  assert.equal((await join('reader', 'reader@example.com', '123456')).status, 400);
  for (const bad of ['', 'reader', 'a@b', 'a@b.com, c@d.com', 'a@b.com\nBcc: c@d.com', '<a@b.com>']) assert.equal((await send(bad)).status, 400, bad);
  assert.equal(smtp.messages.length, 0);

  const right = await code(' Reader@Example.com ');
  assert.equal(smtp.messages[0].to, 'reader@example.com');
  assert.equal((await join('reader', 'reader@example.com', other(right))).status, 400);
  assert.equal((await join('reader', 'someone@example.com', right)).status, 400, '다른 이메일에는 쓸 수 없다');
  // 아이디를 잘못 적어서 가입에 실패해도 번호는 그대로 쓸 수 있다.
  assert.equal((await join('x', 'reader@example.com', right)).status, 400);
  const dump = () => JSON.stringify([database.prepare('SELECT * FROM accounts').all(), database.prepare('SELECT * FROM email_codes').all()]);
  assert.equal(dump().includes(right), false);
  assert.equal((await join('reader', 'reader@example.com', right)).status, 201);
  assert.equal(dump().includes('example.com'), false, '이메일 주소를 그대로 저장하지 않는다');
  assert.equal((await join('second', 'reader@example.com', right)).status, 400, '한 번 쓴 번호');
  assert.equal((await call('POST', '/auth/login', null, { username: 'reader', password })).status, 200);
});

test('이미 가입한 이메일인지는 메일 주인만 알 수 있고, 탈퇴하면 다시 쓸 수 있다', async (t) => {
  const { call, smtp, send, code, join } = await start(t);
  const { token } = (await join('reader', 'reader@example.com', await code('reader@example.com'))).body;
  const [known, unknown] = [await send('reader@example.com'), await send('new@example.com')];
  assert.deepEqual(known, unknown);
  // 받은 번호를 틀려도, 여러 번 틀려도 답이 같아야 한다.
  for (let count = 0; count < 6; count++) {
    const [first, second] = [await join('spy', 'reader@example.com', '12345x'), await join('spy', 'new@example.com', '12345x')];
    assert.deepEqual(first, second, `${count + 1}번째`);
  }
  assert.match(smtp.messages.at(-2).text, /이미/);
  assert.equal(/\d{6}/.test(smtp.messages.at(-2).text), false);

  assert.equal((await call('POST', '/auth/withdraw', token, { password })).status, 204);
  assert.equal((await join('again', 'reader@example.com', await code('reader@example.com'))).status, 201);
});

test('같은 번호로 동시에 가입해도 계정은 하나만 생긴다', async (t) => {
  const { code, join } = await start(t);
  const right = await code('reader@example.com');
  const results = await Promise.all(['first', 'second', 'third'].map((name) => join(name, 'reader@example.com', right)));
  assert.deepEqual(results.map(({ status }) => status).sort(), [201, 409, 409]);
});

test('번호를 5번 틀리거나 10분이 지나면 새로 받아야 하고, 마지막에 받은 번호만 쓸 수 있다', async (t) => {
  const { code, join, database } = await start(t);
  const first = await code('a@example.com');
  for (let count = 0; count < 5; count++) assert.equal((await join('reader', 'a@example.com', other(first))).status, 400);
  assert.match((await join('reader', 'a@example.com', first)).body.message, /새로 받아/);

  const second = await code('a@example.com');
  database.prepare('UPDATE email_codes SET expires_at = ?').run(Date.now() - 1);
  assert.match((await join('reader', 'a@example.com', second)).body.message, /새로 받아/);

  const third = await code('b@example.com');
  const latest = await code('b@example.com');
  if (third !== latest) assert.equal((await join('reader', 'b@example.com', third)).status, 400);
  assert.equal((await join('reader', 'b@example.com', latest)).status, 201);
});

test('같은 주소로는 메일을 계속 보낼 수 없고, 보내지 못하면 알려 준다', async (t) => {
  const { send, smtp, breakMail } = await start(t);
  breakMail(true);
  const failed = await send('reader@example.com');
  assert.deepEqual([failed.status, failed.body.message], [502, '메일을 보내지 못했어요. 주소를 확인하고 잠시 후 다시 해 주세요.']);
  breakMail(false);
  assert.deepEqual([(await send('reader@example.com')).status, (await send('reader@example.com')).status, (await send('reader@example.com')).status], [204, 204, 429]);
  assert.equal(smtp.messages.length, 2);
  // 주소를 바꿔 가며 보내도 한 곳에서는 10번까지만 된다.
  let sent = 0;
  while ((await send(`other${sent}@example.com`)).status === 204) sent++;
  assert.equal(sent, 7);
});

test('메일을 설정하지 않으면 지금까지처럼 바로 가입한다', async (t) => {
  const { call, register } = await startApi(t);
  assert.deepEqual((await call('GET', '/auth/signup')).body, { emailRequired: false });
  assert.equal((await call('POST', '/auth/email-code', null, { email: 'a@example.com' })).status, 404);
  assert.ok(await register('reader', '독자'));
});
