import { BadRequestException, Body, Controller, Get, Headers, HttpException, HttpStatus, Post, Query } from '@nestjs/common';
import type { AnimeSearch } from '@cutlog/contracts';
import { AccountsService } from '../auth/accounts.service';
import { AnilistClient, toAnimeImport, toCandidates } from './anilist.client';
import { CatalogService } from './catalog.service';
import { RateLimiter } from '../common/rate-limiter.service';

const dailyLimit = 5;

/**
 * 회원이 없는 작품을 직접 추가한다.
 * 아무 글자나 올릴 수 없게 AniList에 있는 작품만 받고, 제목 수정과 삭제는 관리자만 한다.
 */
@Controller()
export class AnimeRequestController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly anilist: AnilistClient,
    private readonly catalog: CatalogService,
    private readonly limiter: RateLimiter,
  ) {}

  @Get('anilist')
  async search(@Headers('authorization') authorization: string | undefined, @Query('q') query?: string): Promise<AnimeSearch> {
    const { id } = this.accounts.requireAccount(authorization);
    const remaining = Math.max(0, dailyLimit - this.catalog.addedInLastDay(id));
    const term = typeof query === 'string' ? query.trim().slice(0, 100) : '';
    if (!term) return { items: [], remaining };
    this.limiter.use('anilistSearch', id);
    this.limiter.use('anilistShared', 'all');
    const media = await this.anilist.search(term);
    const removed = this.catalog.removedIds();
    return {
      items: toCandidates(media.filter((item) => !removed.has(item.id)), this.catalog.slugsByAnilistId(media.map((item) => item.id))),
      remaining,
    };
  }

  @Post('anime')
  async add(@Headers('authorization') authorization: string | undefined, @Body() body: unknown) {
    const { id } = this.accounts.requireAccount(authorization);
    const anilistId = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).anilistId : undefined;
    if (typeof anilistId !== 'number' || !Number.isSafeInteger(anilistId) || anilistId < 1) throw new BadRequestException('작품을 다시 골라 주세요.');

    const existing = this.catalog.slugsByAnilistId([anilistId]).get(anilistId);
    if (existing) return { slug: existing };
    if (this.catalog.removedIds().has(anilistId)) throw new BadRequestException('추가할 수 없는 작품이에요.');
    this.requireQuota(id);
    this.limiter.use('anilistShared', 'all');
    const [media] = await this.anilist.byIds([anilistId]);
    if (!media || media.isAdult) throw new BadRequestException('추가할 수 없는 작품이에요.');
    const work = toAnimeImport(media);
    // AniList를 기다리는 동안 동시에 보낸 요청이 한도를 넘기지 못하게 저장 직전에 다시 확인한다.
    this.requireQuota(id);
    return { slug: this.catalog.import(work, id).slug };
  }

  private requireQuota(accountId: string) {
    if (this.catalog.addedInLastDay(accountId) >= dailyLimit) {
      throw new HttpException(`작품은 하루에 ${dailyLimit}개까지 추가할 수 있어요.`, HttpStatus.TOO_MANY_REQUESTS);
    }
  }
}
