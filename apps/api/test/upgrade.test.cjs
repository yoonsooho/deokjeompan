const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { cpSync, readdirSync, readFileSync, writeFileSync } = require('node:fs');
const { mkdtemp, rm } = require('node:fs/promises');
const { basename, join } = require('node:path');
const { tmpdir } = require('node:os');
const Database = require('better-sqlite3');
const { drizzle } = require('drizzle-orm/better-sqlite3');
const { migrate } = require('drizzle-orm/better-sqlite3/migrator');
const { DatabaseSync } = require('node:sqlite');
const { startApi } = require('./support.cjs');

const api = join(__dirname, '..');
const migrations = join(api, 'drizzle');

/**
 * 예전 서버의 DB. 이미 돌고 있는 서버를 흉내 내는 것이므로 **새 칸을 만들어도 여기는 고치지 않는다.**
 * 마이그레이션을 쓰기 전의 DB도 새로 만든 DB와 같은 모양이 되어야 한다.
 */
const oldSchema = `
  CREATE TABLE accounts (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, nickname TEXT NOT NULL, nickname_key TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL, password_salt TEXT NOT NULL) STRICT;
  CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL) STRICT;
  CREATE TABLE quiz_badges (account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, anime_slug TEXT NOT NULL,
    score INTEGER NOT NULL, total INTEGER NOT NULL, earned_at TEXT NOT NULL, PRIMARY KEY (account_id, anime_slug)) STRICT;
  CREATE TABLE quizzes (anime_slug TEXT PRIMARY KEY, questions TEXT NOT NULL, updated_at TEXT NOT NULL) STRICT;
  CREATE TABLE posts (id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    title TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL, edited_at TEXT) STRICT;
  CREATE TABLE comments (id TEXT PRIMARY KEY, kind TEXT NOT NULL, target_id TEXT NOT NULL,
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, body TEXT NOT NULL, created_at TEXT NOT NULL) STRICT;
  CREATE TABLE likes (account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, kind TEXT NOT NULL, target_id TEXT NOT NULL,
    PRIMARY KEY (kind, target_id, account_id)) STRICT;
  CREATE TABLE watchlist (account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, anime_slug TEXT NOT NULL,
    status TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (account_id, anime_slug)) STRICT;
  CREATE TABLE reports (kind TEXT NOT NULL, target_id TEXT NOT NULL, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    reason TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (kind, target_id, account_id)) STRICT;
  CREATE TABLE anime (slug TEXT PRIMARY KEY, anilist_id INTEGER UNIQUE, title TEXT NOT NULL, original_title TEXT NOT NULL, aliases TEXT NOT NULL,
    year INTEGER NOT NULL, genres TEXT NOT NULL, episode_count INTEGER NOT NULL, cover TEXT NOT NULL, description TEXT NOT NULL,
    source TEXT NOT NULL, created_at TEXT NOT NULL) STRICT;
  CREATE TABLE removed_anime (anilist_id INTEGER PRIMARY KEY) STRICT;
  CREATE TABLE reviews (id TEXT PRIMARY KEY, anime_slug TEXT NOT NULL, episode INTEGER NOT NULL, viewer_id TEXT NOT NULL, nickname TEXT NOT NULL,
    rating INTEGER NOT NULL, comment TEXT NOT NULL, spoiler INTEGER NOT NULL, sample INTEGER NOT NULL, updated_at TEXT NOT NULL,
    UNIQUE (anime_slug, episode, viewer_id)) STRICT;

  INSERT INTO accounts VALUES ('a1', 'reader', '독자', '독자', '', '');
  INSERT INTO posts VALUES ('p1', 'a1', '예전 글', '내용', '2025-01-01T00:00:00.000Z', NULL);
  INSERT INTO comments VALUES ('c1', 'posts', 'p1', 'a1', '예전 댓글', '2025-01-01T00:00:00.000Z');
  INSERT INTO reviews VALUES ('r1', 'frieren', 0, 'account:a1', '독자', 8, '예전 감상', 0, 0, '2025-01-01T00:00:00.000Z');
  INSERT INTO quizzes VALUES ('frieren', '[["고친 문제","가",["나","다","라"]]]', '2025-01-01T00:00:00.000Z');
`;

const columns = (database) => Object.fromEntries(database.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all()
  .map(({ name }) => [name, database.prepare(`PRAGMA table_info(${name})`).all().map((column) => column.name).sort()]));

test('예전 서버의 DB를 이어서 쓴다', async (t) => {
  const { call, database } = await startApi(t, {
    prepare(path) {
      const old = new DatabaseSync(path);
      old.exec(oldSchema);
      old.close();
    },
  });
  const post = (await call('GET', '/board/posts/p1')).body;
  assert.deepEqual([post.item.title, post.comments[0].body, post.comments[0].replies], ['예전 글', '예전 댓글', []]);
  assert.equal((await call('GET', '/anime/frieren')).body.reviews[0].comment, '예전 감상');
  // 관리자가 고친 퀴즈는 다시 켜도 기본 문제로 되돌아가지 않는다.
  assert.equal((await call('GET', '/anime/frieren/quiz')).body.questions[0].prompt, '고친 문제');

  const fresh = await startApi(t);
  assert.deepEqual(columns(database), columns(fresh.database));
  const extras = (db) => db.prepare("SELECT type, name, tbl_name FROM sqlite_master WHERE type IN ('index', 'trigger') AND name NOT LIKE 'sqlite_%' ORDER BY name").all();
  assert.deepEqual(extras(database), extras(fresh.database));
  assert.deepEqual(database.prepare('PRAGMA foreign_key_check').all(), []);

  // 글을 지우면 예전 댓글도 함께 지워진다.
  database.prepare("DELETE FROM posts WHERE id = 'p1'").run();
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM comments').get().count, 0);
});

test('월드컵 신고를 더할 때 전에 들어온 신고가 그대로 남는다', async (t) => {
  // 월드컵이 생기기 전까지의 마이그레이션만 적용한 DB를 만든다.
  const old = await mkdtemp(join(tmpdir(), 'cutlog-migrations-'));
  t.after(() => rm(old, { recursive: true, force: true }));
  cpSync(migrations, old, { recursive: true });
  const journal = JSON.parse(readFileSync(join(old, 'meta/_journal.json'), 'utf8'));
  journal.entries = journal.entries.slice(0, 2);
  writeFileSync(join(old, 'meta/_journal.json'), JSON.stringify(journal));
  let before;
  const { database } = await startApi(t, { prepare(path) {
    const connection = new Database(path);
    migrate(drizzle(connection), { migrationsFolder: old });
    connection.exec(`
      INSERT INTO accounts VALUES ('a1', 'reader', '독자', '독자', '', '', '', NULL), ('a2', 'writer', '글쓴이', '글쓴이', '', '', '', NULL);
      INSERT INTO posts VALUES ('p1', 'a2', '글', '내용', '2025-01-01T00:00:00.000Z', NULL);
      INSERT INTO reports VALUES ('posts', 'p1', 'a1', '기타', '2025-01-01T00:00:00.000Z'), ('comments', 'c1', 'a1', '스포일러', '2025-01-02T00:00:00.000Z'),
        ('reviews', 'r1', 'a2', '욕설·비방', '2025-01-03T00:00:00.000Z');`);
    before = connection.prepare('SELECT * FROM reports ORDER BY created_at').all();
    connection.close();
  } });
  assert.equal(before.length, 3);
  assert.deepEqual(database.prepare('SELECT * FROM reports ORDER BY created_at').all(), before);
  assert.deepEqual(database.prepare('PRAGMA foreign_key_check').all(), []);
  const add = (kind) => database.prepare("INSERT INTO reports VALUES (?, 'x', 'a1', '기타', '')").run(kind);
  assert.equal(add('worldcups').changes, 1);
  assert.throws(() => add('others'), /CHECK/);
  // 탈퇴하면 신고도 지워지는 약속과 STRICT도 그대로다.
  database.prepare("DELETE FROM accounts WHERE id = 'a1'").run();
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM reports').get().count, 1);
  const loose = database.prepare("SELECT name FROM pragma_table_list WHERE type = 'table' AND strict = 0 AND name NOT LIKE 'sqlite_%' AND name != '__drizzle_migrations'").all();
  assert.deepEqual(loose, []);
});

test('월드컵 댓글을 더할 때 전에 달린 댓글과 순서, 지우는 약속이 그대로 남는다', async (t) => {
  const old = await mkdtemp(join(tmpdir(), 'cutlog-migrations-'));
  t.after(() => rm(old, { recursive: true, force: true }));
  cpSync(migrations, old, { recursive: true });
  const journal = JSON.parse(readFileSync(join(old, 'meta/_journal.json'), 'utf8'));
  journal.entries = journal.entries.slice(0, 4);
  writeFileSync(join(old, 'meta/_journal.json'), JSON.stringify(journal));
  let before;
  const { database } = await startApi(t, { prepare(path) {
    const connection = new Database(path);
    migrate(drizzle(connection), { migrationsFolder: old });
    connection.exec(`
      INSERT INTO accounts VALUES ('a1', 'reader', '독자', '독자', '', '', '', NULL);
      INSERT INTO posts VALUES ('p1', 'a1', '글', '내용', '2025-01-01T00:00:00.000Z', NULL);
      INSERT INTO comments VALUES ('z', 'posts', 'p1', 'a1', '', '2025-01-02T00:00:00.000Z', NULL, 1),
        ('b', 'posts', 'p1', 'a1', '답글', '2025-01-03T00:00:00.000Z', 'z', 0), ('a', 'posts', 'p1', 'a1', '같은 때의 답글', '2025-01-03T00:00:00.000Z', 'z', 0);`);
    before = connection.prepare('SELECT * FROM comments ORDER BY rowid').all();
    connection.close();
  } });
  assert.equal(before.length, 3);
  assert.deepEqual(database.prepare('SELECT * FROM comments ORDER BY rowid').all(), before);
  assert.deepEqual(database.prepare('PRAGMA foreign_key_check').all(), []);
  const add = (kind) => database.prepare("INSERT INTO comments VALUES (?, ?, 'x', 'a1', '댓글', '', NULL, 0)").run(kind, kind);
  assert.equal(add('worldcups').changes, 1);
  assert.throws(() => add('others'), /CHECK/);
  database.prepare("DELETE FROM posts WHERE id = 'p1'").run();
  assert.deepEqual(database.prepare('SELECT id FROM comments').all(), [{ id: 'worldcups' }]);
});

test('티어표를 더할 때 전에 만든 월드컵은 월드컵으로 남고, 신고도 그대로다', async (t) => {
  const old = await mkdtemp(join(tmpdir(), 'cutlog-migrations-'));
  t.after(() => rm(old, { recursive: true, force: true }));
  cpSync(migrations, old, { recursive: true });
  const journal = JSON.parse(readFileSync(join(old, 'meta/_journal.json'), 'utf8'));
  journal.entries = journal.entries.slice(0, 6);
  writeFileSync(join(old, 'meta/_journal.json'), JSON.stringify(journal));
  let before;
  const { call, database } = await startApi(t, { prepare(path) {
    const connection = new Database(path);
    migrate(drizzle(connection), { migrationsFolder: old });
    connection.exec(`
      INSERT INTO accounts VALUES ('a1', 'reader', '독자', '독자', '', '', '', NULL);
      INSERT INTO worldcups VALUES ('w1', 'a1', '예전 월드컵', 0, '2025-01-01T00:00:00.000Z', NULL);
      INSERT INTO worldcup_candidates VALUES ('c1', 'w1', 0, '후보');
      INSERT INTO reports VALUES ('worldcups', 'w1', 'a1', '기타', '2025-01-01T00:00:00.000Z'), ('posts', 'p1', 'a1', '기타', '2025-01-02T00:00:00.000Z');`);
    before = connection.prepare('SELECT * FROM reports ORDER BY created_at').all();
    connection.close();
  } });
  assert.deepEqual(database.prepare('SELECT * FROM reports ORDER BY created_at').all(), before);
  assert.deepEqual([(await call('GET', '/worldcups/w1')).body.title, (await call('GET', '/tiers/w1')).status], ['예전 월드컵', 404]);
  const add = (kind) => database.prepare("INSERT INTO reports VALUES (?, 'w1', 'a1', '스포일러', '')").run(kind);
  assert.equal(add('tiers').changes, 1);
  assert.throws(() => add('others'), /CHECK/);
  assert.equal(database.prepare("SELECT strict FROM pragma_table_list WHERE name = 'reports'").get().strict, 1);
  // 지우면 신고도 지우는 트리거가 그대로 있다.
  database.prepare("DELETE FROM worldcups WHERE id = 'w1'").run();
  assert.deepEqual(database.prepare('SELECT target_id FROM reports').all(), [{ target_id: 'p1' }]);
});

test('마이그레이션은 한 번씩만 적용하고, 다시 켜도 데이터를 지킨다', async (t) => {
  const { register, database } = await startApi(t);
  await register('reader', '독자');
  const applied = () => database.prepare('SELECT hash FROM __drizzle_migrations ORDER BY created_at').all();
  const before = applied();
  assert.equal(before.length, readdirSync(migrations).filter((file) => file.endsWith('.sql')).length);

  const { CutlogDatabase } = require('../dist/common/database');
  const reopened = new CutlogDatabase();
  assert.equal(reopened.isNew, false);
  assert.equal(reopened.connection.pragma('foreign_keys', { simple: true }), 1);
  reopened.onModuleDestroy();
  assert.deepEqual(applied(), before);
  assert.equal(database.prepare("SELECT COUNT(*) AS count FROM accounts WHERE username = 'reader'").get().count, 1);
});

test('schema.ts를 고치면 마이그레이션 파일도 함께 만든다', async (t) => {
  // 파일을 만들지 않고 확인하려고 복사본에서 만들어 본다. drizzle-kit은 apps/api를 기준으로 한 경로만 받는다.
  const copy = await mkdtemp(join(api, 'drizzle-check-'));
  t.after(() => rm(copy, { recursive: true, force: true }));
  cpSync(migrations, copy, { recursive: true });
  execFileSync(process.execPath, [join(api, '../../node_modules/drizzle-kit/bin.cjs'), 'generate', '--dialect=sqlite', '--schema=./src/common/schema.ts', `--out=./${basename(copy)}`],
    { cwd: api, stdio: 'pipe' });
  assert.deepEqual(readdirSync(copy), readdirSync(migrations), '`npm run db:generate -w @cutlog/api`를 실행하고 생긴 파일도 커밋해 주세요.');
});
