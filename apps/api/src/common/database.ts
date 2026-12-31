import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

@Injectable()
export class CutlogDatabase implements OnModuleDestroy {
  readonly path = resolve(process.env.DATABASE_PATH || './data/cutlog.sqlite');
  readonly connection: DatabaseSync;

  constructor() {
    mkdirSync(dirname(this.path), { recursive: true });
    applyRestore(this.path);
    this.connection = new DatabaseSync(this.path);
    this.connection.exec(`
      PRAGMA busy_timeout = 5000;
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        nickname TEXT NOT NULL,
        nickname_key TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        password_salt TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        expires_at INTEGER NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS sessions_expires_at ON sessions(expires_at);
      -- 가입할 때 이메일로 보낸 인증번호. 주소와 번호는 해시만 둔다.
      CREATE TABLE IF NOT EXISTS email_codes (
        email_hash TEXT PRIMARY KEY,
        code_hash TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        attempts INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS quiz_badges (
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        anime_slug TEXT NOT NULL,
        score INTEGER NOT NULL,
        total INTEGER NOT NULL CHECK (total > 0 AND score BETWEEN 0 AND total),
        earned_at TEXT NOT NULL,
        PRIMARY KEY (account_id, anime_slug)
      ) STRICT;
      -- questions는 [문제, 정답, [오답 셋]] 목록의 JSON
      CREATE TABLE IF NOT EXISTS quizzes (
        anime_slug TEXT PRIMARY KEY,
        questions TEXT NOT NULL,
        updated_at TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS posts (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        created_at TEXT NOT NULL,
        edited_at TEXT
      ) STRICT;
      CREATE INDEX IF NOT EXISTS posts_latest ON posts (created_at DESC, id DESC);
      -- 댓글은 애니 리뷰와 자유게시판 글에 똑같이 달린다. 어느 쪽인지는 kind로 구분한다.
      CREATE TABLE IF NOT EXISTS comments (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL CHECK (kind IN ('reviews', 'posts')),
        target_id TEXT NOT NULL,
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        body TEXT NOT NULL,
        created_at TEXT NOT NULL,
        -- 답글이면 묶음의 맨 위 댓글 id
        parent_id TEXT,
        deleted INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1))
      ) STRICT;
      CREATE INDEX IF NOT EXISTS comments_target ON comments (kind, target_id, created_at);
      CREATE TRIGGER IF NOT EXISTS posts_delete_comments AFTER DELETE ON posts
        BEGIN DELETE FROM comments WHERE kind = 'posts' AND target_id = OLD.id; END;
      CREATE TABLE IF NOT EXISTS likes (
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        kind TEXT NOT NULL CHECK (kind IN ('reviews', 'posts')),
        target_id TEXT NOT NULL,
        PRIMARY KEY (kind, target_id, account_id)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS watchlist (
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        anime_slug TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('want', 'watching', 'done')),
        updated_at TEXT NOT NULL,
        PRIMARY KEY (account_id, anime_slug)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS reports (
        kind TEXT NOT NULL CHECK (kind IN ('reviews', 'posts', 'comments')),
        target_id TEXT NOT NULL,
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        reason TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (kind, target_id, account_id)
      ) STRICT;
      CREATE TRIGGER IF NOT EXISTS posts_delete_likes AFTER DELETE ON posts
        BEGIN DELETE FROM likes WHERE kind = 'posts' AND target_id = OLD.id; END;
    `);
    // 새 소식을 마지막으로 본 때. 이 뒤에 달린 댓글을 새것으로 센다.
    const accountColumns = this.connection.prepare('PRAGMA table_info(accounts)').all();
    if (!accountColumns.some((column) => column.name === 'news_seen_at')) {
      this.connection.exec("ALTER TABLE accounts ADD COLUMN news_seen_at TEXT NOT NULL DEFAULT ''");
    }
    // 이메일 인증이 생기기 전에 가입한 회원은 비어 있다.
    if (!accountColumns.some((column) => column.name === 'email_hash')) {
      this.connection.exec('ALTER TABLE accounts ADD COLUMN email_hash TEXT');
    }
    this.connection.exec('CREATE UNIQUE INDEX IF NOT EXISTS accounts_email ON accounts (email_hash)');
    // 답글이 생기기 전에 만들어진 comments 테이블에 칸을 더한다.
    const columns = this.connection.prepare('PRAGMA table_info(comments)').all();
    if (!columns.some((column) => column.name === 'parent_id')) {
      this.connection.exec(`
        ALTER TABLE comments ADD COLUMN parent_id TEXT;
        ALTER TABLE comments ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1));
      `);
    }
  }

  onModuleDestroy() {
    this.connection.close();
  }
}

/** 관리자가 되살리기를 눌러 둔 백업이 있으면 지금 DB와 바꾼다. 지금 DB는 .before-restore로 남긴다. */
function applyRestore(path: string) {
  if (!existsSync(`${path}.restore`)) return;
  const ends = ['-wal', '-shm', ''];
  if (existsSync(path)) {
    for (const end of ends) rmSync(`${path}.before-restore${end}`, { force: true });
  }
  for (const end of ends) {
    if (existsSync(path + end)) renameSync(path + end, `${path}.before-restore${end}`);
  }
  renameSync(`${path}.restore`, path);
}
