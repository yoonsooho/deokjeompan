import { expect, test } from './helpers';

test('처음 온 사람도 덕점판이 만든 월드컵과 티어표를 바로 한다', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const [path, kind] of [['/worldcups', '월드컵'], ['/tiers', '티어표']]) {
    await page.goto(path);
    const cards = page.locator('.cup-rows > li');
    for (let index = 0; index < 6; index++) await expect(cards.nth(index)).toContainText(`덕점판이 만든 ${kind}`);
    await page.goto(`${path}?page=2`);
    await page.goto(path);
    await page.getByRole('link', { name: `가장 귀여운 마스코트 ${kind}` }).click();
    await expect(page).toHaveURL(`${path}/duck-mascots`);
    await expect(page.getByRole('main')).toContainText('덕점판이 만들었어요');
    await expect(page.getByRole('main')).not.toContainText('신고');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  await expect(page.locator('.tier-pool').getByRole('button', { name: '피카츄', exact: true })).toBeVisible();
  expect((await page.goto('/worldcups/duck-mascots/results'))?.status()).toBe(200);
  expect((await page.goto('/worldcups/duck-none'))?.status()).toBe(404);
  expect((await page.goto('/worldcups/duck-mascots/edit'))?.status()).not.toBe(500);
});
