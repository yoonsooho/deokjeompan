const test = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, rm } = require('node:fs/promises');
const { createServer } = require('node:http');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { NestFactory } = require('@nestjs/core');

test('새 서버는 유명작과 시즌 인기작을 채우고, 다시 켤 때는 채우지 않는다', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'cutlog-test-'));
  let requests = 0;
  const media = (id) => ({
    id, isAdult: false, title: { romaji: `Work ${id}`, english: null, native: null }, synonyms: [], format: 'TV', episodes: 12,
    nextAiringEpisode: null, seasonYear: 2026, startDate: { year: 2026 }, genres: ['Action'], description: '', coverImage: { extraLarge: '', large: 'https://s4.anilist.co/a.jpg' },
  });
  const anilist = createServer((request, response) => {
    let raw = '';
    request.on('data', (chunk) => { raw += chunk; });
    request.on('end', () => {
      requests++;
      const { variables } = JSON.parse(raw);
      response.setHeader('Content-Type', 'application/json');
      response.end(JSON.stringify({ data: { Page: { pageInfo: { hasNextPage: false }, media: (variables.ids ?? [9001, 9002, 9003]).map(media) } } }));
    });
  });
  await new Promise((resolve) => anilist.listen(0, '127.0.0.1', resolve));
  Object.assign(process.env, {
    DATABASE_PATH: join(directory, 'test.sqlite'), SEED_SAMPLE_REVIEWS: 'false',
    ANILIST_AUTO_IMPORT: '2', ANILIST_URL: `http://127.0.0.1:${anilist.address().port}`,
  });
  let app;
  t.after(async () => {
    await app?.close();
    anilist.close();
    await rm(directory, { recursive: true, force: true });
  });

  const { AppModule } = require('../dist/main');
  const { CatalogService } = require('../dist/anime/catalog.service');
  const { preparedWorks } = require('../dist/anime/prepared-works');
  const { seedCatalog } = require('../dist/anime/catalog');
  // 기본 작품과 겹치는 것은 다시 추가하지 않는다.
  const seeds = new Set(seedCatalog.map((anime) => anime.anilistId));
  const prepared = Object.keys(preparedWorks).filter((id) => !seeds.has(Number(id))).length;
  const start = () => NestFactory.create(AppModule, { logger: false, abortOnError: false }).then((app) => app.init());

  app = await start();
  const expected = 6 + prepared + 2;
  for (let i = 0; i < 100 && app.get(CatalogService).list().length < expected; i++) await new Promise((resolve) => setTimeout(resolve, 20));
  const works = app.get(CatalogService).list();
  assert.equal(works.length, expected);
  assert.equal(works.filter((anime) => anime.hasQuiz).length, 6 + prepared);
  await app.close();

  const before = requests;
  app = await start();
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(requests, before);
});
