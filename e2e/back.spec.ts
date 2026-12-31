import type { Page } from '@playwright/test';
import { answer, expect, password, test, uniqueId, writePost } from './helpers';

const back = (page: Page) => page.getByRole('link', { name: '뒤로 가기' });

for (const old of [false, true]) {
  test(`뒤로 가기는 앞서 본 화면으로 간다${old ? ' (옛 브라우저)' : ''}`, async ({ page }) => {
    // 옛 브라우저에는 지나온 화면을 알려 주는 기능이 없다.
    if (old) await page.addInitScript(() => { delete (window as { navigation?: unknown }).navigation; delete (Window.prototype as { navigation?: unknown }).navigation; });
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    expect(await page.evaluate(() => 'navigation' in window)).toBe(!old);
    await expect(back(page)).toHaveCount(0);
    await page.getByRole('link', { name: '전체 회차' }).click();
    await expect(page).toHaveURL('/episodes');
    await page.getByRole('link', { name: '게시판', exact: true }).click();
    await expect(page).toHaveURL('/board');
    await back(page).click();
    await expect(page).toHaveURL('/episodes');
    await back(page).click();
    await expect(page).toHaveURL('/');
  });

  test(`친구가 보낸 링크로 바로 들어오면 목록으로 간다${old ? ' (옛 브라우저)' : ''}`, async ({ page }) => {
    if (old) await page.addInitScript(() => { delete (window as { navigation?: unknown }).navigation; delete (Window.prototype as { navigation?: unknown }).navigation; });
    await page.goto('/tiers/duck-mascots');
    await back(page).click();
    await expect(page).toHaveURL('/tiers');
  });
}

test('글을 쓰거나 고치거나 지운 뒤 뒤로 가도 끝난 화면이 다시 나오지 않는다', async ({ join }) => {
  const { page } = await join();
  await page.goto('/board');
  await page.getByRole('link', { name: '글쓰기' }).click();
  await expect(page).toHaveURL('/board/write');
  const title = `뒤로 ${uniqueId()}`;
  await page.getByLabel('제목').fill(title);
  await page.getByLabel('내용').fill('내용이에요');
  await page.getByRole('button', { name: '글 올리기' }).click();
  await expect(page).toHaveURL(/\/board\/posts\//);
  const post = page.url();
  await page.getByRole('link', { name: '수정', exact: true }).click();
  await expect(page).toHaveURL(`${post}/edit`);
  await page.getByLabel('내용').fill('고쳤어요');
  await page.getByRole('button', { name: '수정하기' }).click();
  await expect(page).toHaveURL(post);
  await back(page).click();
  await expect(page).toHaveURL('/board');
});

test('지운 글과 끝난 로그인 화면으로 돌아가지 않는다', async ({ join, page: guest }) => {
  const { page, token, username } = await join();
  const title = `지울 글 ${uniqueId()}`;
  await writePost(token, title);
  await page.goto('/episodes');
  await page.getByRole('link', { name: '게시판', exact: true }).click();
  await page.getByRole('link', { name: title }).click();
  await page.getByRole('button', { name: '글 삭제' }).click();
  await answer(page, '삭제하기');
  await expect(page).toHaveURL('/board?type=posts');
  await back(page).click();
  await expect(page).toHaveURL('/board');

  await guest.goto('/episodes');
  await guest.getByRole('link', { name: '로그인', exact: true }).click();
  await guest.getByLabel('아이디').fill(username);
  await guest.getByLabel('비밀번호').fill(password);
  await guest.getByRole('button', { name: '로그인' }).click();
  await expect(guest).toHaveURL('/me');
  await back(guest).click();
  await expect(guest).toHaveURL('/episodes');
});
