import { call, expect, newsCount, password, test, uniqueId, writePost } from './helpers';

test('한 탭에서 로그인하면 다른 탭도 로그인된다', async ({ context, join }) => {
  const member = await join();
  const [first, second] = [await context.newPage(), await context.newPage()];
  await second.goto('/board');
  await expect(second.getByRole('link', { name: '로그인' })).toBeVisible();

  await first.goto('/login');
  await first.getByLabel('아이디').fill(member.username);
  await first.getByLabel('비밀번호').fill(password);
  await first.getByRole('button', { name: '로그인' }).click();
  await expect(first).toHaveURL('/me');

  await second.getByRole('link', { name: '전체 회차' }).click();
  await expect(second).toHaveURL('/episodes');
  await expect(second.getByRole('link', { name: '내 정보' })).toBeVisible();
});

test('한 탭에서 로그아웃하면 다른 탭에서 글을 올릴 수 없다', async ({ join }) => {
  const { context, page: writing } = await join();
  const title = `로그아웃 뒤의 글 ${uniqueId()}`;
  await writing.goto('/board/write');
  await writing.getByLabel('제목').fill(title);
  await writing.getByLabel('내용').fill('쓰던 글이 지워지면 안 돼요.');

  const other = await context.newPage();
  await other.goto('/me');
  await other.getByRole('button', { name: '로그아웃' }).click();
  await expect(other.getByRole('link', { name: '로그인' })).toBeVisible();

  await writing.getByRole('button', { name: '글 올리기' }).click();
  await expect(writing.getByText('로그인이 필요해요.')).toBeVisible();
  await expect(writing.getByLabel('내용')).toHaveValue('쓰던 글이 지워지면 안 돼요.');
  await other.goto(`/board?${new URLSearchParams({ q: title })}`);
  await expect(other.getByText(/에 맞는 글이 없어요/)).toBeVisible();
});

test('새 소식 숫자는 보고 나서 다른 화면으로 가면 사라지고, 다른 탭에서도 사라진다', async ({ join }) => {
  const [writer, friend] = [await join(), await join()];
  const post = await writePost(writer.token, `소식 테스트 ${uniqueId()}`);
  await call('POST', `/board/posts/${post}/comments`, friend.token, { body: '첫 댓글이에요!' });

  const other = await writer.context.newPage();
  await other.goto('/board');
  await expect(newsCount(other)).toHaveText('1');

  // 새 소식을 보는 동안에는 숫자와 강조가 그대로 있다.
  const { page } = writer;
  const seen = page.waitForResponse((response) => response.request().method() === 'POST' && response.url().includes('tab=news'));
  await page.goto('/');
  await newsCount(page).click();
  await expect(page).toHaveURL('/me?tab=news');
  await expect(page.locator('.unread-row')).toContainText('첫 댓글이에요!');
  await seen;
  await expect(newsCount(page)).toHaveText('1');

  // 뒤로 가기로 나가도, 메뉴로 나가도 사라진다.
  await page.goBack();
  await expect(page).toHaveURL('/');
  await expect(newsCount(page)).toHaveCount(0);
  await page.getByRole('link', { name: '전체 회차' }).click();
  await expect(page).toHaveURL('/episodes');
  await expect(newsCount(page)).toHaveCount(0);

  // 열어 둔 다른 탭도 화면을 옮기면 사라진다.
  await other.getByRole('link', { name: '전체 회차' }).click();
  await expect(other).toHaveURL('/episodes');
  await expect(newsCount(other)).toHaveCount(0);

  // 새 댓글이 오면 다시 1부터 센다.
  await call('POST', `/board/posts/${post}/comments`, friend.token, { body: '두 번째 댓글이에요!' });
  await page.goto('/board');
  await expect(newsCount(page)).toHaveText('1');
});

test('두 회원이 각자 브라우저에서 댓글과 답글을 주고받는다', async ({ join }) => {
  const [writer, friend] = [await join(), await join()];
  const path = `/board/posts/${await writePost(writer.token, `대화 테스트 ${uniqueId()}`)}`;
  await Promise.all([writer.page.goto(path), friend.page.goto(path)]);

  await friend.page.getByLabel('댓글', { exact: true }).fill('봇치 더 록 추천해요!');
  await friend.page.getByRole('button', { name: '댓글 남기기' }).click();
  await expect(friend.page.locator('.comment-list')).toContainText('봇치 더 록 추천해요!');
  await friend.page.getByRole('button', { name: '좋아요 0' }).click();
  await expect(friend.page.getByRole('button', { name: '좋아요 1' })).toHaveAttribute('aria-pressed', 'true');

  await writer.page.reload();
  await expect(writer.page.getByRole('button', { name: '좋아요 1' })).toHaveAttribute('aria-pressed', 'false');
  await writer.page.getByRole('button', { name: '답글', exact: true }).click();
  await writer.page.getByLabel('답글', { exact: true }).fill('바로 볼게요!');
  await writer.page.getByRole('button', { name: '답글 남기기' }).click();
  await expect(writer.page.locator('.reply-list')).toContainText('바로 볼게요!');

  await friend.page.goto('/');
  await expect(newsCount(friend.page)).toHaveText('1');
  await newsCount(friend.page).click();
  await expect(friend.page.locator('.news-list')).toContainText(`${writer.nickname}님이 내 댓글에 답글을 남겼어요.`);
});
