import { BadRequestException, Injectable } from '@nestjs/common';
import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { CutlogDatabase } from '../common/database';
import { MailService } from './mail.service';

const lifetime = 10 * 60 * 1000;
const maxAttempts = 5;

const hash = (value: string) => createHash('sha256').update(value).digest('hex');

function field(value: unknown, name: string) {
  const raw = typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[name] : undefined;
  return typeof raw === 'string' ? raw.trim() : '';
}

export function parseEmail(value: unknown): string {
  const email = field(value, 'email').toLowerCase();
  if (email.length > 254 || !/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email)) {
    throw new BadRequestException('이메일 주소를 확인해 주세요.');
  }
  return email;
}

/** 가입할 때 이메일로 보내는 6자리 인증번호. 주소와 번호는 해시만 저장한다. */
@Injectable()
export class EmailCodesService {
  constructor(private readonly storage: CutlogDatabase, private readonly mail: MailService) {}

  /** 메일을 보낼 수 있게 설정했을 때만 이메일 인증을 받는다. */
  get required() {
    return this.mail.enabled;
  }

  /** 이미 가입한 주소여도 화면에는 똑같이 답한다. 남이 가입 여부를 알아낼 수 없게 메일로만 알려 준다. */
  async send(email: string) {
    const database = this.storage.connection;
    const code = String(randomInt(1_000_000)).padStart(6, '0');
    if (database.prepare('SELECT 1 FROM accounts WHERE email_hash = ?').get(hash(email))) {
      await this.mail.send(email, '덕점판에 이미 가입한 이메일이에요', '이 이메일로 만든 계정이 이미 있어요. 덕점판에서 로그인해 주세요.\n\n직접 요청하지 않았다면 이 메일은 무시해도 괜찮아요.');
    } else {
      await this.mail.send(email, '덕점판 인증번호', `인증번호는 ${code} 이에요.\n\n회원가입 화면에 10분 안에 적어 주세요.\n직접 요청하지 않았다면 이 메일은 무시해도 괜찮아요.`);
    }
    // 이미 가입한 주소에도 아무도 모르는 번호를 저장한다. 안 하면 번호를 틀렸을 때의 답이 달라져 가입 여부를 알 수 있다.
    const now = Date.now();
    database.prepare('DELETE FROM email_codes WHERE expires_at <= ?').run(now);
    database.prepare(`INSERT INTO email_codes (email_hash, code_hash, expires_at, attempts) VALUES (?, ?, ?, 0)
      ON CONFLICT (email_hash) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0`)
      .run(hash(email), hash(`${email}/${code}`), now + lifetime);
  }

  /** 번호가 맞으면 계정에 저장할 이메일 해시를 돌려준다. 가입이 끝나기 전에는 번호를 지우지 않는다. */
  verify(value: unknown): string {
    const email = parseEmail(value);
    const database = this.storage.connection;
    const row = database.prepare('SELECT code_hash, attempts FROM email_codes WHERE email_hash = ? AND expires_at > ?')
      .get(hash(email), Date.now()) as { code_hash: string; attempts: number } | undefined;
    if (!row || row.attempts >= maxAttempts) throw new BadRequestException('인증번호를 새로 받아 주세요.');
    if (!timingSafeEqual(Buffer.from(hash(`${email}/${field(value, 'code')}`)), Buffer.from(row.code_hash))) {
      database.prepare('UPDATE email_codes SET attempts = attempts + 1 WHERE email_hash = ?').run(hash(email));
      throw new BadRequestException('인증번호가 맞지 않아요. 메일을 다시 확인해 주세요.');
    }
    return hash(email);
  }

  /** 가입에 쓴 번호는 다시 쓸 수 없게 지운다. */
  remove(emailHash: string) {
    this.storage.connection.prepare('DELETE FROM email_codes WHERE email_hash = ?').run(emailHash);
  }
}
