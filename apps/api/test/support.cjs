// 테스트마다 새 DB로 API를 켠다. 이 파일은 테스트가 아니라 함께 쓰는 도구다.
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { NestFactory } = require('@nestjs/core');

const password = 'test-password';

/** env로 환경변수를, prepare(파일 경로)로 켜기 전의 DB를 준비할 수 있다. */
async function startApi(t, { env = {}, prepare } = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'cutlog-test-'));
  const path = join(directory, 'test.sqlite');
  prepare?.(path);
  Object.assign(process.env, {
    DATABASE_PATH: path, SEED_SAMPLE_REVIEWS: 'false', ADMIN_USERNAMES: 'boss', ANILIST_AUTO_IMPORT: '0',
    // 테스트가 실제 AniList에 접속하지 않게 한다.
    ANILIST_URL: 'http://127.0.0.1:1', SMTP_URL: '', ...env,
  });
  const { AppModule } = require('../dist/main');
  const { CutlogDatabase } = require('../dist/common/database');
  const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
  t.after(async () => {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  });
  app.setGlobalPrefix('api');
  await app.listen(0, '127.0.0.1');
  const url = await app.getUrl();

  async function call(method, path, token, body) {
    const response = await fetch(`${url}/api${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: body && JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  }
  return {
    app, call, database: app.get(CutlogDatabase).connection,
    register: async (username, nickname) => (await call('POST', '/auth/register', null, { username, nickname, password })).body.token,
    /** 아무 답이나 골라 뱃지를 받는다. */
    async earnBadge(token, slug) {
      const quiz = (await call('GET', `/anime/${slug}/quiz`, token)).body;
      return call('POST', `/anime/${slug}/quiz/attempts`, token, {
        quizVersion: quiz.quizVersion, choices: quiz.questions.map((q) => ({ questionId: q.id, optionId: q.options[0].id })),
      });
    },
  };
}

module.exports = { password, startApi };
