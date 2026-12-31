import { confirmEmail, expect, password, solveQuiz, test, uniqueId } from './helpers';

test('비회원이 퀴즈를 풀고 가입하면 다시 풀지 않아도 뱃지가 저장된다', async ({ page }) => {
  await page.goto('/anime/frieren/quiz');
  await solveQuiz(page, 'frieren');
  await expect(page.getByRole('heading', { name: '퍼펙트 클리어!' })).toBeVisible();
  await page.getByRole('link', { name: '가입하고 뱃지 받기' }).click();

  await page.getByLabel('아이디').fill(`e2e_${uniqueId()}`);
  await page.getByLabel('닉네임').fill(`퀴즈왕${uniqueId()}`);
  await page.getByLabel('비밀번호').fill(password);
  await confirmEmail(page);
  await page.getByRole('button', { name: '회원가입' }).click();
  await expect(page.getByText('내 뱃지에 저장됨')).toBeVisible();

  await page.goto('/me');
  await expect(page.getByText('장송의 프리렌')).toBeVisible();
  await expect(page.getByRole('main')).toContainText('골드');
});

test('퀴즈를 풀어야 리뷰를 쓸 수 있고, 쓴 리뷰를 고치고 지운다', async ({ join }) => {
  const { page } = await join();
  await page.goto('/anime/dungeon-meshi');
  await expect(page.getByRole('button', { name: '저장하기' })).toHaveCount(0);
  await page.getByRole('link', { name: '작품 퀴즈 풀기' }).click();
  await solveQuiz(page, 'dungeon-meshi', 1);
  await expect(page.getByText('5문제 중 1개를 맞혔어요.')).toBeVisible();
  await page.getByRole('link', { name: '리뷰 쓰러 가기' }).click();

  const review = `배고파지는 작품 ${uniqueId()}`;
  await page.locator('.score-choice', { hasText: /^9점$/ }).click();
  await page.getByLabel(/^감상/).fill(review);
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page.getByRole('heading', { name: '내 평점과 감상 수정하기' })).toBeVisible();
  await expect(page.locator('input[name="rating"][value="9"]')).toBeChecked();
  const written = page.getByRole('paragraph').filter({ hasText: review });
  await expect(written.first()).toBeVisible();

  await page.getByLabel(/^감상/).fill(`${review} (고침)`);
  await page.getByRole('button', { name: '수정하기' }).click();
  await expect(written.first()).toHaveText(`${review} (고침)`);

  page.on('dialog', (dialog) => dialog.accept());
  await page.locator('.review-form').getByRole('button', { name: '삭제' }).click();
  await expect(page.getByRole('heading', { name: '평점과 감상 남기기' })).toBeVisible();
  await expect(written).toHaveCount(0);
});

test('내 애니 목록에 담고 뺀다', async ({ join }) => {
  const { page } = await join();
  await page.goto('/anime/bocchi-the-rock');
  const want = page.getByRole('button', { name: '보고 싶어요' });
  await want.click();
  await expect(want).toHaveAttribute('aria-pressed', 'true');
  await expect(want).toBeEnabled();
  await page.goto('/me?tab=list');
  await page.getByRole('link', { name: '봇치 더 록!' }).click();
  await want.click();
  await expect(want).toHaveAttribute('aria-pressed', 'false');
  await expect(want).toBeEnabled();
  await page.goto('/me?tab=list');
  await expect(page.getByText('아직 목록이 비어 있어요.')).toBeVisible();
});
