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

  async function call(method, path, token, body, headers) {
    const response = await fetch(`${url}/api${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }), ...headers },
      body: body && JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  }
  return {
    app, call, database: app.get(CutlogDatabase).connection,
    register: async (username, nickname) => (await call('POST', '/auth/register', null, { username, nickname, password })).body.token,
    /** 사진 파일을 그대로 보낸다. */
    async upload(token, file, headers = {}) {
      const response = await fetch(`${url}/api/worldcup-photos`, {
        method: 'POST', headers: { 'Content-Type': 'application/octet-stream', ...(token && { Authorization: `Bearer ${token}` }), ...headers }, body: file, duplex: 'half',
      });
      return { status: response.status, body: await response.json() };
    },
    async photo(id, token) {
      const response = await fetch(`${url}/api/worldcup-photos/${id}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      return { status: response.status, type: response.headers.get('content-type'), cache: response.headers.get('cache-control'), data: Buffer.from(await response.arrayBuffer()) };
    },
    /** 아무 답이나 골라 뱃지를 받는다. */
    async earnBadge(token, slug) {
      const quiz = (await call('GET', `/anime/${slug}/quiz`, token)).body;
      return call('POST', `/anime/${slug}/quiz/attempts`, token, {
        quizVersion: quiz.quizVersion, choices: quiz.questions.map((q) => ({ questionId: q.id, optionId: q.options[0].id })),
      });
    },
  };
}

/** 월드컵 만들기에 보내는 값. photoIds는 앞 후보부터 차례로 붙인다. */
const worldcupDraft = ({ title = '든든한 선배는?', spoiler = false, size = 8, photoIds = [] } = {}) => ({
  title, spoiler, candidates: Array.from({ length: size }, (_, index) => ({ name: `후보 ${index + 1}`, photoId: photoIds[index] ?? null })),
});

/** 티어표 만들기에 보내는 값. photoIds는 앞에서부터 차례로 붙인다. */
const tierDraft = ({ title = '올해 본 애니', spoiler = false, size = 4, photoIds = [] } = {}) => ({
  title, spoiler, items: Array.from({ length: size }, (_, index) => ({ name: `작품 ${index + 1}`, photoId: photoIds[index] ?? null })),
});

module.exports = { password, startApi, tierDraft, worldcupDraft };
