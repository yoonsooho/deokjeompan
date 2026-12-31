import { expect, test } from './helpers';
import type { Page } from '@playwright/test';

/** 남은 대결에서 모두 왼쪽을 고르고 우승자 이름을 돌려준다. */
async function finish(page: Page) {
  const labels = [...Array.from({ length: 8 }, (_, i) => `16강 ${i + 1}/8`), ...Array.from({ length: 4 }, (_, i) => `8강 ${i + 1}/4`), '4강 1/2', '4강 2/2', '결승'];
  let name = '';
  for (const label of labels) {
    await expect(page.getByRole('status')).toHaveText(label);
    const left = page.locator('.cup-side').first();
    name = await left.locator('.cup-name').innerText();
    // 카드가 들어오는 동안은 누름을 받지 않으므로, 다음 대결로 바뀔 때까지 누른다.
    await expect(async () => {
      if (await page.getByRole('status').filter({ hasText: label }).count()) await left.click({ timeout: 500 });
      await expect(page.getByRole('status').filter({ hasText: label })).toHaveCount(0, { timeout: 150 });
    }).toPass({ intervals: [100] });
  }
  await expect(page.getByRole('heading', { name: `내가 뽑은 최강자는 ${name}!` })).toBeVisible();
  return name;
}

test('월드컵 결과를 친구에게 보내고, 친구도 자기 최강자를 뽑는다', async ({ browser, page, baseURL }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => { document.body.dataset.copied = text; } } });
  });
  await page.goto('/quiz');
  await page.getByRole('link', { name: '최강자 월드컵' }).click();
  await expect(page.locator('.challenge')).toHaveCount(0);
  const name = await finish(page);
  await page.getByRole('button', { name: '친구에게 결과 보내기' }).click();
  await expect(page.getByText('복사했어요!')).toBeVisible();
  const copied = (await page.locator('body').getAttribute('data-copied'))!;
  expect(copied).toContain(`내가 뽑은 애니 최강자는 ${name}!`);
  const link = copied.match(/https?:\S+/)![0];
  expect(link.startsWith(`${baseURL}/quiz/worldcup?pick=`)).toBe(true);
  await page.getByRole('button', { name: '다시 하기' }).click();
  await expect(page.getByRole('status')).toHaveText('16강 1/8');

  const context = await browser.newContext({ baseURL, viewport: { width: 360, height: 740 }, reducedMotion: 'reduce' });
  const friend = await context.newPage();
  await friend.goto(link);
  await expect(friend.locator('meta[property="og:title"]')).toHaveAttribute('content', `친구가 뽑은 최강자는 ${name}! 당신은요?`);
  await expect(friend.locator('.challenge')).toContainText(name);
  const mine = await finish(friend);
  await expect(friend.locator('.challenge-result')).toContainText(mine === name ? '친구와 생각이 같아요!' : name);
  expect(await friend.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await friend.goto('/quiz/worldcup?pick=%3Cb%3E');
  await expect(friend.getByRole('status')).toHaveText('16강 1/8');
  await expect(friend.locator('.challenge')).toHaveCount(0);
  await context.close();
});

test('두 번 눌러도 다음 대결까지 고르지 않고, 휴대폰 한 화면에서 키보드로도 고른다', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  // 친구 안내가 있어 가장 길 때도 두 후보의 이름까지 보여야 한다.
  await page.goto('/quiz/worldcup?pick=edward');
  const left = page.locator('.cup-side').first();
  for (const side of await page.locator('.cup-side').all()) {
    const box = (await side.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(740);
  }
  await left.dblclick();
  await expect(page.getByRole('status')).toHaveText('16강 2/8');
  // 이어지는 누름을 받지 않는 시간이 지난 뒤 키보드로 고른다.
  await expect(async () => {
    await left.press('Enter');
    await expect(page.getByRole('status')).toHaveText('16강 3/8', { timeout: 100 });
  }).toPass();
  await page.getByRole('button', { name: '처음부터 다시' }).click();
  await expect(page.getByRole('status')).toHaveText('16강 1/8');
});

test('사이트에 없는 작품의 캐릭터도 사진이 나오고, 사진을 못 받으면 이름 첫 글자가 나온다', async ({ page }) => {
  const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await page.route('**/_next/image?**', (route) => route.fulfill({ contentType: 'image/png', body: image }));
  await page.goto('/quiz/worldcup');
  await expect(page.locator('.cup-image img')).toHaveCount(2);
  for (const src of await page.locator('.cup-image img').evaluateAll((images) => images.map((item) => (item as HTMLImageElement).src))) {
    expect(decodeURIComponent(src)).toContain('/anilistcdn/character/');
  }

  await page.unroute('**/_next/image?**');
  await page.route('**/_next/image?**', (route) => route.abort());
  await page.reload();
  await expect(page.locator('.cup-image img')).toHaveCount(0);
  await expect(page.locator('.cup-image').first()).toHaveText(/^.$/);
});
