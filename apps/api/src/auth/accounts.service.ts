import { BadRequestException, ConflictException, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import type { Account, AccountSession } from '@cutlog/contracts';
import { CutlogDatabase } from '../common/database';

interface AccountRow extends Account {
  password_hash: string;
  password_salt: string;
}

const sessionLifetime = 30 * 24 * 60 * 60 * 1000;
const dummySalt = randomBytes(16);
const authFailure = '아이디 또는 비밀번호를 확인해 주세요.';

function passwordHash(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (error, hash) => {
      if (error) reject(error);
      else resolve(hash);
    });
  });
}

function sessionHash(authorization: string | undefined) {
  const match = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(authorization ?? '');
  return match ? createHash('sha256').update(match[1]).digest('hex') : null;
}

function credentials(value: unknown) {
  const fields = typeof value === 'object' && value !== null ? value as Record<string, unknown> : {};
  const username = typeof fields.username === 'string' ? fields.username.trim().toLowerCase() : '';
  const password = typeof fields.password === 'string' ? fields.password : '';
  const nickname = typeof fields.nickname === 'string' ? fields.nickname.trim().normalize('NFKC') : '';
  return { username, password, nickname };
}

function checkNickname(nickname: string) {
  if (nickname.length < 2 || nickname.length > 20 || /[\p{Cc}\p{Cf}]/u.test(nickname)) {
    throw new BadRequestException('닉네임을 2~20자로 입력해 주세요.');
  }
}

function toAccount({ id, username, nickname }: Account): Account {
  return { id, username, nickname };
}

@Injectable()
export class AccountsService {
  constructor(private readonly storage: CutlogDatabase) {}

  /** emailHash는 인증을 마친 이메일의 해시. 이메일 인증을 쓰지 않으면 null */
  async register(value: unknown, emailHash: string | null = null): Promise<AccountSession> {
    const { username, password, nickname } = credentials(value);
    if (!/^[a-z0-9_]{3,24}$/.test(username)) {
      throw new BadRequestException('아이디는 영문, 숫자, 밑줄로 3~24자 입력해 주세요.');
    }
    checkNickname(nickname);
    if (password.length < 9 || password.length > 128) {
      throw new BadRequestException('비밀번호를 9~128자로 입력해 주세요.');
    }

    const id = randomUUID();
    const salt = randomBytes(16);
    const hash = await passwordHash(password, salt);
    const database = this.storage.connection;

    database.exec('BEGIN IMMEDIATE');
    try {
      const inserted = database.prepare(`
        INSERT INTO accounts (id, username, nickname, nickname_key, password_hash, password_salt, email_hash)
        VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING RETURNING id
      `).get(id, username, nickname, nickname.toLowerCase(), hash.toString('hex'), salt.toString('hex'), emailHash);
      if (!inserted && emailHash && database.prepare('SELECT 1 FROM accounts WHERE email_hash = ?').get(emailHash)) {
        throw new ConflictException('이미 가입한 이메일이에요. 로그인해 주세요.');
      }
      if (!inserted) throw new ConflictException('이미 사용 중인 아이디 또는 닉네임이에요.');

      const session = this.createSession({ id, username, nickname });
      database.exec('COMMIT');
      return session;
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }
  }

  async login(value: unknown): Promise<AccountSession> {
    const { username, password } = credentials(value);
    if (!/^[a-z0-9_]{3,24}$/.test(username) || !password || password.length > 128) {
      throw new UnauthorizedException(authFailure);
    }

    const account = this.storage.connection.prepare('SELECT * FROM accounts WHERE username = ?')
      .get(username) as unknown as AccountRow | undefined;
    const salt = account ? Buffer.from(account.password_salt, 'hex') : dummySalt;
    const hash = await passwordHash(password, salt);
    const expected = account ? Buffer.from(account.password_hash, 'hex') : Buffer.alloc(hash.length);
    if (!timingSafeEqual(hash, expected) || !account) throw new UnauthorizedException(authFailure);
    return this.createSession(toAccount(account));
  }

  /** 닉네임을 바꾸고, 전에 쓴 리뷰와 나를 부른 답글에도 새 닉네임이 보이게 한다. */
  rename(account: Account, value: unknown) {
    const { nickname } = credentials(value);
    checkNickname(nickname);
    const database = this.storage.connection;
    database.exec('BEGIN IMMEDIATE');
    try {
      const taken = database.prepare('SELECT 1 FROM accounts WHERE nickname_key = ? AND id <> ?').get(nickname.toLowerCase(), account.id);
      if (taken) throw new ConflictException('이미 사용 중인 닉네임이에요.');
      database.prepare('UPDATE accounts SET nickname = ?, nickname_key = ? WHERE id = ?').run(nickname, nickname.toLowerCase(), account.id);
      database.prepare('UPDATE reviews SET nickname = ? WHERE account_id = ?').run(nickname, account.id);
      // 답글 알림은 맨 앞의 "@닉네임 "으로 찾는다. 그대로 두면 옛 닉네임을 새로 쓰는 사람에게 알림이 간다.
      database.prepare(`UPDATE comments SET body = '@' || ? || substr(body, length(?) + 2)
        WHERE parent_id IS NOT NULL AND substr(body, 1, length(?) + 2) = '@' || ? || ' '`)
        .run(nickname, account.nickname, account.nickname, account.nickname);
      database.exec('COMMIT');
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }
  }

  /** 비밀번호를 바꾸고 다른 기기의 로그인을 모두 끊는다. 지금 쓰는 로그인은 유지한다. */
  async changePassword(authorization: string | undefined, current: string, next: string) {
    const { id } = this.requireAccount(authorization);
    if (next.length < 9 || next.length > 128) throw new BadRequestException('새 비밀번호를 9~128자로 입력해 주세요.');
    const database = this.storage.connection;
    await this.verifyPassword(id, current);
    const salt = randomBytes(16);
    const nextHash = await passwordHash(next, salt);
    database.prepare('UPDATE accounts SET password_hash = ?, password_salt = ? WHERE id = ?').run(nextHash.toString('hex'), salt.toString('hex'), id);
    database.prepare('DELETE FROM sessions WHERE account_id = ? AND token_hash <> ?').run(id, sessionHash(authorization));
  }

  async verifyPassword(id: string, password: string) {
    const row = this.storage.connection.prepare('SELECT * FROM accounts WHERE id = ?').get(id) as unknown as AccountRow;
    const hash = await passwordHash(password.slice(0, 128), Buffer.from(row.password_salt, 'hex'));
    if (!timingSafeEqual(hash, Buffer.from(row.password_hash, 'hex'))) throw new ForbiddenException('지금 비밀번호가 맞지 않아요.');
  }

  /** 계정을 지운다. removeContent가 회원이 쓴 내용을 먼저 지우고, 중간에 실패하면 모두 되돌린다. */
  withdraw(id: string, removeContent: () => void) {
    const database = this.storage.connection;
    database.exec('BEGIN IMMEDIATE');
    try {
      removeContent();
      // 로그인, 뱃지, 좋아요, 신고 기록은 함께 지워진다. (ON DELETE CASCADE)
      database.prepare('DELETE FROM accounts WHERE id = ?').run(id);
      database.exec('COMMIT');
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }
  }

  requireAccount(authorization: string | undefined): Account {
    const tokenHash = sessionHash(authorization);
    const account = tokenHash && this.storage.connection.prepare(`
      SELECT accounts.id, accounts.username, accounts.nickname FROM sessions
      JOIN accounts ON accounts.id = sessions.account_id
      WHERE sessions.token_hash = ? AND sessions.expires_at > ?
    `).get(tokenHash, Date.now()) as Account | undefined;
    if (!account) throw new UnauthorizedException('로그인이 필요해요.');
    return account;
  }

  findByNickname(nickname: string): Account | null {
    const row = this.storage.connection.prepare("SELECT id, username, nickname FROM accounts WHERE nickname_key = ? AND id <> 'withdrawn'")
      .get(nickname.normalize('NFKC').toLowerCase()) as unknown as Account | undefined;
    return row ?? null;
  }

  /** 로그인하지 않아도 되는 화면에서 쓴다. 로그인했으면 계정, 아니면 null */
  findAccount(authorization: string | undefined): Account | null {
    try {
      return this.requireAccount(authorization);
    } catch (error) {
      if (error instanceof UnauthorizedException) return null;
      throw error;
    }
  }

  /** 관리자 아이디는 환경변수 ADMIN_USERNAMES에 쉼표로 적는다. 예: ADMIN_USERNAMES=yoonsooho */
  isAdmin(account: Account): boolean {
    return (process.env.ADMIN_USERNAMES ?? '').split(',').map((name) => name.trim().toLowerCase()).filter(Boolean)
      .includes(account.username);
  }

  logout(authorization: string | undefined) {
    const tokenHash = sessionHash(authorization);
    if (tokenHash) this.storage.connection.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
  }

  private createSession(account: Account): AccountSession {
    const token = randomBytes(32).toString('base64url');
    const now = Date.now();
    const expiresAt = now + sessionLifetime;
    const database = this.storage.connection;
    database.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
    database.prepare('INSERT INTO sessions (token_hash, account_id, expires_at) VALUES (?, ?, ?)')
      .run(createHash('sha256').update(token).digest('hex'), account.id, expiresAt);
    return { account, token, expiresAt };
  }
}
