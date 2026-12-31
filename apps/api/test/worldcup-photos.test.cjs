const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const sharp = require('sharp');
const { startApi, worldcupDraft } = require('./support.cjs');

const plain = (width = 40, height = 30, background = 'red') => sharp({ create: { width, height, channels: 3, background } });
const count = (database) => database.prepare('SELECT COUNT(*) AS count FROM worldcup_photos').get().count;

test('규칙 5·6: 사진만 받아 작은 WebP로 다시 만들고, 찍은 정보는 지운다', async (t) => {
  const { upload, photo, register, database } = await startApi(t);
  const maker = await register('maker', '만든이');
  const store = async (file) => {
    const { status, body } = await upload(maker, file);
    assert.equal(status, 201);
    const seen = await photo(body.id, maker);
    assert.deepEqual([seen.status, seen.type], [200, 'image/webp']);
    assert.ok(seen.data.length < 80 * 1024, `${seen.data.length}`);
    return { data: seen.data, ...await sharp(seen.data).metadata() };
  };
  // 돌려 찍은 사진은 바로 세우고, 위치와 방향 정보는 남기지 않는다.
  const shot = await plain(800, 400).jpeg().withExif({ IFD0: { Copyright: 'secret-owner' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '37/1 30/1 0/1' } }).withMetadata({ orientation: 6 }).toBuffer();
  assert.ok((await sharp(shot).metadata()).exif);
  const turned = await store(shot);
  assert.deepEqual([turned.format, turned.width, turned.height, turned.exif, turned.orientation], ['webp', 240, 480, undefined, undefined]);
  // 작은 사진은 키우지 않고, 가장 줄이기 어려운 사진도 80KB 아래가 된다.
  assert.equal((await store(await plain().png().toBuffer())).width, 40);
  await store(await sharp(randomBytes(550 * 550 * 3), { raw: { width: 550, height: 550, channels: 3 } }).jpeg({ quality: 90 }).toBuffer());
  // 움직이는 사진은 첫 장면만 남는다.
  const frames = await Promise.all(['red', 'blue'].map((color) => plain(40, 30, color).png().toBuffer()));
  const moving = await sharp(frames, { join: { animated: true } }).webp({ delay: [100, 100] }).toBuffer();
  assert.equal((await sharp(moving).metadata()).pages, 2);
  const still = await store(moving);
  assert.deepEqual([still.pages ?? 1, still.height], [1, 30]);
  const { dominant } = await sharp(still.data).stats();
  assert.ok(dominant.r > 200 && dominant.b < 60, '첫 장면은 빨간색이다');

  const before = count(database);
  const png = await plain(300, 300).png().toBuffer();
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>');
  for (const file of [Buffer.from('사진 아님'), Buffer.alloc(0), svg, await plain().gif().toBuffer(), png.subarray(0, 60), Buffer.concat([png.subarray(0, 8), randomBytes(500)])]) {
    const { status, body } = await upload(maker, file);
    assert.equal(status, 400);
    assert.match(body.message, /[가-힣]/);
  }
  // 파일은 작아도 풀면 아주 큰 사진
  const bomb = await plain(5000, 5000).png().toBuffer();
  assert.ok(bomb.length < 1024 * 1024);
  assert.equal((await upload(maker, bomb)).status, 413);
  assert.equal(count(database), before);
});

test('규칙 1·5: 로그인과 크기를 먼저 확인하고, 크기를 숨겨 보내도 1MB에서 멈춘다', async (t) => {
  const { upload, register, database } = await startApi(t);
  const maker = await register('maker', '만든이');
  const big = Buffer.alloc(1024 * 1024 + 1);
  assert.equal((await upload(null, big)).status, 401);
  assert.equal((await upload(maker, big)).status, 413);
  // content-length 없이 나눠 보낸다.
  const stream = (size) => new ReadableStream({
    start(controller) {
      for (let sent = 0; sent < size; sent += 65536) controller.enqueue(new Uint8Array(65536));
      controller.close();
    },
  });
  const result = await upload(maker, stream(3 * 1024 * 1024));
  assert.deepEqual([result.status, /1MB/.test(result.body.message)], [413, true]);
  // 꼭 1MB인 사진은 받는다. 사진 뒤에 붙은 빈 자리는 무시된다.
  const image = await plain().jpeg().toBuffer();
  assert.equal((await upload(maker, Buffer.concat([image, Buffer.alloc(1024 * 1024 - image.length)]))).status, 201);
  assert.equal(count(database), 1);
});

test('규칙 7: 한꺼번에 보내도 회원마다 24시간에 100장까지다', async (t) => {
  const { app, upload, register, database } = await startApi(t);
  const [maker, other] = [await register('maker', '만든이'), await register('other', '다른이')];
  const { RateLimiter } = require('../dist/common/rate-limiter.service');
  const { id } = database.prepare("SELECT id FROM accounts WHERE username = 'maker'").get();
  for (let index = 0; index < 97; index++) app.get(RateLimiter).use('worldcupPhoto', id);
  const image = await plain().png().toBuffer();
  const results = await Promise.all(Array.from({ length: 6 }, () => upload(maker, image)));
  assert.deepEqual(results.map(({ status }) => status).sort(), [201, 201, 201, 429, 429, 429]);
  assert.equal((await upload(other, image)).status, 201);
});

test('규칙 8: 사이트 전체 80MB를 한꺼번에 보내도 넘지 않고, 다 차도 사진 없이 만들 수 있다', async (t) => {
  const { call, upload, register, database } = await startApi(t);
  const [maker, boss] = [await register('maker', '만든이'), await register('boss', '관리자')];
  const usage = async () => (await call('GET', '/admin/worldcup-photos', boss)).body;
  const max = 80 * 1024 * 1024;
  assert.deepEqual(await usage(), { usedBytes: 0, maxBytes: max });
  const image = await plain().png().toBuffer();
  await upload(maker, image);
  const { usedBytes: one } = await usage();
  assert.ok(one > 0);
  // 앞으로 두 장만 더 들어갈 자리를 남긴다.
  database.prepare("INSERT INTO worldcup_photos SELECT 'filler', id, NULL, '9999', zeroblob(?) FROM accounts WHERE username = 'boss'").run(max - one * 3);
  const results = await Promise.all(Array.from({ length: 5 }, () => upload(maker, image)));
  assert.deepEqual(results.map(({ status }) => status).sort(), [201, 201, 507, 507, 507]);
  assert.match(results.find(({ status }) => status === 507).body.message, /사진 없이/);
  assert.equal((await usage()).usedBytes, max);
  assert.equal((await call('POST', '/worldcups', maker, worldcupDraft())).status, 201);
});

test('규칙 9·17·18: 붙지 않은 사진은 올린 사람만, 가려진 사진은 만든 사람과 관리자만 본다', async (t) => {
  const { app, call, upload, photo, register, database } = await startApi(t);
  const [maker, other, boss] = [await register('maker', '만든이'), await register('other', '다른이'), await register('boss', '관리자')];
  const image = await plain().png().toBuffer();
  const [id, loose, fresh] = await Promise.all([1, 2, 3].map(async () => (await upload(maker, image)).body.id));
  const seen = async (target = id) => Promise.all([null, other, boss, maker].map(async (token) => (await photo(target, token)).status));
  assert.deepEqual(await seen(), [404, 404, 404, 200]);
  assert.equal((await photo(id, maker)).cache, 'private, no-store');

  const worldcup = (await call('POST', '/worldcups', maker, worldcupDraft({ photoIds: [id] }))).body.id;
  assert.deepEqual(await seen(), [200, 200, 200, 200]);
  assert.match((await photo(id)).cache, /max-age=3600/);
  await call('PUT', `/admin/worldcups/${worldcup}/hidden`, boss, { hidden: true });
  assert.deepEqual(await seen(), [404, 404, 200, 200]);
  assert.equal((await photo(id, boss)).cache, 'private, no-store');

  // 하루가 지난 것 중 붙지 않은 것만 지운다.
  const { WorldcupPhotosService } = require('../dist/worldcups/worldcup-photos.service');
  const age = (target, hours) => database.prepare('UPDATE worldcup_photos SET created_at = ? WHERE id = ?').run(new Date(Date.now() - hours * 3_600_000).toISOString(), target);
  age(id, 48);
  age(loose, 24.1);
  age(fresh, 23.9);
  app.get(WorldcupPhotosService).removeLoose();
  assert.deepEqual(database.prepare('SELECT id FROM worldcup_photos').all().map((row) => row.id).sort(), [id, fresh].sort());
});

test('사진은 내가 올린 것을 한 번만 붙이고, 고치면서 뺀 사진은 바로 지운다', async (t) => {
  const { call, upload, photo, register, database } = await startApi(t);
  const [maker, other] = [await register('maker', '만든이'), await register('other', '다른이')];
  const image = await plain().png().toBuffer();
  const add = async (token = maker) => (await upload(token, image)).body.id;
  const [a, b, c, d, foreign] = [await add(), await add(), await add(), await add(), await add(other)];
  const make = async (photoIds) => call('POST', '/worldcups', maker, worldcupDraft({ photoIds }));
  for (const photoIds of [['none'], [foreign], [a, a]]) assert.equal((await make(photoIds)).status, 400);
  const invalid = worldcupDraft();
  invalid.candidates[0].photoId = 5;
  assert.equal((await call('POST', '/worldcups', maker, invalid)).status, 400);
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM worldcup_photos WHERE candidate_id IS NOT NULL').get().count, 0);

  // 같은 사진으로 동시에 만들어도 하나만 된다.
  const made = await Promise.all([1, 2, 3].map(() => make([a, b])));
  assert.deepEqual(made.map(({ status }) => status).sort(), [201, 400, 400]);
  const { id } = made.find(({ status }) => status === 201).body;
  const second = (await make([d])).body.id;

  const read = async () => (await call('GET', `/worldcups/${id}`)).body;
  const put = async (change) => {
    const { title, spoiler, candidates } = await read();
    change(candidates);
    return (await call('PUT', `/worldcups/${id}`, maker, { title, spoiler, candidates })).status;
  };
  // 다른 월드컵에 붙은 사진과 남의 사진은 안 되고, 실패하면 원래 사진이 그대로 있다.
  for (const wrong of [d, foreign, b]) assert.equal(await put((list) => { list[0].photoId = wrong; }), 400);
  assert.deepEqual((await read()).candidates.slice(0, 2).map((item) => item.photoId), [a, b]);
  assert.equal((await photo(a)).status, 200);

  // 이미 붙은 사진끼리 자리를 바꿀 수 있다.
  assert.equal(await put((list) => { [list[0].photoId, list[1].photoId] = [b, a]; }), 204);
  assert.deepEqual((await read()).candidates.slice(0, 2).map((item) => item.photoId), [b, a]);
  // 하나는 새 사진으로 바꾸고 하나는 뺀다.
  assert.equal(await put((list) => { list[0].photoId = c; list[1].photoId = null; }), 204);
  assert.deepEqual([(await photo(a, maker)).status, (await photo(b, maker)).status, (await photo(c)).status], [404, 404, 200]);

  assert.equal((await call('DELETE', `/worldcups/${id}`, maker)).status, 204);
  assert.equal((await photo(c, maker)).status, 404);
  assert.equal((await call('GET', `/worldcups/${second}`)).body.candidates[0].photoId, d);
  assert.equal(count(database), 2);
});
