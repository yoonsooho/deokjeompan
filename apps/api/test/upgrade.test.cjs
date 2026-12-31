const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { cpSync, readdirSync } = require('node:fs');
const { mkdtemp, rm } = require('node:fs/promises');
const { basename, join } = require('node:path');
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
