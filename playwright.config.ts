import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

// 개발 서버(3100, 4000)와 겹치지 않는 포트와 매번 새로 만드는 DB를 쓴다. 내 데이터는 건드리지 않는다.
const web = 'http://127.0.0.1:3200';
const api = 'http://127.0.0.1:4200/api';
const anilist = 'http://127.0.0.1:4201';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: web, locale: 'ko-KR', timezoneId: 'Asia/Seoul', trace: 'on-first-retry', screenshot: 'only-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    { command: 'node e2e/fake-anilist.mjs', url: anilist, reuseExistingServer: false },
    { command: 'node test/fake-smtp.mjs', url: 'http://127.0.0.1:4203', reuseExistingServer: false },
    {
      command: 'node apps/api/dist/main.js',
      url: `${api}/health`,
      reuseExistingServer: false,
      env: {
        PORT: '4200', API_HOST: '127.0.0.1', ANILIST_URL: anilist, ANILIST_AUTO_IMPORT: '0',
        SMTP_URL: 'smtp://127.0.0.1:4202', MAIL_FROM: 'duck@example.com',
        ADMIN_USERNAMES: 'e2e_admin', DATABASE_PATH: join(tmpdir(), `deokjeompan-e2e-${Date.now()}`, 'test.sqlite'),
      },
    },
    { command: 'npx next start --port 3200', cwd: 'apps/web', url: `${web}/robots.txt`, reuseExistingServer: false, env: { API_URL: api, SITE_URL: web } },
  ],
});
