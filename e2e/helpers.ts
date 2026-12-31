import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test as base, expect, type BrowserContext, type Locator, type Page } from '@playwright/test';
import type { AnimeQuiz, TierDraft, WorldcupDraft } from '@cutlog/contracts';
import { quizContent } from '../apps/api/src/quiz/quiz-content';

const api = 'http://127.0.0.1:4200/api';
export const password = 'password123';
/** 올려 볼 진짜 사진 */
export const photoFile = 'apps/web/public/art/frieren.jpg';

export interface Member {
  username: string;
  nickname: string;
  token: string;
  /** 이 회원만의 브라우저. newPage()로 탭을 더 열면 로그인이 이어진다. */
  context: BrowserContext;
  page: Page;
}

export const uniqueId = () => randomUUID().replaceAll('-', '').slice(0, 10);
// 서버는 접속 주소마다 가입 횟수를 세므로, 테스트마다 다른 곳에서 온 것처럼 한다.
const visitor = () => ({ 'x-forwarded-for': `e2e-${uniqueId()}` });

export async function call(method: string, path: string, token?: string, body?: object, from = `e2e-${uniqueId()}`) {
  const response = await fetch(api + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Client-IP': from, ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${path} ${response.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

/** 가짜 메일함에서 이 주소로 온 마지막 인증번호를 꺼낸다. */
export async function mailedCode(email: string): Promise<string> {
  const mails = await (await fetch('http://127.0.0.1:4203')).json() as { to: string; text: string }[];
  return mails.filter(({ to }) => to === email).at(-1)!.text.match(/\d{6}/)![0];
}

async function signUp(account: { username: string; nickname: string; password: string }) {
  const email = `${uniqueId()}@example.com`;
  await call('POST', '/auth/email-code', undefined, { email });
  return call('POST', '/auth/register', undefined, { ...account, email, code: await mailedCode(email) });
}

/** 가입 화면에서 이메일로 번호를 받아 적는다. */
export async function confirmEmail(page: Page) {
  const email = `${uniqueId()}@example.com`;
  await page.getByLabel('이메일').fill(email);
  await page.getByRole('button', { name: '인증번호 받기' }).click();
  await expect(page.getByText('6자리 숫자를 보냈어요')).toBeVisible();
  await page.getByLabel('인증번호').fill(await mailedCode(email));
}

interface Fixtures {
  /** 가입하고 로그인까지 마친 회원을 새 브라우저로 만든다. 부를 때마다 다른 사람이다. */
  join: (username?: string) => Promise<Member>;
}

export const test = base.extend<Fixtures>({
  extraHTTPHeaders: async ({}, use) => use(visitor()),
  join: async ({ browser, baseURL }, use) => {
    const contexts: BrowserContext[] = [];
    await use(async (username = `e2e_${uniqueId()}`) => {
      const nickname = `회원${uniqueId()}`;
      const account = { username, nickname, password };
      // 관리자처럼 이름이 정해진 회원은 재시도할 때 이미 가입되어 있을 수 있다.
      const { token } = await signUp(account).catch(() => call('POST', '/auth/login', undefined, account));
      const context = await browser.newContext({ baseURL, extraHTTPHeaders: visitor() });
      contexts.push(context);
      await context.addCookies([{ name: 'cutlog_session', value: token, url: baseURL! }]);
      return { username, nickname, token, context, page: await context.newPage() };
    });
    await Promise.all(contexts.map((context) => context.close()));
  },
});
export { expect };

/** 메뉴의 "내 정보" 옆 숫자 */
export const newsCount = (page: Page): Locator => page.getByRole('navigation', { name: '주 메뉴' }).getByLabel(/새 소식 \d+개/);

/** 화면에서 퀴즈 5문제를 푼다. correct개는 맞히고 나머지는 틀린다. */
export async function solveQuiz(page: Page, slug: string, correct = 5) {
  for (let index = 1; index <= 5; index++) {
    await expect(page.getByText(`문제 ${index} / 5`)).toBeVisible();
    const prompt = await page.locator('#quiz-question-title').innerText();
    const [, answer, wrong] = quizContent[slug].find(([text]) => text === prompt)!;
    await page.locator('.quiz-option').filter({ has: page.getByText(index <= correct ? answer : wrong[0], { exact: true }) }).click();
    await page.getByRole('button', { name: index === 5 ? '결과 보기' : '다음 문제' }).click();
  }
}

/** API로 바로 퀴즈를 풀어 리뷰를 쓸 수 있게 한다. */
export async function earnBadge(token: string, slug: string) {
  const { quizVersion, questions } = await call('GET', `/anime/${slug}/quiz`, token) as AnimeQuiz;
  await call('POST', `/anime/${slug}/quiz/attempts`, token, {
    quizVersion, choices: questions.map(({ id, options }) => ({ questionId: id, optionId: options[0].id })),
  });
}

export async function writePost(token: string, title: string, body = '테스트 글이에요.'): Promise<string> {
  return (await call('POST', '/board/posts', token, { title, body })).id;
}

/** 남은 대결에서 모두 왼쪽을 고르고 1등의 이름을 돌려준다. */
export async function finishCup(page: Page, size = 16, winnerTitle = '내가 뽑은 최강자는') {
  const labels: string[] = [];
  // 후보가 홀수면 하나는 쉬고 다음 판에 나온다.
  for (let count = size; count > 2; count = Math.ceil(count / 2)) {
    const [name, matches] = [2 ** Math.ceil(Math.log2(count)), Math.floor(count / 2)];
    labels.push(...Array.from({ length: matches }, (_, index) => `${name}강 ${index + 1}/${matches}`));
  }
  let name = '';
  for (const label of [...labels, '결승']) {
    await expect(page.getByRole('status')).toHaveText(label);
    const left = page.locator('.cup-side').first();
    name = await left.locator('.cup-name').innerText();
    // 카드가 들어오는 동안은 누름을 받지 않으므로, 다음 대결로 바뀔 때까지 누른다.
    await expect(async () => {
      if (await page.getByRole('status').filter({ hasText: label }).count()) await left.click({ timeout: 500 });
      await expect(page.getByRole('status').filter({ hasText: label })).toHaveCount(0, { timeout: 150 });
    }).toPass({ intervals: [100] });
  }
  await expect(page.getByRole('heading', { name: `${winnerTitle} ${name}!` })).toBeVisible();
  return name;
}

/** API로 사진 한 장을 올리고 번호를 돌려준다. */
export async function uploadPhoto(token: string): Promise<string> {
  const response = await fetch(`${api}/worldcup-photos`, {
    method: 'POST', body: new Uint8Array(readFileSync(photoFile)), headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error(`사진 올리기 ${response.status} ${await response.text()}`);
  return (await response.json() as { id: string }).id;
}

export const cupNames = (size: number) => Array.from({ length: size }, (_, index) => `${'가나다라마바사아자차카타파하거너'[index] ?? index + 1}후보`);

/** API로 월드컵을 만든다. 앞에서부터 photos명에게 사진을 붙인다. */
export async function makeCup(token: string, { title = `월드컵 ${uniqueId()}`, names = cupNames(8), spoiler = false, photos = 0 } = {}): Promise<string> {
  const candidates: WorldcupDraft['candidates'] = [];
  for (const [index, name] of names.entries()) candidates.push({ name, photoId: index < photos ? await uploadPhoto(token) : null });
  return (await call('POST', '/worldcups', token, { title, spoiler, candidates })).id;
}

/** API로 티어표를 만든다. 앞에서부터 photos개에 사진을 붙인다. */
export async function makeTier(token: string, { title = `티어표 ${uniqueId()}`, names = cupNames(4), spoiler = false, photos = 0 } = {}): Promise<string> {
  const items: TierDraft['items'] = [];
  for (const [index, name] of names.entries()) items.push({ name, photoId: index < photos ? await uploadPhoto(token) : null });
  return (await call('POST', '/tiers', token, { title, spoiler, items })).id;
}

/** 두 번 누르기가 창에 닿지 않게, 창은 열리고 잠깐 누름을 받지 않는다. (components/modal.tsx) */
export const modalDelay = 550;

/** 확인창에서 누를 버튼을 고른다. */
export async function answer(page: Page, button: string) {
  const choice = page.getByRole('dialog').getByRole('button', { name: button, exact: true });
  await expect(choice).toBeVisible();
  await page.waitForTimeout(modalDelay);
  await choice.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}
