import { answer, confirmEmail, expect, password, solveQuiz, test, uniqueId } from './helpers';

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

test('첫 화면에서 바로 풀고, 도전장을 받은 친구와 점수를 견준다', async ({ browser, page, baseURL }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => { document.body.dataset.copied = text; } } });
  });
  await page.goto('/');
  await page.locator('#tests').getByRole('link', { name: '장송의 프리렌' }).click();
  await expect(page).toHaveURL('/anime/frieren/quiz');
  await expect(page.getByText('이길 수 있어요?')).toHaveCount(0);
  await solveQuiz(page, 'frieren', 3);
  await expect(page.getByText('5문제 중 3개를 맞혔어요.')).toBeVisible();
  await page.getByRole('button', { name: '친구에게 도전장 보내기' }).click();
  await expect(page.getByText('복사했어요!')).toBeVisible();
  await expect(page.getByRole('button', { name: '앱으로 보내기' })).toHaveCount(0);
  const link = (await page.locator('body').getAttribute('data-copied'))!.match(/https?:\S+/)![0];
  expect(link).toBe(`${baseURL}/anime/frieren/quiz?score=3`);

  const context = await browser.newContext({ baseURL, viewport: { width: 360, height: 740 }, reducedMotion: 'reduce' });
  const friend = await context.newPage();
  await friend.goto(link);
  await expect(friend.locator('meta[property="og:title"]')).toHaveAttribute('content', '친구는 5문제 중 3개 맞혔어요. 이길 수 있어요?');
  await expect(friend.locator('.challenge')).toContainText('친구는 5문제 중 3개 맞혔어요.');
  expect(await friend.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await solveQuiz(friend, 'frieren', 5);
  await expect(friend.getByText('친구를 2개 차이로 이겼어요!')).toBeVisible();
  // 가입하러 가도 도전은 이어진다.
  await expect(friend.getByRole('link', { name: '가입하고 뱃지 받기' })).toHaveAttribute('href', /score%3D3/);

  // 점수가 아닌 글은 화면에 나오지 않는다.
  await friend.goto('/anime/frieren/quiz?score=99');
  await expect(friend.locator('.challenge')).toHaveCount(0);
  await context.close();
});

test('공유 창이 있어도 복사가 되고, 복사가 막혀도 도전장을 보낼 수 있다', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.addInitScript(() => {
    const log = (name: string, value: string) => { document.body.dataset[name] = value; };
    Object.defineProperty(navigator, 'share', { value: async (data: ShareData) => { log('shared', data.url!); throw new DOMException('', 'AbortError'); } });
    Object.defineProperty(navigator, 'clipboard', { value: undefined });
    document.execCommand = () => { log('selected', getSelection()?.toString() || (document.activeElement as HTMLTextAreaElement).value); return document.body.dataset.block !== 'on'; };
  });
  await page.goto('/anime/frieren/quiz');
  await solveQuiz(page, 'frieren', 1);
  await page.getByRole('button', { name: '친구에게 도전장 보내기' }).click();
  const letter = page.getByLabel('친구에게 보낼 도전장');
  await expect(letter).toHaveValue(/5문제 중 1개 맞혔어요!.*\n.*\/anime\/frieren\/quiz\?score=1$/);
  await expect(page.getByText('복사했어요!')).toBeVisible();
  // 저절로 연 공유 창은 없다. 앱으로 보내기를 눌러야 열린다.
  await expect(page.locator('body')).not.toHaveAttribute('data-shared');
  await page.getByRole('button', { name: /복사하기/ }).click();
  await expect(page.getByText('복사했어요!')).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-selected', /score=1$/);
  await page.getByRole('button', { name: '앱으로 보내기' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-shared', /score=1$/);

  // 복사가 완전히 막힌 곳에서는 직접 복사하는 방법을 알려준다.
  await page.evaluate(() => { document.body.dataset.block = 'on'; });
  await page.getByRole('button', { name: /복사하기/ }).click();
  await expect(page.getByText('길게 눌러 복사해 주세요.')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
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

  await page.locator('.review-form').getByRole('button', { name: '삭제' }).click();
  await answer(page, '취소');
  await expect(written.first()).toBeVisible();
  await page.locator('.review-form').getByRole('button', { name: '삭제' }).click();
  await answer(page, '삭제하기');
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
