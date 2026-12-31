import { BadRequestException, ConflictException, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import Database from 'better-sqlite3';
import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MailService } from '../auth/mail.service';
import { CutlogDatabase } from '../common/database';
import { seal, unseal } from './backup-file';

// Gmail은 25MB까지 받는데, 첨부하면 크기가 1.4배쯤 늘어난다.
const maxMailSize = 17 * 1024 * 1024;

export const backupName = (now = new Date()) =>
  `deokjeompan-${new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10)}.duckbackup`;

@Injectable()
export class BackupService {
  private readonly logger = new Logger(BackupService.name);
  private restoring = false;

  constructor(private readonly storage: CutlogDatabase, private readonly mail: MailService) {}

  /** 자동 백업에 쓰는 비밀번호와 메일 계정이 모두 있을 때만 켜진다. */
  get daily() {
    return Boolean(process.env.BACKUP_PASSWORD) && this.mail.enabled;
  }

  /** 지금 DB의 크기(바이트). 지워서 빈 자리는 뺀다. */
  size(): number {
    const read = (name: string) => this.storage.connection.pragma(name, { simple: true }) as number;
    return (read('page_count') - read('freelist_count')) * read('page_size');
  }

  /** 지금 DB를 복사해 암호를 건다. 로그인 정보와 인증번호는 되살릴 필요가 없어 뺀다. photos가 false면 월드컵 사진도 뺀다. */
  async create(password: string, { photos = true } = {}): Promise<Buffer> {
    const directory = await mkdtemp(join(tmpdir(), 'deokjeompan-backup-'));
    try {
      const path = join(directory, 'copy.sqlite');
      this.storage.connection.prepare('VACUUM INTO ?').run(path);
      const copy = new Database(path);
      try {
        if (!photos) copy.exec('DELETE FROM worldcup_photos;');
        copy.exec('DELETE FROM sessions; DELETE FROM email_codes; VACUUM;');
      } finally {
        copy.close();
      }
      return await seal(await readFile(path), password);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }

  /** 백업이 멀쩡한지 확인해서 DB 옆에 둔다. 서버가 다시 켜질 때 바꿔치기한다(common/database.ts). */
  async prepareRestore(file: Buffer, password: string) {
    if (this.restoring) throw new ConflictException('이미 되살리는 중이에요. 잠시 후 다시 로그인해 주세요.');
    this.restoring = true;
    try {
      await this.writeRestore(file, password);
    } catch (error) {
      // 성공하면 서버가 곧 다시 켜지므로 그대로 두고, 실패했을 때만 다시 할 수 있게 한다.
      this.restoring = false;
      throw error;
    }
  }

  private async writeRestore(file: Buffer, password: string) {
    const database = await unseal(file, password);
    if (!database) throw new BadRequestException('백업 파일이 아니거나 비밀번호가 달라요.');
    const checking = `${this.storage.path}.checking`;
    try {
      await writeFile(checking, database, { mode: 0o600 });
      if (!isHealthy(checking)) throw new BadRequestException('백업 파일이 망가져서 되살릴 수 없어요.');
      await rename(checking, `${this.storage.path}.restore`);
    } finally {
      await rm(checking, { force: true });
    }
  }

  /** 답을 보낸 뒤 서버를 끈다. Docker가 바로 다시 켠다(compose.yaml의 restart). */
  restart() {
    setTimeout(() => process.exit(0), 500);
  }

  /** 매일 새벽 5시(한국 시간): 메일 계정 자신에게 백업을 보낸다. */
  @Cron('0 5 * * *', { timeZone: 'Asia/Seoul' })
  async runDaily() {
    if (!this.daily) return;
    try {
      // 사진까지 넣으면 메일에 못 붙일 만큼 커져서 회원과 글의 백업까지 끊긴다.
      const file = await this.create(process.env.BACKUP_PASSWORD!, { photos: false });
      if (file.length > maxMailSize) {
        await this.mail.send(this.mail.address, '덕점판 백업이 너무 커요', '백업이 커져서 메일로 보낼 수 없어요. 관리 화면의 백업에서 직접 받아 주세요.');
        return;
      }
      await this.mail.send(this.mail.address, `덕점판 백업 ${backupName().slice(12, 22)}`,
        '오늘의 백업이에요. 되살릴 때는 관리 화면의 백업에서 이 파일과 백업 비밀번호를 넣어 주세요. 월드컵 사진은 들어 있지 않아요. 사진까지 지키려면 관리 화면에서 직접 받아 주세요.', { filename: backupName(), content: file });
    } catch (error) {
      // 하루 실패해도 다음 날 다시 시도한다. 서버는 계속 돌아가야 한다.
      this.logger.error(`자동 백업 실패: ${error instanceof Error ? error.message : error}`);
    }
  }
}

function isHealthy(path: string) {
  let database: Database.Database | undefined;
  try {
    database = new Database(path, { readonly: true });
    const check = database.prepare('PRAGMA integrity_check').get() as { integrity_check: string };
    const { count } = database.prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name IN ('accounts', 'anime', 'reviews')").get() as { count: number };
    return check.integrity_check === 'ok' && count === 3;
  } catch {
    return false;
  } finally {
    database?.close();
  }
}
