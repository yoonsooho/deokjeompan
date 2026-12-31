import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { WorldcupDetail } from '@cutlog/contracts';
import { answer, call, cupNames, expect, finishCup, makeCup, modalDelay, password, photoFile, test, uniqueId } from './helpers';

const winnerTitle = '내가 뽑은 1등은';
const nameField = (page: Page, number: number) => page.getByLabel(`${number}번 이름`, { exact: true });
const sizeChoice = (page: Page, size: number) => page.getByRole('radio', { name: `${size}강`, exact: true });
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

async function fillNames(page: Page, names: string[]) {
  for (const [index, name] of names.entries()) await nameField(page, index + 1).fill(name);
}

/** 복사한 글을 body에 적어 두게 한다. */
const watchClipboard = (page: Page) => page.addInitScript(() => {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => { document.body.dataset.copied = text; } } });
});

async function copiedBy(page: Page, button: string) {
  await page.getByRole('button', { name: button }).click();
  await expect(page.getByText('복사했어요!')).toBeVisible();
  return (await page.locator('body').getAttribute('data-copied'))!;
}

test('월드컵을 만들어 보내면 친구가 가입 없이 하고, 결과를 보내 서로 견준다', async ({ browser, baseURL, join }) => {
  test.slow();
  const { page } = await join();
  await page.setViewportSize({ width: 360, height: 740 });
  await watchClipboard(page);
  const title = `<b>든든한</b> ${uniqueId()}`;
  const names = ['<i>프리렌</i>', ...cupNames(8).slice(1)];

  await page.goto('/worldcups');
  await page.getByRole('link', { name: '월드컵 만들기' }).click();
  await expect(sizeChoice(page, 8)).toBeChecked();
  await page.getByLabel('무엇을 뽑을까요?').fill(title);
  await page.getByLabel('사진 여러 장 고르기').setInputFiles([photoFile, photoFile]);
  await expect(page.locator('.cup-slot-picture img')).toHaveCount(2);

  // 사진만 있고 이름이 빠진 칸으로 가서 알려 준다.
  await fillNames(page, names.slice(0, 7));
  await nameField(page, 2).fill('');
  await page.getByRole('button', { name: '만들기', exact: true }).click();
  await expect(page.getByText('2번 이름을 적어 주세요.')).toBeVisible();
  await expect(nameField(page, 2)).toBeFocused();
  await nameField(page, 2).fill(names[1]);
  await nameField(page, 8).fill(names[0]);
  await page.getByRole('button', { name: '만들기', exact: true }).click();
  await expect(page.getByText('1번과 이름이 같아요.')).toBeVisible();
  await nameField(page, 8).fill(names[7]);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: '만들기', exact: true }).click();

  // 적은 그대로 보이고, 사진이 나온다.
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await expect.poll(() => page.locator('.cup-start img.whole').evaluateAll((images) => images.filter((image) => (image as HTMLImageElement).naturalWidth > 1).length)).toBe(2);
  const invitation = await copiedBy(page, '친구에게 보내기');
  expect(invitation).toContain(`[${title}] 하나만 골라 봐요!`);
  const link = invitation.match(/https?:\S+/)![0];
  expect(new URL(link).search).toBe('');

  const context = await browser.newContext({ baseURL, viewport: { width: 360, height: 740 }, reducedMotion: 'reduce' });
  const friend = await context.newPage();
  await watchClipboard(friend);
  await friend.goto(link);
  await expect(friend.locator('meta[property="og:title"]')).toHaveAttribute('content', title);
  await expect(friend.locator('meta[property="og:image"]')).toHaveAttribute('content', /\/og\.png$/);
  await expect(friend.getByRole('link', { name: '고치기' })).toHaveCount(0);
  await friend.getByRole('button', { name: '시작하기' }).click();
  await expect(friend.locator('.cup-side')).toHaveCount(2);
  for (const side of await friend.locator('.cup-side').all()) {
    const box = (await side.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(740);
  }
  const picked = await finishCup(friend, 8, winnerTitle);
  const answer = await copiedBy(friend, '친구에게 결과 보내기');
  expect(answer).toContain(`[${title}] 나는 ${picked}`);
  expect(await overflow(friend)).toBeLessThanOrEqual(0);
  await expect(friend.getByRole('link', { name: '다른 월드컵 보기' })).toBeVisible();
  await expect(friend.getByRole('link', { name: '덕력 테스트 하러 가기' })).toBeVisible();
  await friend.getByRole('button', { name: '다시 하기' }).click();
  await expect(friend.getByRole('status')).toHaveText('8강 1/4');
  await context.close();

  // 만든 사람이 답장을 열면 친구의 1등이 보이고, 자기도 한 뒤 견준다.
  await page.goto(answer.match(/https?:\S+/)![0]);
  await expect(page.locator('.challenge')).toContainText(`친구는 ${picked}`);
  await page.getByRole('button', { name: '시작하기' }).click();
  const mine = await finishCup(page, 8, winnerTitle);
  await expect(page.locator('.challenge-result')).toContainText(mine === picked ? '친구와 생각이 같아요!' : `친구는 ${picked}`);
});

test('16명은 15번 고르고, 두 번 눌러도 한 번만 세며, 키보드로도 고른다', async ({ page, join }) => {
  const id = await makeCup((await join()).token, { names: cupNames(16) });
  await page.goto(`/worldcups/${id}`);
  await page.getByRole('button', { name: '시작하기' }).press('Enter');
  const left = page.locator('.cup-side').first();
  await left.dblclick();
  await expect(page.getByRole('status')).toHaveText('16강 2/8');
  await expect(async () => {
    await left.press('Enter');
    await expect(page.getByRole('status')).toHaveText('16강 3/8', { timeout: 100 });
  }).toPass();
  await page.getByRole('button', { name: '처음부터 다시' }).click();
  await finishCup(page, 16, winnerTitle);
});

test('로그인 전에 만들기를 누르면 로그인하고 돌아온다', async ({ page, join }) => {
  const member = await join();
  await page.goto('/worldcups');
  await expect(page.getByRole('link', { name: '내가 만든 것' })).toHaveCount(0);
  await page.getByRole('link', { name: '월드컵 만들기' }).click();
  await page.getByLabel('아이디').fill(member.username);
  await page.getByLabel('비밀번호').fill(password);
  await page.getByRole('button', { name: '로그인' }).click();
  await expect(page).toHaveURL('/worldcups/new');
  await page.goto('/worldcups?view=mine');
  await expect(page.getByText('아직 만든 월드컵이 없어요.')).toBeVisible();
});

test('화면이 새로 열리거나 로그인이 끊겨도 적던 것과 올린 사진이 남는다', async ({ join }) => {
  const { page, context, username } = await join();
  const title = `이어서 만들기 ${uniqueId()}`;
  await page.goto('/worldcups/new');
  await page.getByLabel('무엇을 뽑을까요?').fill(title);
  await fillNames(page, cupNames(8));
  await page.getByLabel('3번 사진 고르기').setInputFiles(photoFile);
  await expect(page.locator('.cup-slot-picture img')).toHaveCount(1);

  await page.reload();
  await expect(page.getByLabel('무엇을 뽑을까요?')).toHaveValue(title);
  await expect(nameField(page, 8)).toHaveValue(cupNames(8)[7]);
  await expect(page.locator('.cup-slot-picture img')).toHaveCount(1);

  await context.clearCookies();
  await page.getByRole('button', { name: '만들기', exact: true }).click();
  await page.getByRole('link', { name: '로그인하고 이어서 하기' }).click();
  await page.getByLabel('아이디').fill(username);
  await page.getByLabel('비밀번호').fill(password);
  await page.getByRole('button', { name: '로그인' }).click();
  await expect(page).toHaveURL('/worldcups/new');
  await expect(page.getByLabel('무엇을 뽑을까요?')).toHaveValue(title);
  await page.getByRole('button', { name: '만들기', exact: true }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();

  // 다 만들었으면 다음에는 빈 칸으로 시작한다.
  await page.goto('/worldcups/new');
  await expect(page.getByLabel('무엇을 뽑을까요?')).toHaveValue('');
});

test('올리는 중에는 만들 수 없고, 실패한 사진은 그 칸만 다시 올린다', async ({ join }) => {
  const { page } = await join();
  await page.goto('/worldcups/new');
  await page.getByLabel('무엇을 뽑을까요?').fill(`사진 실패 ${uniqueId()}`);
  await fillNames(page, cupNames(8));

  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  let count = 0;
  await page.route('**/worldcup-photos', async (route) => {
    const first = ++count === 1;
    await held;
    return first ? route.fulfill({ status: 507, json: { message: '사진 자리가 없어요.' } }) : route.continue();
  });
  await page.getByLabel('사진 여러 장 고르기').setInputFiles([photoFile, photoFile]);
  await expect(page.getByRole('button', { name: '사진 2장을 올리는 중이에요' })).toBeDisabled();
  await expect.poll(() => count).toBe(1);
  release();
  await expect(page.getByText('사진 자리가 없어요.')).toBeVisible();
  await expect(page.locator('.cup-slot-picture img')).toHaveCount(1);
  await page.getByRole('button', { name: '만들기', exact: true }).click();
  await expect(page.getByRole('button', { name: '1번 사진 다시 올리기' })).toBeFocused();
  await page.getByRole('button', { name: '1번 사진 다시 올리기' }).click();
  await expect(page.locator('.cup-slot-picture img')).toHaveCount(2);

  await page.getByLabel('3번 사진 고르기').setInputFiles({ name: 'photo.heic', mimeType: 'image/heic', buffer: Buffer.from('not a photo') });
  await expect(page.getByText('이 사진은 열 수 없어요. 화면을 캡처해서 올려 보세요.')).toBeVisible();
  await page.getByRole('button', { name: '3번 사진 빼기' }).click();
  await page.getByRole('button', { name: '만들기', exact: true }).click();
  await expect(page).toHaveURL(/\/worldcups\/(?!new)[\w-]+$/);
});

test('16명에서 8명으로 줄일 때 뒤 칸에 내용이 있으면 먼저 묻는다', async ({ join }) => {
  const { page } = await join();
  await page.goto('/worldcups/new');
  await sizeChoice(page, 16).click();
  await nameField(page, 16).fill('마지막 후보');
  await sizeChoice(page, 8).click();
  // 창 밖을 눌러도 취소다.
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.waitForTimeout(modalDelay);
  await page.mouse.click(3, 3);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(nameField(page, 16)).toHaveValue('마지막 후보');
  await expect(sizeChoice(page, 16)).toBeChecked();
  await sizeChoice(page, 8).click();
  await answer(page, '지우기');
  await expect(nameField(page, 16)).toHaveCount(0);
  // 빈 칸만 없어질 때는 묻지 않는다.
  await sizeChoice(page, 16).click();
  await expect(nameField(page, 16)).toBeVisible();
  await sizeChoice(page, 8).click();
  await expect(nameField(page, 16)).toHaveCount(0);
});

test('이름을 고쳐도 전에 보낸 결과 링크가 되고, 지우면 없다고 안내한다', async ({ page: guest, join }) => {
  const [{ page, token }, other] = [await join(), await join()];
  const id = await makeCup(token, { photos: 1 });
  const { candidates } = await call('GET', `/worldcups/${id}`) as WorldcupDetail;
  const link = `/worldcups/${id}?pick=${candidates[0].id}`;

  await page.goto(`/worldcups/${id}`);
  await page.getByRole('link', { name: '고치기' }).click();
  const renamed = `새이름 ${uniqueId()}`;
  await nameField(page, 1).fill(renamed);
  await page.getByRole('button', { name: '고치기', exact: true }).click();
  await expect(page).toHaveURL(`/worldcups/${id}`);
  await guest.goto(link);
  await expect(guest.locator('.challenge')).toContainText(renamed);
  await expect(guest.locator('.cup-start img')).toHaveCount(1);
  await guest.goto(`/worldcups/${id}?pick=%3Cb%3E`);
  await expect(guest.getByRole('button', { name: '시작하기' })).toBeVisible();
  await expect(guest.locator('.challenge')).toHaveCount(0);

  // 남은 고치거나 지울 수 없다.
  await other.page.goto(`/worldcups/${id}/edit`);
  await expect(other.page).toHaveURL(`/worldcups/${id}`);
  await expect(other.page.getByRole('button', { name: '신고' })).toBeVisible();
  await expect(other.page.getByRole('button', { name: '지우기' })).toHaveCount(0);

  await page.getByRole('button', { name: '지우기' }).click();
  await answer(page, '지우기');
  await expect(page).toHaveURL('/worldcups?view=mine');
  expect((await guest.goto(link))?.status()).toBe(404);
  await expect(guest.getByRole('heading', { name: '지워졌거나 없는 월드컵이에요.' })).toBeVisible();
  await expect(guest.getByRole('link', { name: '월드컵 목록 보기' })).toBeVisible();
  // API의 다른 주소와 이름이 겹쳐도 없는 월드컵으로 안내한다.
  expect((await page.goto('/worldcups/mine'))?.status()).toBe(404);
});

test('신고가 쌓여도 그대로 보이고, 관리자가 가리고 다시 보이게 한다', async ({ page: guest, join }) => {
  test.slow();
  const [owner, reader, admin] = [await join(), await join(), await join('e2e_admin')];
  const title = `가리기 테스트 ${uniqueId()}`;
  const id = await makeCup(owner.token, { title, photos: 1 });
  const path = `/worldcups/${id}`;
  const { candidates } = await call('GET', path) as WorldcupDetail;
  const photo = `/worldcup-photos/${candidates[0].photoId}`;

  await reader.page.goto(path);
  const tools = reader.page.locator('.cup-tools');
  await tools.getByRole('button', { name: '신고' }).click();
  await tools.getByLabel('신고 이유').selectOption('음란·불쾌한 내용');
  await tools.getByRole('button', { name: '신고하기' }).click();
  await expect(reader.page.getByText('신고했어요. 관리자가 확인할게요.')).toBeVisible();
  for (let count = 0; count < 2; count++) await call('POST', '/reports', (await join()).token, { kind: 'worldcups', id, reason: '기타' });
  await guest.goto(path);
  await expect(guest.getByRole('button', { name: '시작하기' })).toBeVisible();
  expect((await guest.request.get(photo)).headers()['content-type']).toBe('image/webp');
  // Next.js의 그림 줄이기를 거치면 서버에 따로 저장돼서, 가리거나 지운 뒤에도 남에게 보인다.
  expect((await guest.request.get(`/_next/image?url=${encodeURIComponent(photo)}&w=640&q=75`)).status()).toBe(400);

  await admin.page.goto('/admin?view=reports');
  const row = admin.page.locator('.report-row', { hasText: title });
  await expect(row).toContainText('신고 3번');
  await expect(row).toContainText('음란·불쾌한 내용');
  await expect(row).toContainText(candidates[7].name);
  await expect(row.getByRole('link', { name: '월드컵 보기' })).toHaveAttribute('href', path);
  await expect(row.getByRole('button', { name: '신고 닫기' })).toBeVisible();
  await row.getByRole('button', { name: '가리기' }).click();
  await expect(row.getByText('가려짐')).toBeVisible();
  await expect(row.getByRole('button', { name: '신고 닫기' })).toHaveCount(0);
  await expect(row.getByRole('button', { name: '내용 지우기' })).toBeVisible();

  // 남에게는 주제도 사진도 보이지 않는다.
  await guest.goto(path);
  await expect(guest.getByRole('heading', { name: '관리자가 확인하고 가린 월드컵이에요.' })).toBeVisible();
  expect(await guest.content()).not.toContain(title);
  await guest.goto(`${path}/tier`);
  await expect(guest.getByRole('heading', { name: '관리자가 확인하고 가린 월드컵이에요.' })).toBeVisible();
  expect(await guest.content()).not.toContain(title);
  expect((await guest.request.get(photo)).status()).toBe(404);
  // 만든 사람은 보고 지울 수 있지만 고칠 수 없다. 사진은 기기에 기억시키지 않는다.
  await owner.page.goto(path);
  await expect(owner.page.getByRole('heading', { name: title })).toBeVisible();
  await expect(owner.page.getByText('관리자가 확인하고 가린 월드컵이에요.')).toBeVisible();
  await expect(owner.page.getByRole('button', { name: '지우기' })).toBeVisible();
  await expect(owner.page.getByRole('link', { name: '고치기' })).toHaveCount(0);
  await owner.page.goto(`${path}/tier`);
  await expect(owner.page.getByText('그림으로 만들거나 친구에게 보낼 수 없어요.')).toBeVisible();
  await expect(owner.page.getByRole('button', { name: /티어표 그림 만들기|친구에게 보내기/ })).toHaveCount(0);
  expect((await owner.context.request.get(photo)).headers()['cache-control']).toContain('no-store');
  await owner.page.goto('/worldcups?view=mine');
  await expect(owner.page.locator('.cup-row', { hasText: title })).toContainText('가려짐');

  await row.getByRole('button', { name: '다시 보이기' }).click();
  await expect(row).toHaveCount(0);
  await guest.goto(path);
  await expect(guest.getByRole('heading', { name: title })).toBeVisible();

  // 신고 없이 가린 것도 목록에 남고, 내용을 지울 수 있다.
  await call('PUT', `/admin/worldcups/${id}/hidden`, admin.token, { hidden: true });
  await admin.page.reload();
  await expect(row).toContainText('남아 있는 신고는 없어요');
  await row.getByRole('button', { name: '내용 지우기' }).click();
  await answer(admin.page, '지우기');
  await expect(row).toHaveCount(0);
  expect((await guest.goto(path))?.status()).toBe(404);

  await admin.page.goto('/admin?view=backup');
  await expect(admin.page.getByText(/^80\.0MB 중 \d+\.\dMB를 썼어요\.$/)).toBeVisible();
});

test('목록에는 덕점판 월드컵이 늘 있고, 스포일러가 있으면 사진을 가린다', async ({ page: guest, join }) => {
  const { page, token, nickname } = await join();
  const [open, secret] = [`사진 있는 ${uniqueId()}`, `스포일러 ${uniqueId()}`];
  await makeCup(token, { title: open, photos: 1 });
  const id = await makeCup(token, { title: secret, spoiler: true, photos: 1 });
  await guest.goto('/worldcups');
  await expect(guest.locator('.cup-rows > li').first()).toContainText('덕점판이 만든 월드컵');

  await page.goto('/worldcups?view=mine');
  await expect(page.locator('.cup-row')).toHaveCount(2);
  const card = page.locator('.cup-row', { hasText: open });
  await expect(card).toContainText('8강');
  await expect(card).toContainText(nickname);
  await expect(card.locator('img')).toHaveCount(1);
  await expect(page.locator('.cup-row', { hasText: secret }).locator('img')).toHaveCount(0);
  await expect(page.locator('.cup-row', { hasText: secret })).toContainText('스포일러가 있어서 사진을 가렸어요');
  await guest.goto(`/worldcups/${id}`);
  await expect(guest.getByText('스포일러가 있어요.')).toBeVisible();
  await expect(guest.locator('.cup-start img')).toHaveCount(0);
});

test('사진이 늦거나 실패해도 이름 첫 글자로 할 수 있다', async ({ page, join }) => {
  const id = await makeCup((await join()).token, { photos: 8 });
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/worldcup-photos/*', async (route) => { await held; await route.abort(); });
  // 사진이 오지 않으면 load가 끝나지 않으므로, 화면이 준비될 때까지 눌러 본다.
  await page.goto(`/worldcups/${id}`, { waitUntil: 'domcontentloaded' });
  await expect(async () => {
    await page.getByRole('button', { name: '시작하기' }).click({ timeout: 500 });
    await expect(page.locator('.cup-side')).toHaveCount(2, { timeout: 300 });
  }).toPass();
  await expect(page.locator('.cup-image img')).toHaveCount(2);
  await expect(page.locator('.cup-image').first()).toHaveText(/^.$/);
  release();
  await expect(page.locator('.cup-image img')).toHaveCount(0);
  await finishCup(page, 8, winnerTitle);
});

test('사진 올리기는 우리 화면에서 로그인한 회원이 보낸 1MB까지만 받는다', async ({ request, baseURL, join }) => {
  const { token } = await join();
  const cookie = `cutlog_session=${token}`;
  const post = (headers: Record<string, string>, data = readFileSync(photoFile)) =>
    request.post('/worldcup-photos', { data, headers: { 'content-type': 'image/jpeg', ...headers } });
  expect((await post({ cookie })).status()).toBe(403);
  expect((await post({ cookie, origin: 'https://evil.example' })).status()).toBe(403);
  expect((await post({ origin: baseURL! })).status()).toBe(401);
  expect((await post({ cookie, origin: baseURL! }, Buffer.alloc(1024 * 1024 + 1))).status()).toBe(413);
  expect((await post({ cookie, origin: baseURL! }, Buffer.from('사진이 아니에요'))).status()).toBe(400);

  // 아직 월드컵에 붙지 않은 사진은 올린 사람만 보고, 기기에 기억시키지 않는다.
  const uploaded = await post({ cookie, origin: baseURL! });
  expect(uploaded.status()).toBe(201);
  const photo = `/worldcup-photos/${(await uploaded.json()).id}`;
  expect((await request.get(photo)).status()).toBe(404);
  const mine = await request.get(photo, { headers: { cookie } });
  expect(mine.status()).toBe(200);
  expect(mine.headers()['cache-control']).toContain('no-store');
});

test('올린 사진을 누르면 크게 보고, 닫아도 적던 것이 그대로다', async ({ join }) => {
  const { page } = await join();
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/worldcups/new');
  await nameField(page, 1).fill('프리렌');
  const picture = page.getByRole('button', { name: '1번 사진 크게 보기' });
  await expect(picture).toHaveCount(0);
  await page.getByLabel('사진 여러 장 고르기').setInputFiles(photoFile);
  await picture.click();
  const zoom = page.getByRole('dialog', { name: '프리렌 크게 보기' });
  const photo = zoom.getByRole('img', { name: '프리렌 사진' });
  await expect(photo).toBeVisible();
  await expect.poll(async () => (await photo.boundingBox())!.width).toBeGreaterThan(240);
  const box = (await zoom.boundingBox())!;
  expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= 360 && box.y + box.height <= 740).toBe(true);
  await page.keyboard.press('Escape');
  await expect(zoom).toHaveCount(0);
  await picture.click();
  await page.waitForTimeout(modalDelay);
  await page.mouse.click(3, 3);
  await expect(zoom).toHaveCount(0);
  await picture.click();
  await page.waitForTimeout(modalDelay);
  await zoom.getByRole('button', { name: '닫기' }).click();
  await expect(zoom).toHaveCount(0);
  await expect(nameField(page, 1)).toHaveValue('프리렌');
  await expect(page).toHaveURL('/worldcups/new');
});

test('다 못 채우면 부전승을 알리고 만들고, 고칠 때 빈 칸이 이어진다', async ({ page: friend, join }) => {
  const { page } = await join();
  await page.setViewportSize({ width: 360, height: 740 });
  const title = `부전승 ${uniqueId()}`;
  await page.goto('/worldcups/new');
  await expect(page.getByText('아직 적은 후보가 없어요.')).toBeVisible();
  await page.getByLabel('무엇을 뽑을까요?').fill(title);
  await sizeChoice(page, 4).click();
  await sizeChoice(page, 8).click();
  await fillNames(page, cupNames(2));
  const make = page.getByRole('button', { name: '만들기', exact: true });
  await make.click();
  await expect(page.getByText('후보를 3개 이상 적어 주세요.')).toBeVisible();
  await expect(nameField(page, 3)).toBeFocused();

  // 가운데를 비워도 된다.
  for (const at of [4, 5, 6]) await nameField(page, at).fill(cupNames(8)[at]);
  await expect(page.getByText('지금 5개를 적었어요.')).toBeVisible();
  // 두 번 눌러도 창이 바로 닫히지 않는다.
  await make.dblclick();
  await expect(page.getByRole('dialog')).toContainText('부전승을 넣어 만들까요?');
  await expect(page.getByRole('dialog')).toContainText('후보가 5개라 8강을 다 채우지 못했어요.');
  await answer(page, '더 채우기');
  await expect(nameField(page, 3)).toBeFocused();
  await expect(nameField(page, 6)).toHaveValue(cupNames(8)[6]);
  await make.click();
  await answer(page, '이대로 만들기');
  await expect(page.getByText('8강 · 4번 골라요')).toBeVisible();

  await friend.goto(page.url());
  await friend.getByRole('button', { name: '시작하기' }).click();
  await expect(friend.getByText('후보 하나는 부전승이라 4강에서 나와요.')).toBeVisible();
  await finishCup(friend, 5, winnerTitle);
  await friend.goto('/worldcups');
  await expect(friend.locator('.cup-row', { hasText: title })).toContainText('8강 · 후보 5개');

  // 이름만 고치면 묻지 않고, 후보를 비우면 표가 사라진다고 알린다.
  const edit = `${page.url()}/edit`;
  await page.goto(edit);
  await expect(sizeChoice(page, 8)).toBeChecked();
  await expect(nameField(page, 6)).toHaveValue('');
  await nameField(page, 1).fill('고친이름');
  const save = page.getByRole('button', { name: '고치기', exact: true });
  await save.click();
  await expect(page).not.toHaveURL(edit);
  await page.goto(edit);
  await nameField(page, 1).fill('');
  await save.click();
  await expect(page.getByRole('dialog')).toContainText('후보 1개를 뺄까요?');
  await answer(page, '이대로 고치기');
  await expect(page.getByText('4강 · 3번 골라요')).toBeVisible();
});

test('128강도 만들고, 사진은 나눠 넣으라고 알려 준다', async ({ join }) => {
  const { page, token } = await join();
  await page.goto('/worldcups/new');
  await sizeChoice(page, 128).click();
  await expect(page.getByText('사진은 하루에 100장까지 올릴 수 있어요.')).toBeVisible();
  await expect(nameField(page, 128)).toBeVisible();
  const id = await makeCup(token, { names: cupNames(128) });
  await page.goto(`/worldcups/${id}`);
  await expect(page.getByText('128강 · 127번 골라요')).toBeVisible();
  await page.getByRole('button', { name: '시작하기' }).click();
  await expect(page.getByRole('status')).toHaveText('128강 1/64');
});
