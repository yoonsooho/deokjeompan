import { expect, password, test, uniqueId } from './helpers';

test('가입, 로그아웃, 다시 로그인', async ({ page }) => {
  const username = `e2e_${uniqueId()}`;
  const nickname = `새싹오리${uniqueId()}`;
  await page.goto('/login?mode=register');
  await page.getByLabel('아이디').fill(username);
  await page.getByLabel('닉네임').fill(nickname);
  await page.getByLabel('비밀번호').fill(password);
  await page.getByRole('button', { name: '회원가입' }).click();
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
