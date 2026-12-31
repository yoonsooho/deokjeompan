import { readdirSync } from 'node:fs';
import { call, earnBadge, expect, makeCup, makeTier, test, uniqueId, writePost } from './helpers';

test('한글로 찾아 작품을 추가하고, 퀴즈 없이 리뷰를 쓴다', async ({ join }, { repeatEachIndex, retry }) => {
  const title = `오리의 모험 ${1 + repeatEachIndex * 2 + retry}기`;
  const { page } = await join();
  await page.goto('/add');
  await page.getByLabel('추가할 작품 검색').fill('오리의');
  await page.getByRole('button', { name: '찾기' }).click();
  await page.locator('.admin-result', { hasText: title }).getByRole('button', { name: '추가하기' }).click();
  await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
  // 퀴즈가 없는 작품에는 퀴즈 버튼이 없고, 줄거리에 든 스크립트는 실행되지 않는다.
  await expect(page.getByRole('link', { name: '작품 퀴즈 풀기' })).toHaveCount(0);
  await page.reload();
  expect(JSON.parse(await page.locator('script[type="application/ld+json"]').innerText()).name).toBe(title);
  expect(await page.evaluate(() => 'hacked' in window)).toBe(false);

  const review = `오리가 귀여워요 ${uniqueId()}`;
  await page.locator('.score-choice', { hasText: /^10점$/ }).click();
  await page.getByLabel(/^감상/).fill(review);
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page.getByRole('paragraph').filter({ hasText: review }).first()).toBeVisible();

  await page.goto('/');
  await page.getByLabel('작품 검색').fill(title);
  await page.getByLabel('작품 검색').press('Enter');
  await expect(page.locator('#works').getByRole('link', { name: title }).first()).toBeVisible();
});

test.describe('휴대폰 크기', () => {
  const paths = ['/', '/?sort=rating', '/episodes', '/anime/frieren', '/anime/frieren/episodes/1', '/anime/frieren/quiz', '/quiz', '/quiz/ranking', '/quiz/worldcup', '/quiz/worldcup/results', '/tiers', '/tiers?view=mine', '/tiers/new', '/tiers/strongest', '/worldcups', '/worldcups?view=mine', '/worldcups/new', '/board', '/board?sort=popular', '/me', '/me?tab=list', '/me?tab=news', '/add', '/board/write'];

  test('주요 화면이 오류 없이 열리고 옆으로 넘치지 않는다', async ({ join }) => {
    test.slow();
    const member = await join();
    const { page } = member;
    await page.setViewportSize({ width: 360, height: 740 });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const post = `/board/posts/${await writePost(member.token, '가'.repeat(80), 'a'.repeat(300))}`;
    // 빈칸 없이 가장 긴 주제와 이름
    const cup = `/worldcups/${await makeCup(member.token, { title: 'W'.repeat(40), names: Array.from({ length: 16 }, (_, index) => `${String.fromCharCode(65 + index)}${'w'.repeat(19)}`), photos: 1 })}`;
    const tier = `/tiers/${await makeTier(member.token, { title: 'W'.repeat(40), names: ['w'.repeat(20), 'x'.repeat(20), ''], photos: 3 })}`;
    for (const path of [...paths, cup, `${cup}/edit`, `${cup}/results`, tier, `${tier}/edit`, post, `${post}/edit`, `/users/${encodeURIComponent(member.nickname)}`]) {
      await test.step(path, async () => {
        const response = await page.goto(path);
        expect(response?.status()).toBe(200);
        await expect(page.getByRole('main')).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      });
    }
    expect(errors).toEqual([]);
  });

  test('없는 화면은 404로 안내한다', async ({ page }) => {
    for (const path of ['/anime/none', '/users/없는회원', '/board/posts/none', '/worldcups/none', '/worldcups/none/results', '/tiers/none', '/tiers/mine', '/tiers/%', '/quiz/worldcup/tier', '/worldcups/mine/results', '/worldcups/strongest/results', '/worldcups/%', '/worldcup-photos/%', '/nothing', '/anime/%E0%A4%A', '/users/%ff', '/board/posts/%']) {
      expect((await page.goto(path))?.status()).toBe(404);
    }
  });
});

test('모든 화면은 검색에 보여줄지 막을지 정해져 있다', async ({ page, request }) => {
  // 주소에 [slug] 같은 자리가 없는 화면. 새 화면을 만들면 저절로 확인 대상이 된다.
  const screens = readdirSync('apps/web/app', { recursive: true, encoding: 'utf8' })
    .filter((file) => /(^|\/)page\.tsx$/.test(file) && !file.includes('['))
    .map((file) => `/${file.replace(/\/?page\.tsx$/, '')}`);
  expect(screens.length).toBeGreaterThan(8);
  const sitemap = await (await request.get('/sitemap.xml')).text();
  const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => new URL(url).pathname);
  const blocked = [...(await (await request.get('/robots.txt')).text()).matchAll(/^Disallow: (.+)$/gm)].map(([, path]) => path);
  for (const screen of screens) {
    const hidden = blocked.some((path) => screen.startsWith(path));
    expect(listed.includes(screen) !== hidden, `${screen}은 sitemap.ts나 robots.ts 중 한 곳에만 있어야 해요.`).toBe(true);
  }
  expect(listed).toContain('/anime/frieren/episodes/1');

  await page.goto('/login');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
});

test('프로필에는 로그인 아이디와 내 애니 목록이 없고, 검색에도 나오지 않는다', async ({ page, join }) => {
  const member = await join();
  await call('PUT', '/watchlist/bocchi-the-rock', member.token, { status: 'want' });
  await page.goto(`/users/${encodeURIComponent(member.nickname)}`);
  await expect(page.getByRole('heading', { name: member.nickname })).toBeVisible();
  const html = await page.content();
  expect(html).not.toContain(member.username);
  expect(html).not.toContain('bocchi-the-rock');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
});

test('전체 회차는 색과 함께 점수를 글자로 보여준다', async ({ page, join }) => {
  // 색이 바뀌는 경계의 점수를 만들어 둔다.
  const { token } = await join();
  await earnBadge(token, 'bocchi-the-rock');
  for (const [index, rating] of [9, 8, 7, 6, 5, 4].entries()) {
    await call('POST', `/anime/bocchi-the-rock/episodes/${index + 7}/reviews`, token, { rating, comment: '', spoiler: false });
  }
  await page.goto('/episodes');
  // 색 안내의 이름과 칸의 이름이 같은지
  const names = await page.locator('.legend i').evaluateAll((items) => items.map((item) => item.className));
  const level = (score: number) => names[score >= 9 ? 0 : score >= 7 ? 1 : score >= 5 ? 2 : 3];
  await page.getByRole('link', { name: '평점 있는 회차만' }).click();
  await expect(page).toHaveURL('/episodes?rated=1');
  await expect(page.locator('.episodes-tiles a.none')).toHaveCount(0);
  const tiles = await page.locator('.episodes-tiles a').evaluateAll((items) => items.map((item) => [item.className, item.querySelector('strong')!.textContent!]));
  expect(tiles.length).toBeGreaterThan(0);
  for (const [name, score] of tiles) {
    expect(score).toMatch(/^\d+\.\d$/);
    expect(name).toBe(level(Number(score)));
  }
});

test('떠오르는 버튼은 마우스가 아래 끝에 걸려도 떨리지 않는다', async ({ page }) => {
  const targets = [['/anime/frieren/quiz', '.quiz-option'], ['/', '.hero .button-primary'], ['/', '.chip'], ['/', '.poster-card'], ['/quiz', '.quiz-library-item'], ['/', '.site-header nav a']];
  for (const [path, selector] of targets) {
    await page.mouse.move(0, 0);
    await page.goto(path);
    const target = page.locator(selector).first();
    await target.hover();
    await page.mouse.move(0, 0);
    // 움직임이 끝난 자리를 재려고 잠시 멈추기를 기다린다.
    await target.evaluate((element) => Promise.all(element.getAnimations().map((animation) => animation.finished)));
    const box = (await target.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height - 2);
    const flips = await target.evaluate((element) => new Promise<number>((done) => {
      let count = 0;
      element.addEventListener('mouseleave', () => count++);
      setTimeout(() => done(count), 900);
    }));
    expect(flips, `${path} ${selector}`).toBe(0);
  }
});
