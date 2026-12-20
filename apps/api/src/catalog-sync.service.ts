import { Injectable, Logger } from '@nestjs/common';
import { AnilistClient, toAnimeImport } from './anilist.client';
import { CatalogService } from './catalog.service';

/**
 * AniList에서 가져온 작품들을 최신값으로 갱신한다.
 * 관리자 페이지의 "전체 새로고침" 버튼과 (나중에 붙일) 서버 크론이 둘 다 이 메서드를 부른다.
 */
@Injectable()
export class CatalogSyncService {
  private readonly logger = new Logger(CatalogSyncService.name);

  constructor(private readonly catalog: CatalogService, private readonly anilist: AnilistClient) {}

  async refreshAll(): Promise<{ updated: number }> {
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
}
