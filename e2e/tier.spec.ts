import type { Page } from '@playwright/test';
import type { TierDetail } from '@cutlog/contracts';
import { tierLink } from '../apps/web/lib/tier';
import { answer, call, expect, makeTier, modalDelay, password, photoFile, test, uniqueId } from './helpers';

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
  await page.goto('/quiz');
  const tabs = page.getByRole('navigation', { name: '덕력 테스트' }).getByRole('link');
  await expect(tabs).toHaveCount(4);
  for (const tab of await tabs.all()) {
    const box = (await tab.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(360);
  }
  await tabs.filter({ hasText: '티어표' }).click();
  await expect(page.locator('.cup-rows > li').first()).toContainText('덕점판이 만든 티어표');
  await page.getByRole('link', { name: '애니 최강자 티어표' }).click();
  await expect(page).toHaveURL('/tiers/strongest');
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
  await friend.getByRole('button', { name: '나도 해 보기' }).click();
  await expect(row(friend, 0)).toContainText('인생작 <b>');
  await expect(pool(friend)).toContainText('아직 안 넣었어요 (16)');
  await context.close();

  await page.getByRole('button', { name: '처음부터 다시' }).click();
  await answer(page, '모두 빼기');
  await expect(pool(page)).toContainText('아직 안 넣었어요 (16)');
});

test('컴퓨터에서는 끌거나 키보드로도 넣는다', async ({ page }) => {
  await page.goto('/tiers/strongest');
  await expect(page.getByText('마우스로 끌어다 놓아도 돼요.')).toBeVisible();
  // 안 넣은 것 칸은 화면에 붙어 있지 않고 표 아래에 있어서, 화면을 내려도 표를 가리지 않는다.
  await page.setViewportSize({ width: 1280, height: 600 });
  const table = (await page.locator('.tier-rows').boundingBox())!;
  expect((await pool(page).boundingBox())!.y).toBeGreaterThanOrEqual(table.y + table.height);
  await page.setViewportSize({ width: 1280, height: 900 });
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

const friendLink = (names: string[]) => tierLink('strongest', names.map((name, color) => ({ name, color, items: color ? [] : ['naruto'] })));
const nameField = (page: Page, number: number) => page.getByLabel(`${number}번 이름`, { exact: true });

test('월드컵 없이 사진만 골라 티어표를 만들고, 고치고, 지운다', async ({ page: guest, join }) => {
  test.slow();
  const member = await join();
  const { page } = member;
  await page.setViewportSize({ width: 360, height: 740 });
  const title = `<b>사진</b> 티어표 ${uniqueId()}`;
  await page.goto('/tiers');
  await page.getByRole('link', { name: '새 티어표 만들기' }).click();
  await page.getByRole('button', { name: '만들기', exact: true }).click();
  await expect(page.getByText('주제를 2~40자로 적어 주세요.')).toBeVisible();
  await page.getByLabel('무엇을 줄 세울까요?').fill(title);
  await page.getByRole('button', { name: '만들기', exact: true }).click();
  await expect(page.getByText('3개 이상 넣어 주세요.')).toBeVisible();
  await expect(nameField(page, 1)).toBeFocused();

  // 칸은 8개인데 사진을 10장 고르면 10칸이 된다.
  await page.getByLabel('사진 여러 장 고르기').setInputFiles(Array(10).fill(photoFile));
  await expect(page.locator('.cup-slot-picture img')).toHaveCount(10);
  await expect(page.locator('.cup-slots > li')).toHaveCount(10);
  await nameField(page, 1).fill('첫째');
  await nameField(page, 3).fill('첫째');
  await page.getByRole('button', { name: '만들기', exact: true }).click();
  await expect(page.getByText('1번과 이름이 같아요.')).toBeVisible();
  await nameField(page, 3).fill('셋째');
  await page.getByRole('button', { name: '2번 칸 빼기' }).click();
  await expect(nameField(page, 2)).toHaveValue('셋째');

  // 화면이 새로 열려도 이어서 한다.
  await page.reload();
  await expect(page.getByText('적던 내용을 이어서 보여 주고 있어요.')).toBeVisible();
  await expect(page.locator('.cup-slot-picture img')).toHaveCount(9);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.getByRole('button', { name: '만들기', exact: true }).click();

  // 만들자마자 넣을 수 있고, 이름 없는 것은 번호로 부른다.
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  await expect(page.getByText(`${member.nickname}님이 만들었어요`)).toBeVisible();
  await expect(pool(page)).toContainText('아직 안 넣었어요 (9)');
  await page.getByRole('button', { name: '3번', exact: true }).click();
  await expect(page.getByText('3번을 어디에 넣을까요?')).toBeVisible();
  await page.getByRole('group', { name: '넣을 줄 고르기' }).getByRole('button', { name: 'S', exact: true }).click();
  await expect(row(page, 0).locator('.tier-item')).toHaveCount(1);
  await expect(page.getByText('내가 넣은 것은 저장되지 않아요.')).toBeVisible();
  await page.getByRole('button', { name: '티어표 그림 만들기' }).click();
  await expect(page.getByText('티어표가 완성됐어요!')).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(modalDelay);
  await answer(page, '닫기');
  const url = page.url();

  await guest.goto(url);
  await expect(guest.locator('meta[property="og:title"]')).toHaveAttribute('content', title);
  await expect(guest.locator('meta[property="og:image"]')).toHaveAttribute('content', /\/og\.png$/);
  await expect(guest.getByRole('link', { name: '고치기' })).toHaveCount(0);
  await expect(guest.getByRole('link', { name: '로그인하고 신고하기' })).toBeVisible();

  await page.getByRole('link', { name: '고치기' }).click();
  await page.getByRole('button', { name: '1번 칸 빼기' }).click();
  await page.getByRole('button', { name: '칸 더하기' }).click();
  await expect(nameField(page, 9)).toBeFocused();
  await nameField(page, 9).fill('새로 넣은 것');
  await page.getByRole('button', { name: '고치기', exact: true }).click();
  await expect(page).toHaveURL(url);
  // 남은 것은 넣어 둔 줄에 그대로 있다.
  await expect(row(page, 0).locator('.tier-item')).toHaveCount(1);
  await expect(pool(page)).toContainText('새로 넣은 것');
  await expect(pool(page)).not.toContainText('첫째');

  await page.getByRole('button', { name: '지우기' }).click();
  await answer(page, '지우기');
  await expect(page).toHaveURL('/tiers?view=mine');
  await expect(page.getByText('아직 만든 티어표가 없어요.')).toBeVisible();
  expect((await guest.goto(url))?.status()).toBe(404);
  await expect(guest.getByRole('heading', { name: '지워졌거나 없는 티어표예요.' })).toBeVisible();
});

test('올리는 중에 칸을 빼도 사진이 제 칸에 들어가고, 로그인이 끊겨도 이어서 만든다', async ({ join }) => {
  const { page, context, username } = await join();
  const title = `이어서 ${uniqueId()}`;
  await page.goto('/tiers/new');
  await page.getByLabel('무엇을 줄 세울까요?').fill(title);
  for (const [index, name] of ['가', '나', '다', '라'].entries()) await nameField(page, index + 1).fill(name);
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/worldcup-photos', async (route) => { await held; await route.continue(); });
  await page.getByLabel('3번 사진 고르기').setInputFiles(photoFile);
  await expect(page.getByRole('button', { name: '사진 1장을 올리는 중이에요' })).toBeDisabled();
  await page.getByRole('button', { name: '1번 칸 빼기' }).click();
  release();
  const slot = page.locator('.cup-slots > li').nth(1);
  await expect(slot.locator('img')).toHaveCount(1);
  await expect(nameField(page, 2)).toHaveValue('다');
  await expect(page.locator('.cup-slot-picture img')).toHaveCount(1);

  await context.clearCookies();
  await page.getByRole('button', { name: '만들기', exact: true }).click();
  await page.getByRole('link', { name: '로그인하고 이어서 하기' }).click();
  await page.getByLabel('아이디').fill(username);
  await page.getByLabel('비밀번호').fill(password);
  await page.getByRole('button', { name: '로그인' }).click();
  await expect(page).toHaveURL('/tiers/new');
  await expect(page.getByLabel('무엇을 줄 세울까요?')).toHaveValue(title);
  await page.getByRole('button', { name: '만들기', exact: true }).click();
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
});

test('스포일러는 먼저 묻고, 월드컵에는 티어표가 섞이지 않는다', async ({ page, join }) => {
  const { token, page: owner } = await join();
  const title = `비밀 ${uniqueId()}`;
  const id = await makeTier(token, { title, spoiler: true, photos: 1 });
  await page.goto(`/tiers/${id}`);
  await expect(page.getByText('스포일러가 있어요.')).toBeVisible();
  await expect(page.locator('.tier-item')).toHaveCount(0);
  await page.getByRole('button', { name: '그래도 보기' }).click();
  await expect(page.locator('.tier-pool .tier-item')).toHaveCount(4);
  await owner.goto('/tiers?view=mine');
  const card = owner.locator('.cup-row', { hasText: title });
  await expect(card).toContainText('스포일러가 있어서 사진을 가렸어요');
  await expect(card).toContainText('4개');
  await owner.goto('/worldcups?view=mine');
  await expect(owner.getByText('아직 만든 월드컵이 없어요.')).toBeVisible();
  expect((await page.goto(`/worldcups/${id}`))?.status()).toBe(404);
  await page.goto('/quiz/worldcup');
  await expect(page.getByRole('link', { name: '티어표 만들기' })).toHaveCount(0);
});

test('신고된 티어표를 관리자가 가리면 만든 사람과 관리자만 본다', async ({ page: guest, join }) => {
  const [owner, reader, admin] = [await join(), await join(), await join('e2e_admin')];
  const title = `신고할 것 ${uniqueId()}`;
  const id = await makeTier(owner.token, { title, names: ['가', '나', ''], photos: 3 });
  const { items } = await call('GET', `/tiers/${id}`) as TierDetail;
  const path = `/tiers/${id}`;
  await reader.page.goto(path);
  await reader.page.getByRole('button', { name: '신고', exact: true }).click();
  await reader.page.getByRole('button', { name: '신고하기' }).click();
  await expect(reader.page.getByText('신고했어요. 관리자가 확인할게요.')).toBeVisible();

  await admin.page.goto('/admin?view=reports');
  const report = admin.page.locator('.report-row', { hasText: title });
  await expect(report).toContainText('이름 없는 사진 1장');
  await expect(report.getByRole('link', { name: '티어표 보기' })).toHaveAttribute('href', path);
  await report.getByRole('button', { name: '가리기' }).click();
  await expect(report.getByText('가려짐')).toBeVisible();

  await guest.goto(path);
  await expect(guest.getByRole('heading', { name: '관리자가 확인하고 가린 티어표예요.' })).toBeVisible();
  expect(await guest.content()).not.toContain(title);
  expect((await guest.request.get(`/worldcup-photos/${items[0].photoId}`)).status()).toBe(404);
  await owner.page.goto(path);
  await expect(owner.page.getByText('그림으로 만들거나 친구에게 보낼 수 없어요.')).toBeVisible();
  await expect(owner.page.getByRole('button', { name: /티어표 그림 만들기|친구에게 보내기/ })).toHaveCount(0);
  await expect(owner.page.getByRole('link', { name: '고치기' })).toHaveCount(0);
  await expect(owner.page.getByRole('button', { name: '지우기' })).toBeVisible();

  await report.getByRole('button', { name: '다시 보이기' }).click();
  await expect(report).toHaveCount(0);
  await guest.goto(path);
  await expect(guest.getByRole('heading', { name: title, exact: true })).toBeVisible();
});

test('먼저 구경한 탭에서도 친구가 보낸 줄로 시작하고, 넣어 둔 것이 있으면 지우지 않는다', async ({ page }) => {
  await page.goto('/tiers/strongest');
  await expect(row(page, 4)).toBeVisible();
  await page.goto(friendLink(['인생작', '별로']));
  await page.getByRole('button', { name: '나도 해 보기' }).click();
  await expect(page.locator('.tier-rows').last().locator('.tier-row')).toHaveCount(2);
  await expect(row(page, 0)).toContainText('인생작');
  await put(page, '나루토', '인생작');
  await page.goto(friendLink(['최고', '보통', '최악']));
  await page.getByRole('button', { name: '나도 해 보기' }).click();
  await expect(row(page, 0)).toContainText('나루토');
  await expect(page.getByText('전에 넣던 것을 이어서 보여 줘요.')).toBeVisible();
});

test('빠르게 두 번 눌러도 한 번만 넣고, 한 칸만 뺀다', async ({ page: guest, join }) => {
  await guest.setViewportSize({ width: 360, height: 740 });
  await guest.goto('/tiers/strongest');
  await guest.getByRole('button', { name: '나루토', exact: true }).click();
  const picker = guest.getByRole('group', { name: '넣을 줄 고르기' });
  const spot = (await picker.getByRole('button', { name: 'S', exact: true }).boundingBox())!;
  // 창이 닫힌 뒤 그 자리에 다른 것이 오도록 맞춘다.
  await guest.locator('.tier-pool .tier-item').nth(4).evaluate((item, y) => scrollBy(0, item.getBoundingClientRect().top - y + 10), spot.y);
  await guest.mouse.dblclick(spot.x + 20, spot.y + 20);
  await expect(row(guest, 0)).toContainText('나루토');
  await expect(picker).toHaveCount(0);

  const { page } = await join();
  await page.goto('/tiers/new');
  for (const number of [1, 2, 3, 4]) await nameField(page, number).fill(`n${number}`);
  await page.getByRole('button', { name: '2번 칸 빼기' }).dblclick();
  await expect(page.locator('.cup-slots > li')).toHaveCount(7);
  await expect(nameField(page, 2)).toHaveValue('n3');
});

test('인터넷이 끊겨도 적던 화면이 그대로 있고 안내가 나온다', async ({ join }) => {
  const { page, context, token } = await join();
  const id = await makeTier(token);
  await page.goto('/tiers/new');
  await page.getByLabel('무엇을 줄 세울까요?').fill('끊겨도 남는 주제');
  for (const number of [1, 2, 3]) await nameField(page, number).fill(`n${number}`);
  await context.setOffline(true);
  await page.getByRole('button', { name: '만들기', exact: true }).click();
  await expect(page.getByText('인터넷 연결을 확인하고 다시 해 주세요.')).toBeVisible();
  await expect(page.getByLabel('무엇을 줄 세울까요?')).toHaveValue('끊겨도 남는 주제');
  await context.setOffline(false);
  await page.goto(`/tiers/${id}`);
  await context.setOffline(true);
  await page.getByRole('button', { name: '지우기' }).click();
  await answer(page, '지우기');
  await expect(page.getByRole('dialog')).toContainText('인터넷 연결을 확인하고 다시 해 주세요.');
  await expect(page.locator('.tier-pool')).toBeVisible();
  await context.setOffline(false);
});
