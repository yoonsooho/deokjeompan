import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { upgradeLegacyDatabase } from './legacy-database';

/** 빌드한 dist/common에서도, src/common에서도 apps/api/drizzle을 가리킨다. */
const migrationsFolder = join(__dirname, '../../drizzle');

@Injectable()
export class CutlogDatabase implements OnModuleDestroy {
  readonly path = resolve(process.env.DATABASE_PATH || './data/cutlog.sqlite');
  /** 백업처럼 SQLite를 직접 다룰 때만 쓴다. 평소에는 db를 쓴다. */
  readonly connection: Database.Database;
  readonly db: BetterSQLite3Database;
  /** 이번에 처음 만든 DB인지. 예시 감상을 한 번만 넣을 때 본다. */
  readonly isNew: boolean;

  constructor() {
    mkdirSync(dirname(this.path), { recursive: true });
    applyRestore(this.path);
    this.connection = new Database(this.path, { timeout: 5000 });
    this.db = drizzle(this.connection);
    try {
      this.connection.pragma('journal_mode = WAL');
      this.isNew = !this.connection.prepare("SELECT 1 FROM sqlite_master WHERE name = 'reviews'").get();
      this.migrate();
    } catch (error) {
      this.connection.close();
      throw error;
    }
  }

  /** 아직 적용하지 않은 마이그레이션 파일만 순서대로 적용한다. 중간에 실패하면 모두 되돌리고 서버를 켜지 않는다. */
  private migrate() {
    upgradeLegacyDatabase(this.connection);
    // 테이블을 새로 만들어 바꾸는 마이그레이션이 옛 테이블을 지울 때, 거기에 딸린 데이터까지 지워지지 않게 잠시 끈다.
    this.connection.pragma('foreign_keys = OFF');
    migrate(this.db, { migrationsFolder });
    this.connection.pragma('foreign_keys = ON');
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
