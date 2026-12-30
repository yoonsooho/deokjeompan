import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, Headers, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import type { AnilistBrowse, AnilistCandidate, BulkImportResult, CatalogEntrySummary, CatalogRefreshResult, QuizDraft } from '@cutlog/contracts';
import { AccountsService } from './accounts.service';
import { AnilistClient, displayTitle, toAnimeImport, type AnilistMedia } from './anilist.client';
import { CatalogSyncService } from './catalog-sync.service';
import { CatalogService } from './catalog.service';
import { preparedWorks } from './prepared-works';
import { QuizService, parseQuestions } from './quiz.service';
import { ReviewsService } from './reviews.service';

const seasons = ['WINTER', 'SPRING', 'SUMMER', 'FALL'] as const;

@Controller('admin')
export class AdminController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly catalog: CatalogService,
    private readonly anilist: AnilistClient,
    private readonly sync: CatalogSyncService,
    private readonly reviews: ReviewsService,
    private readonly quizzes: QuizService,
  ) {}

  /** AniList에서 작품을 검색한다. 이미 가져온 작품은 importedSlug로 표시한다. */
  @Get('anilist')
  async search(@Headers('authorization') authorization: string | undefined, @Query('q') query?: string): Promise<AnilistCandidate[]> {
    this.requireAdmin(authorization);
    const term = typeof query === 'string' ? query.trim().slice(0, 100) : '';
    if (!term) return [];
    const media = await this.anilist.search(term);
    return this.toCandidates(media);
  }

  /** 시즌별(year, season) 또는 전체 인기순 목록. 여러 작품을 골라 한꺼번에 가져올 때 쓴다. */
  @Get('anilist/browse')
  async browse(
    @Headers('authorization') authorization: string | undefined,
    @Query('year') year?: string,
    @Query('season') season?: string,
    @Query('page') page?: string,
  ): Promise<AnilistBrowse> {
    this.requireAdmin(authorization);
    const selected = seasons.find((value) => value === season);
    if (selected && !/^(19|20)\d{2}$/.test(year ?? '')) throw new BadRequestException('연도를 확인해 주세요.');
    const current = /^\d{1,2}$/.test(page ?? '') ? Math.max(1, Number(page)) : 1;
    const result = await this.anilist.browse(current, selected && { year: Number(year), season: selected });
    return { items: this.toCandidates(result.media), page: current, hasNext: result.hasNext };
  }

  /** 등록한 작품 목록 */
  @Get('anime')
  registered(@Headers('authorization') authorization: string | undefined): CatalogEntrySummary[] {
    this.requireAdmin(authorization);
    const counts = this.reviews.countsByAnime();
    return this.catalog.list().map(({ slug, title, originalTitle, year, episodeCount, cover, source, hasQuiz }) => {
      const reviewCount = counts.get(slug) ?? 0;
      return { slug, title, originalTitle, year, episodeCount, cover, source, hasQuiz, reviewCount, canDelete: source === 'anilist' && reviewCount === 0 };
    });
  }

  /** 여러 작품을 한꺼번에 추가한다. (한 번에 최대 50개) */
  @Post('anime/bulk')
  @HttpCode(200)
  importMany(@Headers('authorization') authorization: string | undefined, @Body() body: unknown): Promise<BulkImportResult> {
    this.requireAdmin(authorization);
    const ids = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).anilistIds : undefined;
    if (!Array.isArray(ids) || !ids.length || ids.length > 50 || !ids.every((id) => Number.isSafeInteger(id) && id > 0)) {
      throw new BadRequestException('가져올 작품을 1~50개 골라 주세요.');
    }
    return this.sync.importMany([...new Set(ids as number[])]);
  }

  @Put('anime/:slug')
  @HttpCode(204)
  rename(@Headers('authorization') authorization: string | undefined, @Param('slug') slug: string, @Body() body: unknown) {
    this.requireAdmin(authorization);
    const raw = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).title : undefined;
    const title = typeof raw === 'string' ? raw.trim() : '';
    if (!title || title.length > 100) throw new BadRequestException('제목을 1~100자로 입력해 주세요.');
    this.catalog.updateTitle(this.catalog.require(slug).slug, title);
  }

  @Delete('anime/:slug')
  @HttpCode(204)
  remove(@Headers('authorization') authorization: string | undefined, @Param('slug') slug: string) {
    this.requireAdmin(authorization);
    const anime = this.catalog.require(slug);
    if (anime.source === 'seed') throw new ConflictException('처음부터 있던 작품은 지울 수 없어요.');
    if (this.reviews.countsByAnime().has(slug)) throw new ConflictException('리뷰가 있는 작품은 지울 수 없어요.');
    this.catalog.remove(slug);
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

  /** 작품의 퀴즈. 정답이 들어 있으니 관리자만 볼 수 있다. */
  @Get('anime/:slug/quiz')
  quiz(@Headers('authorization') authorization: string | undefined, @Param('slug') slug: string): QuizDraft {
    this.requireAdmin(authorization);
    const anime = this.catalog.require(slug);
    const saved = this.quizzes.find(slug);
    // 아직 퀴즈가 없는데 준비된 문제가 있으면 바로 저장할 수 있게 채워서 보여준다.
    const questions = saved ?? (anime.anilistId !== null && preparedWorks[anime.anilistId]?.quiz) ?? [];
    return {
      slug, title: anime.title, prepared: !saved && Boolean(questions && questions.length), canDelete: anime.source === 'anilist' && anime.hasQuiz,
      questions: (questions || []).map(([prompt, answer, wrong]) => ({ prompt, answer, wrong: [...wrong] })),
    };
  }

  /** 퀴즈를 만들거나 고친다. 이때부터 이 작품은 퀴즈를 풀어야 새 리뷰를 쓸 수 있다. */
  @Put('anime/:slug/quiz')
  @HttpCode(204)
  saveQuiz(@Headers('authorization') authorization: string | undefined, @Param('slug') slug: string, @Body() body: unknown) {
    this.requireAdmin(authorization);
    this.quizzes.save(this.catalog.require(slug).slug, parseQuestions(body));
  }

  @Delete('anime/:slug/quiz')
  @HttpCode(204)
  removeQuiz(@Headers('authorization') authorization: string | undefined, @Param('slug') slug: string) {
    this.requireAdmin(authorization);
    if (this.catalog.require(slug).source === 'seed') throw new ConflictException('처음부터 있던 작품의 퀴즈는 없앨 수 없어요.');
    this.quizzes.remove(slug);
  }

  private toCandidates(media: AnilistMedia[]): AnilistCandidate[] {
    const imported = this.catalog.slugsByAnilistId(media.map((item) => item.id));
    return media.map((item) => ({
      anilistId: item.id,
      title: displayTitle(item),
      originalTitle: item.title.romaji ?? item.title.native ?? '',
      year: item.seasonYear ?? item.startDate.year,
      format: item.format,
      episodeCount: item.episodes ?? (item.nextAiringEpisode ? item.nextAiringEpisode.episode - 1 : 0),
      cover: item.coverImage.large ?? item.coverImage.extraLarge ?? '',
      importedSlug: imported.get(item.id) ?? null,
    }));
  }

  private requireAdmin(authorization: string | undefined) {
    const account = this.accounts.requireAccount(authorization);
    if (!this.accounts.isAdmin(account)) throw new ForbiddenException('관리자만 사용할 수 있어요.');
    return account;
  }
}
