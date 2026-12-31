import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { and, eq, isNull, lt, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { Account, WorldcupPhotoUsage } from '@cutlog/contracts';
import { AccountsService } from '../auth/accounts.service';
import { CutlogDatabase } from '../common/database';
import { worldcupCandidates, worldcupPhotos, worldcups } from '../common/schema';

/** 사이트 전체 사진. 되살리기는 100MB까지만 받으므로(backup.controller.ts) 다른 데이터의 자리를 남긴다. */
export const maxPhotoBytes = 80 * 1024 * 1024;
/** 월드컵에 붙지 않은 사진을 두는 시간 */
const looseLifetime = 24 * 60 * 60 * 1000;

/** 월드컵 사진 저장. 사진은 SQLite에 넣는다. */
@Injectable()
export class WorldcupPhotosService {
  private readonly db: CutlogDatabase['db'];

  constructor(storage: CutlogDatabase, private readonly accounts: AccountsService) {
    this.db = storage.db;
  }

  usage(): WorldcupPhotoUsage {
    const { usedBytes } = this.db.select({ usedBytes: sql<number>`COALESCE(SUM(LENGTH(${worldcupPhotos.data})), 0)` }).from(worldcupPhotos).get()!;
    return { usedBytes, maxBytes: maxPhotoBytes };
  }

  /** size바이트를 더 넣을 자리가 없으면 507로 거절한다. */
  requireRoom(size = 1) {
    if (this.usage().usedBytes + size > maxPhotoBytes) {
      throw new HttpException('지금은 사진을 더 올릴 수 없어요. 사진 없이 만들어 주세요.', HttpStatus.INSUFFICIENT_STORAGE);
    }
  }

  save(accountId: string, data: Buffer): string {
    const id = randomUUID();
    this.db.transaction((tx) => {
      this.requireRoom(data.length);
      tx.insert(worldcupPhotos).values({ id, accountId, createdAt: new Date().toISOString(), data }).run();
    }, { behavior: 'immediate' });
    return id;
  }

  /** 볼 수 없는 사진이면 null. open은 누구나 볼 수 있는 사진인지 */
  view(id: string, viewer: Account | null): { data: Buffer; open: boolean } | null {
    const row = this.db.select({
      data: worldcupPhotos.data, uploader: worldcupPhotos.accountId, worldcupId: worldcups.id, hiddenAt: worldcups.hiddenAt,
    }).from(worldcupPhotos)
      .leftJoin(worldcupCandidates, eq(worldcupCandidates.id, worldcupPhotos.candidateId))
      .leftJoin(worldcups, eq(worldcups.id, worldcupCandidates.worldcupId))
      .where(eq(worldcupPhotos.id, id)).get();
    if (!row) return null;
    const open = row.worldcupId !== null && row.hiddenAt === null;
    // 가려진 월드컵의 사진은 관리자도 보고 정해야 한다. 아직 붙지 않은 사진은 올린 사람만 본다.
    const allowed = open || (viewer !== null && (viewer.id === row.uploader || (row.worldcupId !== null && this.accounts.isAdmin(viewer))));
    return allowed ? { data: row.data, open } : null;
  }

  /** 한 시간마다: 올리기만 하고 하루가 지나도록 쓰지 않은 사진을 지운다. */
  @Cron('0 * * * *')
  removeLoose() {
    const before = new Date(Date.now() - looseLifetime).toISOString();
    this.db.delete(worldcupPhotos).where(and(isNull(worldcupPhotos.candidateId), lt(worldcupPhotos.createdAt, before))).run();
  }
}
