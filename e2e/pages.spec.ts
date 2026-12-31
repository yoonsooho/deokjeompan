import { expect, test, uniqueId } from './helpers';

test('한글로 찾아 작품을 추가하고, 퀴즈 없이 리뷰를 쓴다', async ({ join }, { repeatEachIndex, retry }) => {
  const title = `오리의 모험 ${1 + repeatEachIndex * 2 + retry}기`;
  const { page } = await join();
  await page.goto('/add');
  await page.getByLabel('추가할 작품 검색').fill('오리의');
  await page.getByRole('button', { name: '찾기' }).click();
  await page.locator('.admin-result', { hasText: title }).getByRole('button', { name: '추가하기' }).click();
  await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();

  const review = `오리가 귀여워요 ${uniqueId()}`;
  await page.locator('.score-choice', { hasText: /^10점$/ }).click();
  await page.getByLabel(/^감상/).fill(review);
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page.getByRole('paragraph').filter({ hasText: review }).first()).toBeVisible();

  await page.goto('/');
  await page.getByLabel('작품 검색').fill(title);
  await page.getByLabel('작품 검색').press('Enter');
  await expect(page.locator('#works').getByRole('link', { name: title }).first()).toBeVisible();
});

test.describe('휴대폰 크기', () => {
  const paths = ['/', '/?sort=rating', '/episodes', '/anime/frieren', '/anime/frieren/episodes/1', '/quiz', '/quiz/ranking', '/board', '/board?sort=popular', '/me', '/me?tab=list', '/me?tab=news', '/add', '/board/write'];

  test('주요 화면이 오류 없이 열리고 옆으로 넘치지 않는다', async ({ join }) => {
    test.slow();
    const { page } = await join();
    await page.setViewportSize({ width: 360, height: 740 });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    for (const path of paths) {
      await test.step(path, async () => {
        const response = await page.goto(path);
        expect(response?.status()).toBe(200);
        await expect(page.getByRole('main')).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      });
    }
    expect(errors).toEqual([]);
  });

  test('없는 화면은 404로 안내한다', async ({ page }) => {
    for (const path of ['/anime/none', '/users/없는회원', '/board/posts/none', '/nothing']) {
      expect((await page.goto(path))?.status()).toBe(404);
    }
  });
});
