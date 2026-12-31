import { answer, call, earnBadge, expect, test, uniqueId, writePost } from './helpers';

test('글을 쓰고, 찾고, 고치고, 지운다', async ({ join }) => {
  const { page } = await join();
  const title = `주말 정주행 추천 ${uniqueId()}`;
  await page.goto('/board');
  await page.getByRole('link', { name: '글쓰기' }).click();
  await page.getByLabel('제목').fill(title);
  await page.getByLabel('내용').fill('12화 안쪽이면 좋겠어요.');
  await page.getByRole('button', { name: '글 올리기' }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();

  await page.goto('/board');
  await page.getByLabel('게시판 검색').fill(title);
  await page.getByRole('button', { name: '찾기' }).click();
  await page.getByRole('link', { name: title }).click();

  await page.getByRole('link', { name: '수정' }).click();
  await page.getByLabel('내용').fill('24화까지도 괜찮아요.');
  await page.getByRole('button', { name: '수정하기' }).click();
  await expect(page.getByText('24화까지도 괜찮아요.')).toBeVisible();

  await page.getByRole('button', { name: '글 삭제' }).click();
  await answer(page, '삭제하기');
  await expect(page).toHaveURL('/board?type=posts');
  await expect(page.getByRole('link', { name: title })).toHaveCount(0);
});

test('남의 글은 고치거나 지울 수 없고, 신고하면 관리자가 지운다', async ({ join }) => {
  const [writer, reader, admin] = [await join(), await join(), await join('e2e_admin')];
  const title = `신고 테스트 ${uniqueId()}`;
  const id = await writePost(writer.token, title);
  await call('POST', `/board/posts/${id}/comments`, writer.token, { body: '내가 쓴 댓글' });

  await reader.page.goto(`/board/posts/${id}`);
  await expect(reader.page.getByRole('heading', { name: title })).toBeVisible();
  await expect(reader.page.getByRole('link', { name: '수정' })).toHaveCount(0);
  await expect(reader.page.getByRole('button', { name: /삭제/ })).toHaveCount(0);
  await reader.page.goto('/admin');
  await expect(reader.page.getByText('관리자 계정만 사용할 수 있어요.')).toBeVisible();

  await reader.page.goto(`/board/posts/${id}`);
  const tools = reader.page.locator('.board-tools');
  await tools.getByRole('button', { name: '신고' }).click();
  await tools.getByLabel('신고 이유').selectOption('광고·도배');
  await tools.getByRole('button', { name: '신고하기' }).click();
  await expect(reader.page.getByText('신고했어요. 관리자가 확인할게요.')).toBeVisible();

  await admin.page.goto('/admin?view=reports');
  const row = admin.page.locator('.report-row', { hasText: writer.nickname });
  await expect(row).toContainText('광고·도배');
  await row.getByRole('button', { name: '자유글 지우기' }).click();
  await expect(admin.page.getByRole('dialog')).toContainText('이 자유글을 지울까요?');
  await answer(admin.page, '지우기');
  await expect(row).toHaveCount(0);
  await reader.page.reload();
  await expect(reader.page.getByRole('heading', { name: title })).toHaveCount(0);
});

test('스포일러 감상은 목록과 링크 미리보기에 새지 않고, 눌러야 보인다', async ({ page, join }) => {
  const [writer, friend] = [await join(), await join()];
  const [secret, reply] = [`비밀 결말 ${uniqueId()}`, `나도 놀란 결말 ${uniqueId()}`];
  await earnBadge(writer.token, 'apothecary-diaries');
  const { id } = await call('POST', '/anime/apothecary-diaries/episodes/7/reviews', writer.token, { rating: 9, comment: secret, spoiler: true });
  await call('POST', `/board/reviews/${id}/comments`, friend.token, { body: reply });

  await page.goto('/board?type=reviews');
  await expect(page.locator('.board-row', { hasText: writer.nickname })).toContainText('스포일러가 포함된 감상이에요.');
  await expect(page.getByRole('main')).not.toContainText(secret);

  await page.goto(`/board/reviews/${id}`);
  expect(await page.locator('head').innerHTML()).not.toContain(secret);
  await expect(page.getByText(secret)).toBeHidden();
  await expect(page.getByText(reply)).toBeHidden();
  await page.getByText('스포일러가 포함된 감상 보기').click();
  await expect(page.getByText(secret)).toBeVisible();
  await page.getByText('댓글에도 스포일러가 있을 수 있어요.').click();
  await expect(page.getByText(reply)).toBeVisible();

  await page.goto('/anime/apothecary-diaries/episodes/7');
  await expect(page.locator('details.spoiler').first()).toBeVisible();
  await expect(page.getByText(secret)).toBeHidden();
});

test('리뷰에 좋아요를 누른 사람을 로그인한 회원에게만 보여준다', async ({ join, page: guest }) => {
  const [writer, reader] = [await join(), await join()];
  await earnBadge(writer.token, 'frieren');
  const { id } = await call('POST', '/anime/frieren/reviews', writer.token, { rating: 9, comment: '다시 봐도 좋아요', spoiler: false });
  const path = `/board/reviews/${id}`;
  const { page } = reader;
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(path);
  await expect(page.getByText('좋아요 누른 사람 보기')).toHaveCount(0);

  // 새로고침하지 않아도 내가 바로 나오고, 취소하면 사라진다.
  await page.getByRole('button', { name: '좋아요 0' }).click();
  await page.getByText('좋아요 누른 사람 보기').click();
  await expect(page.locator('.likers').getByRole('link')).toHaveText([reader.nickname]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

  await guest.goto(path);
  await expect(guest.getByText(reader.nickname)).toHaveCount(0);
  await expect(guest.getByRole('link', { name: '로그인하고 좋아요 누른 사람 보기' })).toHaveAttribute('href', new RegExp(encodeURIComponent(path)));

  await page.locator('.likers').getByRole('link').click();
  await expect(page).toHaveURL(`/users/${encodeURIComponent(reader.nickname)}`);
  await page.goBack();
  await page.getByRole('button', { name: '좋아요 1' }).click();
  await expect(page.getByText('좋아요 누른 사람 보기')).toHaveCount(0);
});

test('휴대폰에서 지우기를 두 번 눌러도 확인창을 건너뛰지 않는다', async ({ join }) => {
  const { page, token } = await join();
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(`/board/posts/${await writePost(token, `두 번 누르기 ${uniqueId()}`, '줄\n'.repeat(60))}`);
  const remove = page.getByRole('button', { name: '글 삭제' });
  // 확인창의 버튼이 뜨는 자리에 오게 맞춘다.
  await remove.click();
  const target = (await page.getByRole('button', { name: '삭제하기' }).boundingBox())!;
  await answer(page, '취소');
  const box = (await remove.boundingBox())!;
  await page.evaluate((by) => scrollBy(0, by), box.y + box.height / 2 - target.y - target.height / 2);
  const moved = (await remove.boundingBox())!;
  const at = [Math.max(moved.x, target.x) + 4, moved.y + moved.height / 2] as const;
  await page.mouse.click(...at);
  await page.waitForTimeout(150);
  await page.mouse.click(...at);
  await expect(page.getByRole('dialog')).toContainText('이 글을 삭제할까요?');
  await answer(page, '삭제하기');
  await expect(page).toHaveURL('/board?type=posts');
});
