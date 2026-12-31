import { readFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { call, confirmEmail, expect, password, test, uniqueId } from './helpers';

test('가입, 로그아웃, 다시 로그인', async ({ page }) => {
  const username = `e2e_${uniqueId()}`;
  const nickname = `새싹오리${uniqueId()}`;
  await page.goto('/login?mode=register');
  await page.getByLabel('아이디').fill(username);
  await page.getByLabel('닉네임').fill(nickname);
  await page.getByLabel('비밀번호').fill(password);
  // 번호를 받기 전에는 가입할 수 없고, 틀린 번호는 알려 준다.
  const submit = page.getByRole('button', { name: '회원가입' });
  await expect(submit).toBeDisabled();
  await confirmEmail(page);
  const code = page.getByLabel('인증번호');
  const right = await code.inputValue();
  await code.fill(right === '000000' ? '111111' : '000000');
  await submit.click();
  await expect(page.locator('.form-status.error').last()).toContainText('인증번호가 맞지 않아요');
  await page.getByLabel('비밀번호').fill(password);
  await code.fill(right);
  await submit.click();
  await expect(page).toHaveURL('/me');
  await expect(page.getByRole('heading', { name: nickname })).toBeVisible();

  await page.getByRole('button', { name: '로그아웃' }).click();
  await expect(page.getByRole('link', { name: '로그인' })).toBeVisible();

  await page.goto('/login');
  await page.getByLabel('아이디').fill(username);
  await page.getByLabel('비밀번호').fill('wrong-password');
  await page.getByRole('button', { name: '로그인' }).click();
  await expect(page.locator('.form-status.error')).not.toBeEmpty();
  await expect(page).toHaveURL('/login');

  await page.getByLabel('비밀번호').fill(password);
  await page.getByRole('button', { name: '로그인' }).click();
  await expect(page).toHaveURL('/me');
});

test('로그인이 필요한 화면은 로그인한 뒤 원래 가려던 곳으로 간다', async ({ page, join }) => {
  const member = await join();
  await page.goto('/add?q=duck');
  await expect(page).toHaveURL(/\/login\?/);
  await page.getByLabel('아이디').fill(member.username);
  await page.getByLabel('비밀번호').fill(password);
  await page.getByRole('button', { name: '로그인' }).click();
  await expect(page).toHaveURL('/add?q=duck');
});

test('닉네임을 바꾸고 탈퇴한다', async ({ join }) => {
  const { page, username } = await join();
  const nickname = `새이름${uniqueId()}`;
  await page.goto('/me');
  await page.getByText('닉네임 바꾸기').first().click();
  await page.getByLabel(/새 닉네임/).fill(nickname);
  await page.getByRole('button', { name: '닉네임 바꾸기' }).click();
  await expect(page.getByRole('heading', { name: nickname })).toBeVisible();

  page.on('dialog', (dialog) => dialog.accept());
  await page.getByText('회원 탈퇴', { exact: true }).click();
  await page.getByLabel('비밀번호 확인').fill(password);
  await page.getByRole('button', { name: '탈퇴하기' }).click();
  await expect(page).toHaveURL('/');

  await page.goto('/login');
  await page.getByLabel('아이디').fill(username);
  await page.getByLabel('비밀번호').fill(password);
  await page.getByRole('button', { name: '로그인' }).click();
  await expect(page.locator('.form-status.error')).not.toBeEmpty();
});

test('로그인 쿠키는 브라우저 코드에서 읽을 수 없고, 다른 사이트로 보내지 않는다', async ({ page, context, join }) => {
  const member = await join();
  await page.goto('/login?next=//example.com/steal');
  await page.getByLabel('아이디').fill(member.username);
  await page.getByLabel('비밀번호').fill(password);
  await page.getByRole('button', { name: '로그인' }).click();
  await expect(page).toHaveURL('/me');
  const cookie = (await context.cookies()).find(({ name }) => name === 'cutlog_session');
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax' });
  expect(await page.evaluate(() => document.cookie)).not.toContain('cutlog_session');
});

test('비밀번호를 여러 번 틀린 곳에서만 로그인이 막힌다', async ({ browser, baseURL, join }) => {
  const member = await join();
  const attacker = `e2e-${uniqueId()}`;
  for (let count = 0; count < 10; count++) {
    await call('POST', '/auth/login', undefined, { username: member.username, password: 'wrong-password' }, attacker).catch(() => {});
  }
  // 웹이 접속한 곳을 API에 제대로 알려 주는지 화면에서 확인한다.
  const login = async (from: string) => {
    const context = await browser.newContext({ baseURL, extraHTTPHeaders: { 'x-forwarded-for': from } });
    const page = await context.newPage();
    await page.goto('/login');
    await page.getByLabel('아이디').fill(member.username);
    await page.getByLabel('비밀번호').fill(password);
    await page.getByRole('button', { name: '로그인' }).click();
    return { page, close: () => context.close() };
  };
  const blocked = await login(attacker);
  await expect(blocked.page.locator('.form-status.error')).toContainText('너무 자주');
  const owner = await login(`e2e-${uniqueId()}`);
  await expect(owner.page).toHaveURL('/me');
  await Promise.all([blocked.close(), owner.close()]);
});

test('관리자에게는 회원 탈퇴가 없고, 회원은 관리 화면을 볼 수 없다', async ({ join }) => {
  const [admin, member] = [await join('e2e_admin'), await join()];
  await admin.page.goto('/me');
  await expect(admin.page.getByText('비밀번호 바꾸기').first()).toBeVisible();
  await expect(admin.page.getByText('회원 탈퇴')).toHaveCount(0);
  expect((await admin.page.goto('/admin/quiz/frieren'))?.status()).toBe(200);
  // 정답이 들어 있는 화면이라 있는지도 알려 주지 않는다.
  expect((await member.page.goto('/admin/quiz/frieren'))?.status()).toBe(404);
});

test('관리자가 백업을 받고, 비밀번호가 다르면 되살리지 않는다', async ({ join, request }) => {
  const [{ page, token }, member] = [await join('e2e_admin'), await join()];
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/admin?view=backup');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.getByLabel('백업 비밀번호', { exact: true }).fill(password);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '백업 받기' }).click()]);
  expect(download.suggestedFilename()).toMatch(/^deokjeompan-[\d-]+\.duckbackup$/);

  await page.getByLabel('백업 파일').setInputFiles({ name: download.suggestedFilename(), mimeType: 'application/octet-stream', buffer: readFileSync(await download.path()) });
  await page.getByLabel('그 백업의 비밀번호').fill('wrong-password');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: '되살리기' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText('비밀번호가 달라요');
  // 다시 받으면 앞의 오류는 사라진다.
  await page.getByLabel('백업 비밀번호', { exact: true }).fill(password);
  await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '백업 받기' }).click()]);
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);

  // 10MB가 넘는 파일도 중간에 잘리지 않고 끝까지 전달된다. (proxy.ts를 지나면 잘린다)
  const big = await request.post('/admin/backup/restore', {
    maxRedirects: 0, headers: { origin: new URL(page.url()).origin, cookie: `cutlog_session=${token}` },
    multipart: { password, file: { name: 'big.duckbackup', mimeType: 'application/octet-stream', buffer: Buffer.alloc(12 * 1024 * 1024, 1) } },
  });
  expect(big.status()).toBe(303);
  expect(decodeURIComponent(big.headers().location).replaceAll('+', ' ')).toContain('비밀번호가 달라요');

  // 다른 사이트에서 보낸 요청과 관리자가 아닌 회원은 받을 수 없다.
  for (const [origin, session] of [['https://evil.example', token], [new URL(page.url()).origin, member.token]]) {
    const response = await request.post('/admin/backup', { form: { password }, maxRedirects: 0, headers: { origin, cookie: `cutlog_session=${session}` } });
    expect(response.status()).toBe(303);
  }
});

test('관리자가 아니거나 너무 큰 파일이면 내용을 받기 전에 거절한다', async ({ baseURL, join }) => {
  const [admin, member] = [await join('e2e_admin'), await join()];
  // 400MB를 보내겠다고만 하고 보내지 않는다. 다 받은 뒤에 확인하는 서버라면 답이 오지 않는다.
  const announce = (path: string, session: string) => new Promise<string>((resolve, reject) => {
    const request = httpRequest(baseURL + path, { method: 'POST', timeout: 4000, headers: {
      origin: baseURL!, cookie: `cutlog_session=${session}`, 'content-type': 'multipart/form-data; boundary=x', 'content-length': 400 * 1024 * 1024,
    } }, (response) => { resolve(decodeURIComponent(response.headers.location ?? '').replaceAll('+', ' ')); request.destroy(); });
    request.on('timeout', () => { request.destroy(); reject(new Error(`${path}: 파일을 다 받을 때까지 기다린다`)); });
    request.on('error', reject);
    request.write('--x\r\n');
  });
  for (const path of ['/admin/backup', '/admin/backup/restore']) {
    expect(await announce(path, 'fake')).toContain('다시 로그인해 주세요');
    expect(await announce(path, member.token)).toContain('관리자만');
    expect(await announce(path, admin.token)).toContain('너무 커요');
  }
});

test('로그인한 뒤 다른 사이트로 가지 않고, 화면을 바꾸면 앞의 오류가 사라진다', async ({ join, page, baseURL }) => {
  const { username } = await join();
  await page.goto(`/login?next=${encodeURIComponent('/.//example.com/steal')}`);
  await page.getByLabel('아이디').fill(username);
  await page.getByLabel('비밀번호').fill('wrong-password');
  await page.getByRole('button', { name: '로그인' }).click();
  await expect(page.getByText('아이디 또는 비밀번호를 확인해 주세요.')).toBeVisible();
  await page.getByRole('link', { name: '처음이라면 회원가입' }).click();
  await expect(page.getByRole('heading', { name: '회원가입' })).toBeVisible();
  await expect(page.getByText('아이디 또는 비밀번호를 확인해 주세요.')).toHaveCount(0);
  await page.getByRole('link', { name: '이미 계정이 있어요' }).click();
  await expect(page.getByRole('heading', { name: '로그인' })).toBeVisible();
  await page.getByLabel('아이디').fill(username);
  await page.getByLabel('비밀번호').fill(password);
  await page.getByRole('button', { name: '로그인' }).click();
  await expect(page).toHaveURL(`${baseURL}/me`);
});
