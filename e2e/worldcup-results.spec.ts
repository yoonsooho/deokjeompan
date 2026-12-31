import type { WorldcupDetail } from '@cutlog/contracts';
import { answer, call, cupNames, expect, finishCup, makeCup, newsCount, test, uniqueId } from './helpers';

const winnerTitle = '내가 뽑은 1등은';

test('가입하지 않아도 1등이 모이고, 로그인하고 돌아와 댓글을 남기면 만든 사람이 소식을 받는다', async ({ page: guest, join }) => {
  test.slow();
  await guest.setViewportSize({ width: 360, height: 740 });
  const [owner, reader] = [await join(), await join()];
  const title = `결과 테스트 ${uniqueId()}`;
  const id = await makeCup(owner.token, { title });
  const path = `/worldcups/${id}`;

  await guest.goto(path);
  await expect(guest.getByRole('link', { name: '결과와 댓글 보기' })).toHaveCount(0);
  await guest.getByRole('button', { name: '시작하기' }).click();
  await finishCup(guest, 8, winnerTitle);
  await expect(guest.getByText('첫 번째로 골랐어요!')).toBeVisible();

  await reader.page.goto(path);
  await reader.page.getByRole('button', { name: '시작하기' }).click();
  const name = await finishCup(reader.page, 8, winnerTitle);
  await expect(reader.page.getByText('모두 2명이 골랐어요')).toBeVisible();
  await expect(reader.page.locator('.cup-ranks .mine')).toContainText(name);
  // 다시 해도 표가 늘지 않는다.
  await reader.page.getByRole('button', { name: '다시 하기' }).click();
  await finishCup(reader.page, 8, winnerTitle);
  await expect(reader.page.getByText('모두 2명이 골랐어요')).toBeVisible();

  await guest.goto(`${path}/results`);
  await expect(guest.getByRole('heading', { name: title })).toBeVisible();
  await expect(guest.getByText('모두 2명이 골랐어요')).toBeVisible();
  expect(await guest.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await guest.getByRole('link', { name: '로그인하고 댓글 남기기' }).click();
  await guest.getByLabel('아이디').fill(reader.username);
  await guest.getByLabel('비밀번호').fill('password123');
  await guest.locator('form').getByRole('button', { name: '로그인' }).click();
  await expect(guest).toHaveURL(`${path}/results`);
  await guest.getByLabel('댓글', { exact: true }).fill('이게 왜 1등이에요?');
  await guest.getByRole('button', { name: '댓글 남기기' }).click();
  await expect(guest.locator('.comment-list')).toContainText('이게 왜 1등이에요?');

  await owner.page.goto('/');
  await expect(newsCount(owner.page)).toHaveText('1');
  await owner.page.goto('/me?tab=news');
  await owner.page.getByRole('link', { name: new RegExp(title) }).click();
  await expect(owner.page).toHaveURL(`${path}/results`);
  await owner.page.getByRole('button', { name: '답글' }).click();
  await owner.page.getByLabel('답글', { exact: true }).fill('제 마음이에요');
  await owner.page.getByRole('button', { name: '답글 남기기' }).click();
  await expect(owner.page.locator('.reply-list')).toContainText('제 마음이에요');
  await owner.page.goto(path);
  await expect(owner.page.getByRole('link', { name: '결과와 댓글 보기' })).toBeVisible();
});

test('선택을 저장하지 못해도 결과를 보내고, 다시 해 볼 수 있다', async ({ page, join }) => {
  const id = await makeCup((await join()).token);
  await page.goto(`/worldcups/${id}`);
  await page.getByRole('button', { name: '시작하기' }).click();
  // 저장은 됐는데 답만 받지 못한 경우. 다시 해도 한 표여야 한다.
  await page.route(`**/worldcups/${id}`, async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    // route.fetch는 받지 못한 답의 쿠키까지 브라우저에 넣으므로 되돌린다.
    const before = await page.context().cookies();
    await route.fetch();
    await page.context().clearCookies();
    await page.context().addCookies(before);
    await route.abort();
  });
  await finishCup(page, 8, winnerTitle);
  await expect(page.getByText('내 선택을 저장하지 못했어요.')).toBeVisible();
  await expect(page.getByRole('button', { name: '친구에게 결과 보내기' })).toBeVisible();
  await page.unroute(`**/worldcups/${id}`);
  await page.getByRole('button', { name: '다시 해 보기' }).click();
  await expect(page.getByText('첫 번째로 골랐어요!')).toBeVisible();
});

test('스포일러 월드컵의 결과는 접어 두고, 미리보기에 후보가 나오지 않는다', async ({ page, join }) => {
  const [owner, reader] = [await join(), await join()];
  const id = await makeCup(owner.token, { spoiler: true });
  const { candidates } = await call('GET', `/worldcups/${id}`) as WorldcupDetail;
  await call('PUT', `/worldcups/${id}/pick`, reader.token, { candidateId: candidates[0].id });
  await call('POST', `/board/worldcups/${id}/comments`, reader.token, { body: '숨은 댓글', parentId: null });
  await page.goto(`/worldcups/${id}/results`);
  await expect(page.getByText('모두 1명이 골랐어요')).toBeHidden();
  await expect(page.getByText('숨은 댓글')).toBeHidden();
  expect(await page.locator('head').innerHTML()).not.toContain(cupNames(1)[0]);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await page.getByText('스포일러가 있을 수 있어요. 눌러서 보기', { exact: true }).click();
  await expect(page.getByText('모두 1명이 골랐어요')).toBeVisible();
});

test('고치기에서 새 후보로 바꾸면 그 후보가 받은 선택은 넘어가지 않는다', async ({ join }) => {
  const { page, token } = await join();
  const id = await makeCup(token);
  const { candidates } = await call('GET', `/worldcups/${id}`) as WorldcupDetail;
  for (const index of [0, 1]) await call('PUT', `/worldcups/${id}/pick`, (await join()).token, { candidateId: candidates[index].id });
  await page.goto(`/worldcups/${id}/edit`);
  await page.getByLabel('2번 이름').fill('고친 이름');
  await page.getByRole('button', { name: '1번 새 후보로 바꾸기' }).click();
  await page.getByLabel('1번 이름').fill('새 후보');
  await page.getByRole('button', { name: '고치기' }).click();
  await expect(page.getByRole('dialog')).toContainText('뺀 후보가 받은 표는 사라지고');
  await answer(page, '이대로 고치기');
  await expect(page).toHaveURL(`/worldcups/${id}`);
  await page.goto(`/worldcups/${id}/results`);
  await expect(page.getByText('모두 1명이 골랐어요')).toBeVisible();
  await expect(page.locator('.cup-ranks')).toContainText('고친 이름');
});

test('최강자 월드컵도 끝나면 다른 사람들의 1등과 댓글로 이어진다', async ({ page }) => {
  await page.goto('/quiz/worldcup');
  await finishCup(page);
  await expect(page.locator('.cup-talk').getByRole('heading', { name: /^댓글 \d+$/ })).toBeVisible();
  await page.goto('/quiz/worldcup/results');
  await expect(page.locator('.cup-my-pick')).toBeVisible();
  await page.goto('/quiz/worldcup');
  await expect(page.getByRole('link', { name: '결과와 댓글 보기' })).toBeVisible();
});

test('고르는 사이 새 후보가 들어오면 순위에서 빠진 것을 알려 준다', async ({ page, join }) => {
  const owner = await join();
  const id = await makeCup(owner.token);
  await page.goto(`/worldcups/${id}`);
  await page.getByRole('button', { name: '시작하기' }).click();
  const { title, spoiler, candidates } = await call('GET', `/worldcups/${id}`) as WorldcupDetail;
  const shown = await page.locator('.cup-side').first().locator('.cup-name').innerText();
  // 왼쪽만 고르므로 지금 왼쪽에 있는 후보가 1등이 된다. 다른 후보 하나를 바꾼다.
  const changed = candidates.findIndex(({ name }) => name !== shown);
  const draft = candidates.map(({ id, name, photoId }, index) => index === changed ? { name: '새로온후보', photoId: null } : { id, name, photoId });
  await call('PUT', `/worldcups/${id}`, owner.token, { title, spoiler, candidates: draft });
  const fresh = (await call('GET', `/worldcups/${id}`) as WorldcupDetail).candidates[changed].id;
  await call('PUT', `/worldcups/${id}/pick`, owner.token, { candidateId: fresh });
  await finishCup(page, 8, winnerTitle);
  await expect(page.getByText('모두 2명이 골랐어요')).toBeVisible();
  await expect(page.getByText('그 사이 새로 들어온 후보가 있어요.')).toBeVisible();
  await page.goto(`/worldcups/${id}/results`);
  await expect(page.locator('.cup-ranks')).toContainText('새로온후보');
});

test('한곳에서 너무 많이 저장하면 언제 다시 할지 알려 준다', async ({ browser, baseURL, join }) => {
  const { token } = await join();
  const id = await makeCup(token);
  const { candidates } = await call('GET', `/worldcups/${id}`) as WorldcupDetail;
  const from = `e2e-${uniqueId()}`;
  await Promise.all(Array.from({ length: 60 }, () => call('PUT', `/worldcups/${id}/pick`, token, { candidateId: candidates[0].id }, from)));
  const context = await browser.newContext({ baseURL, extraHTTPHeaders: { 'x-forwarded-for': from } });
  const page = await context.newPage();
  await page.goto(`/worldcups/${id}`);
  await page.getByRole('button', { name: '시작하기' }).click();
  await finishCup(page, 8, winnerTitle);
  await expect(page.getByText('10분쯤 뒤에 다시 해 보세요.')).toBeVisible();
  await expect(page.getByRole('button', { name: '친구에게 결과 보내기' })).toBeVisible();
  await context.close();
});

test('댓글을 남기다 연결이 끊겨도 쓰던 글이 남는다', async ({ join }) => {
  const { page } = await join();
  await page.goto('/quiz/worldcup/results');
  await page.getByLabel('댓글', { exact: true }).fill('지워지면 안 되는 글');
  await page.route('**/quiz/worldcup/results', (route) => route.request().method() === 'POST' ? route.abort() : route.continue());
  await page.getByRole('button', { name: '댓글 남기기' }).click();
  await expect(page.getByText('서버에 연결할 수 없어요.')).toBeVisible();
  await expect(page.getByLabel('댓글', { exact: true })).toHaveValue('지워지면 안 되는 글');
});

test('1등이 나온 화면에서 옮겨 가지 않고 댓글을 보고, 남기고, 답하고, 지운다', async ({ page: guest, join }) => {
  test.slow();
  const [owner, reader] = [await join(), await join()];
  const id = await makeCup(owner.token);
  const path = `/worldcups/${id}`;
  for (let number = 1; number <= 6; number++) await call('POST', `/board/worldcups/${id}/comments`, owner.token, { body: `${number}번째 댓글`, parentId: null });
  const { page } = reader;
  await page.goto(path);
  await page.getByRole('button', { name: '시작하기' }).click();
  const name = await finishCup(page, 8, winnerTitle);
  const winner = page.getByRole('heading', { name: `${winnerTitle} ${name}!` });
  const talk = page.locator('.cup-talk');
  await expect(talk.getByRole('heading', { name: '댓글 6' })).toBeVisible();
  // 새 댓글이 먼저 보이고, 오래된 것은 접어 둔다.
  await expect(talk.locator('.comment-list > li').first()).toContainText('6번째 댓글');
  await expect(talk.getByText('1번째 댓글')).toBeHidden();
  await talk.getByText('이전 댓글 더 보기').click();
  await expect(talk.getByText('1번째 댓글')).toBeVisible();

  // 컴퓨터에서는 1등 바로 옆, 휴대폰에서는 1등 바로 아래, 순위보다 먼저 나온다.
  const card = page.locator('.quiz-result');
  const box = async (target: typeof talk) => (await target.boundingBox())!;
  expect((await box(talk)).x).toBeGreaterThanOrEqual((await box(card)).x + (await box(card)).width);
  // 1등 카드가 튀어나오는 움직임이 끝날 때까지 기다린다.
  await expect.poll(async () => Math.abs((await box(talk)).y - (await box(card)).y)).toBeLessThan(2);
  await page.setViewportSize({ width: 360, height: 740 });
  expect((await box(talk)).y).toBeGreaterThanOrEqual((await box(card)).y + (await box(card)).height);
  expect((await box(talk)).y).toBeLessThan((await box(page.locator('.cup-others'))).y);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

  await talk.getByLabel('댓글', { exact: true }).fill('저는 이게 1등이에요');
  await talk.getByRole('button', { name: '댓글 남기기' }).click();
  await expect(talk.getByRole('heading', { name: '댓글 7' })).toBeVisible();
  await expect(talk.locator('.comment-list > li').first()).toContainText('저는 이게 1등이에요');
  await expect(talk.getByLabel('댓글', { exact: true })).toHaveValue('');
  const old = talk.locator('.comment-list > li', { hasText: '6번째 댓글' });
  await old.getByRole('button', { name: '답글' }).click();
  await talk.getByLabel('답글', { exact: true }).fill('저도요');
  await talk.getByRole('button', { name: '답글 남기기' }).click();
  await expect(old.locator('.reply-list')).toContainText('저도요');
  await talk.locator('.comment-list > li').first().getByRole('button', { name: '댓글 삭제' }).click();
  await answer(page, '삭제하기');
  await expect(talk.getByText('저는 이게 1등이에요')).toHaveCount(0);
  // 그동안 1등과 주소가 그대로다.
  await expect(winner).toBeVisible();
  await expect(page).toHaveURL(path);

  await guest.goto(path);
  await guest.getByRole('button', { name: '시작하기' }).click();
  await finishCup(guest, 8, winnerTitle);
  await expect(guest.locator('.cup-talk')).toContainText('저도요');
  await expect(guest.getByRole('link', { name: '로그인하고 댓글 남기기' })).toHaveAttribute('href', new RegExp(encodeURIComponent(`${path}/results`)));
});

test('댓글을 불러오지 못해도 1등은 그대로 있고, 다시 불러올 수 있다', async ({ page, join }) => {
  const id = await makeCup((await join()).token);
  await page.goto(`/worldcups/${id}`);
  await page.getByRole('button', { name: '시작하기' }).click();
  await page.route(`**/worldcups/${id}`, (route) => route.request().method() === 'POST' ? route.abort() : route.continue());
  await finishCup(page, 8, winnerTitle);
  await expect(page.getByText('댓글을 불러오지 못했어요.')).toBeVisible();
  await page.unroute(`**/worldcups/${id}`);
  await page.getByRole('button', { name: '댓글 다시 불러오기' }).click();
  await expect(page.getByRole('heading', { name: '댓글 0' })).toBeVisible();
});
