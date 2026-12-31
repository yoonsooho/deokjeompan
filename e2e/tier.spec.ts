import type { Page } from '@playwright/test';
import { answer, expect, makeCup, modalDelay, test } from './helpers';

const row = (page: Page, index: number) => page.locator('.tier-rows').last().locator('.tier-row').nth(index);
const pool = (page: Page) => page.locator('.tier-pool');

async function put(page: Page, name: string, to: string) {
  await page.getByRole('button', { name, exact: true }).click();
  await page.getByRole('group', { name: '넣을 줄 고르기' }).getByRole('button', { name: to, exact: true }).click();
}

const watchClipboard = (page: Page) => page.addInitScript(() => {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => { document.body.dataset.copied = text; } } });
});

test('휴대폰에서 줄을 바꿔 티어표를 만들고, 그림과 링크로 친구에게 보낸다', async ({ page, browser, baseURL }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await watchClipboard(page);
  await page.goto('/quiz/worldcup');
  await page.getByRole('link', { name: '티어표 만들기' }).click();
  await expect(page).toHaveURL('/quiz/worldcup/tier');
  await page.getByRole('button', { name: '티어표 그림 만들기' }).click();
  await expect(page.getByText('하나 이상 넣어 주세요.')).toBeVisible();

  await put(page, '프리렌', 'S');
  await put(page, '루피', 'A');
  await expect(row(page, 0)).toContainText('프리렌');
  await expect(pool(page)).toContainText('아직 안 넣었어요 (14)');
  await put(page, '루피', 'S');
  await expect(row(page, 1)).not.toContainText('루피');
  await put(page, '루피', '빼기');
  await expect(pool(page)).toContainText('루피');
  await put(page, '루피', 'D');

  // 이름과 색을 바꾸고, 줄을 더하고, 옮기고, 뺀다. 뺀 줄의 후보는 돌아온다.
  await page.getByRole('button', { name: '줄 이름과 색 바꾸기' }).click();
  await page.getByLabel('1번 줄 이름').fill('인생작 <b>');
  await page.getByLabel('1번 줄 색').selectOption('보라');
  await page.getByRole('button', { name: '줄 더하기' }).click();
  await page.getByLabel('6번 줄 이름').fill('아직 못 봄');
  await page.getByRole('button', { name: '6번 줄 위로' }).click();
  await expect(page.getByLabel('5번 줄 이름')).toHaveValue('아직 못 봄');
  await page.getByRole('button', { name: '6번 줄 빼기' }).click();
  await expect(pool(page)).toContainText('루피');
  await put(page, '루피', '아직 못 봄');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

  await page.reload();
  await expect(row(page, 0)).toContainText('인생작 <b>');
  await expect(row(page, 4)).toContainText('루피');

  await page.getByRole('button', { name: '티어표 그림 만들기' }).click();
  await expect(page.getByText('티어표가 완성됐어요!')).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(modalDelay);
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: '그림 저장하기' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.png$/);
  await answer(page, '닫기');

  await page.getByRole('button', { name: '친구에게 보내기' }).click();
  await expect(page.getByText('복사했어요!')).toBeVisible();
  const link = (await page.locator('body').getAttribute('data-copied'))!.match(/https?:\S+/)![0];
  const context = await browser.newContext({ baseURL, viewport: { width: 360, height: 740 } });
  const friend = await context.newPage();
  await friend.goto(link);
  await expect(friend.getByRole('heading', { name: '친구가 만든 티어표예요' })).toBeVisible();
  await expect(row(friend, 0)).toContainText('프리렌');
  await expect(row(friend, 4)).toContainText('루피');
  await friend.getByRole('button', { name: '나도 만들기' }).click();
  await expect(row(friend, 0)).toContainText('인생작 <b>');
  await expect(pool(friend)).toContainText('아직 안 넣었어요 (16)');
  await context.close();

  await page.getByRole('button', { name: '처음부터 다시' }).click();
  await answer(page, '모두 빼기');
  await expect(pool(page)).toContainText('아직 안 넣었어요 (16)');
});

test('컴퓨터에서는 끌거나 키보드로도 넣는다', async ({ page }) => {
  await page.goto('/quiz/worldcup/tier');
  await expect(page.getByText('마우스로 끌어다 놓아도 돼요.')).toBeVisible();
  await page.getByRole('button', { name: '나루토', exact: true }).dragTo(row(page, 1));
  await expect(row(page, 1)).toContainText('나루토');
  await page.getByRole('button', { name: '나루토', exact: true }).dragTo(page.locator('.tier-pool h2'));
  await expect(row(page, 1)).not.toContainText('나루토');
  await page.getByRole('button', { name: '덴지', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('group', { name: '넣을 줄 고르기' }).getByRole('button', { name: 'S', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(row(page, 0)).toContainText('덴지');
});

test('회원이 만든 월드컵도 티어표가 되고, 스포일러는 먼저 묻는다', async ({ page, join }) => {
  const { token } = await join();
  const id = await makeCup(token, { spoiler: true });
  await page.goto(`/worldcups/${id}`);
  await page.getByRole('link', { name: '티어표 만들기' }).click();
  await expect(page.getByText('스포일러가 있어요.')).toBeVisible();
  await expect(page.locator('.tier-item')).toHaveCount(0);
  await page.getByRole('button', { name: '그래도 보기' }).click();
  await expect(page.locator('.tier-pool .tier-item')).toHaveCount(8);
});
