import { BadRequestException, Body, Controller, ForbiddenException, Get, Headers, HttpCode, Post, Query } from '@nestjs/common';
import type { AnilistCandidate, CatalogRefreshResult } from '@cutlog/contracts';
import { AccountsService } from './accounts.service';
import { AnilistClient, toAnimeImport } from './anilist.client';
import { CatalogSyncService } from './catalog-sync.service';
import { CatalogService } from './catalog.service';

/** 관리자 아이디는 환경변수 ADMIN_USERNAMES에 쉼표로 적는다. 예: ADMIN_USERNAMES=yoonsooho */
function adminUsernames() {
  return (process.env.ADMIN_USERNAMES ?? '').split(',').map((name) => name.trim().toLowerCase()).filter(Boolean);
}

@Controller('admin')
export class AdminController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly catalog: CatalogService,
    private readonly anilist: AnilistClient,
    private readonly sync: CatalogSyncService,
  ) {}

  /** AniList에서 작품을 검색한다. 이미 가져온 작품은 importedSlug로 표시한다. */
  @Get('anilist')
  async search(@Headers('authorization') authorization: string | undefined, @Query('q') query?: string): Promise<AnilistCandidate[]> {
    this.requireAdmin(authorization);
    const term = typeof query === 'string' ? query.trim().slice(0, 100) : '';
    if (!term) return [];
    const media = await this.anilist.search(term);
    const imported = this.catalog.slugsByAnilistId(media.map((item) => item.id));
    return media.map((item) => ({
      anilistId: item.id,
      title: item.synonyms.find((name) => /\p{Script=Hangul}/u.test(name)) ?? item.title.english ?? item.title.romaji ?? '',
      originalTitle: item.title.romaji ?? item.title.native ?? '',
      year: item.seasonYear ?? item.startDate.year,
      format: item.format,
      episodeCount: item.episodes ?? (item.nextAiringEpisode ? item.nextAiringEpisode.episode - 1 : 0),
      cover: item.coverImage.large ?? item.coverImage.extraLarge ?? '',
      importedSlug: imported.get(item.id) ?? null,
    }));
  }

  /** AniList 작품 하나를 덕점판에 추가한다. */
  @Post('anime')
  async import(@Headers('authorization') authorization: string | undefined, @Body() body: unknown) {
    this.requireAdmin(authorization);
    const anilistId = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).anilistId : undefined;
    if (typeof anilistId !== 'number' || !Number.isSafeInteger(anilistId) || anilistId < 1) {
      throw new BadRequestException('AniList 작품 ID를 확인해 주세요.');
    }
    const [media] = await this.anilist.byIds([anilistId]);
    if (!media) throw new BadRequestException('AniList에서 작품을 찾을 수 없어요.');
    const { slug, title } = this.catalog.import(toAnimeImport(media));
    return { slug, title };
  }

  /** 가져온 작품들의 화수·포스터 등을 AniList 최신값으로 갱신한다. */
  @Post('anime/refresh')
  @HttpCode(200)
  async refresh(@Headers('authorization') authorization: string | undefined): Promise<CatalogRefreshResult> {
    this.requireAdmin(authorization);
    return this.sync.refreshAll();
  }

  private requireAdmin(authorization: string | undefined) {
    const account = this.accounts.requireAccount(authorization);
    if (!adminUsernames().includes(account.username)) throw new ForbiddenException('관리자만 사용할 수 있어요.');
    return account;
  }
}
