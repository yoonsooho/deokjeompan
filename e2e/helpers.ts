import { randomUUID } from 'node:crypto';
import { test as base, expect, type BrowserContext, type Locator, type Page } from '@playwright/test';
import type { AnimeQuiz } from '@cutlog/contracts';
import { quizContent } from '../apps/api/src/quiz/quiz-content';

const api = 'http://127.0.0.1:4200/api';
export const password = 'password123';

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
