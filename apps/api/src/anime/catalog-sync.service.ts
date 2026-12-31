import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import type { AnimeSeason, BulkImportResult, CatalogRefreshResult } from '@cutlog/contracts';
import { AnilistClient, toAnimeImport, type AnilistMedia } from './anilist.client';
import { CatalogService } from './catalog.service';
import { preparedWorks } from './prepared-works';

/** 한국 날짜 기준으로 지금 방영 중인 시즌 */
export function currentSeason(now = new Date()): { year: number; season: AnimeSeason } {
  const korea = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const seasons = ['WINTER', 'SPRING', 'SUMMER', 'FALL'] as const;
  return { year: korea.getUTCFullYear(), season: seasons[Math.floor(korea.getUTCMonth() / 3)] };
}

/** 자동으로 가져올 작품 수. 환경변수 ANILIST_AUTO_IMPORT (0~50, 없으면 0 = 끔) */
const importLimit = () => Math.min(50, Math.max(0, Math.trunc(Number(process.env.ANILIST_AUTO_IMPORT) || 0)));

/**
 * AniList에서 작품을 한꺼번에 가져오고, 가져온 작품을 최신값으로 갱신한다.
 * AniList는 데이터 대량 수집을 금지하므로 전체 덤프는 하지 않고, 고른 작품과 이번 시즌 인기작만 가져온다.
 */
@Injectable()
export class CatalogSyncService implements OnApplicationBootstrap {
  private readonly logger = new Logger(CatalogSyncService.name);

  constructor(private readonly catalog: CatalogService, private readonly anilist: AnilistClient) {}

  onApplicationBootstrap() {
    // 기다리지 않는다. AniList가 느리거나 안 돼도 사이트는 바로 떠야 한다.
    void this.fillNewServer();
  }

  /** 새로 만든 서버가 텅 비지 않게, 가져온 작품이 하나도 없으면 퀴즈가 준비된 유명작과 이번 시즌 인기작을 채운다. */
  async fillNewServer() {
    if (!importLimit() || this.catalog.anilistIdsToRefresh().length || this.catalog.removedIds().size) return;
    try {
      await this.importMany(Object.keys(preparedWorks).map(Number));
      await this.importCurrentSeason();
    } catch (error) {
      this.logger.error(`첫 작품 채우기 실패: ${error instanceof Error ? error.message : error}`);
    }
  }

  /** 매일 새벽 4시(한국 시간): 이번 시즌 인기작을 추가하고, 가져온 작품의 화수 등을 갱신한다. */
  @Cron('0 4 * * *', { timeZone: 'Asia/Seoul' })
  async runDaily() {
    try {
      await this.importCurrentSeason();
      await this.refreshAll();
    } catch (error) {
      // 하루 실패해도 다음 날 다시 시도한다. 서버는 계속 돌아가야 한다.
      this.logger.error(`AniList 자동 갱신 실패: ${error instanceof Error ? error.message : error}`);
    }
  }

  /** 이번 시즌 인기순 상위 N개 */
  async importCurrentSeason(): Promise<BulkImportResult> {
    const limit = importLimit();
    if (!limit) return { added: 0, existing: 0, skipped: 0 };
    const { media } = await this.anilist.browse(1, currentSeason());
    const removed = this.catalog.removedIds();
    return this.importMedia(media.slice(0, limit).filter((item) => !removed.has(item.id)));
  }

  async importMany(ids: number[]): Promise<BulkImportResult> {
    const media = await this.anilist.byIds(ids);
    const result = this.importMedia(media);
    return { ...result, skipped: result.skipped + ids.length - media.length };
  }

  async refreshAll(): Promise<CatalogRefreshResult> {
    const media = await this.anilist.byIds(this.catalog.anilistIdsToRefresh());
    let updated = 0;
    for (const item of media) {
      try {
        if (this.catalog.refresh(toAnimeImport(item))) updated++;
      } catch {
        // 연도 정보가 사라진 작품처럼 변환할 수 없는 값은 건너뛴다.
      }
    }
    this.logger.log(`AniList 작품 갱신: ${updated}개 변경 / ${media.length}개 확인`);
    return { updated };
  }

  private importMedia(media: AnilistMedia[]): BulkImportResult {
    const known = this.catalog.slugsByAnilistId(media.map((item) => item.id));
    const result: BulkImportResult = { added: 0, existing: 0, skipped: 0 };
    for (const item of media) {
      if (known.has(item.id)) {
        result.existing++;
        continue;
      }
      try {
        this.catalog.import(toAnimeImport(item));
        result.added++;
      } catch {
        result.skipped++;
      }
    }
    this.logger.log(`AniList 작품 추가: ${result.added}개 추가, ${result.existing}개는 이미 있음, ${result.skipped}개 건너뜀`);
    return result;
  }
}
