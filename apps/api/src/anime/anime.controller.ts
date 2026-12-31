import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Headers, HttpCode, NotFoundException, Param, Post, Query } from '@nestjs/common';
import type { AnimeCard, AnimeDetail, AnimeEpisodes, EpisodeDetail, LatestReview, MyReview, Ranking, ScoreSummary } from '@cutlog/contracts';
import { CatalogService, type Anime } from './catalog.service';
import { AccountsService } from '../auth/accounts.service';
import { BadgesService } from '../quiz/badges.service';
import { RateLimiter } from '../common/rate-limiter.service';
import { ReviewsService, type ReviewInput } from '../reviews/reviews.service';

const unrated = { average: null, count: 0 };

function normalize(value: string) {
  return value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

function animeCard(entry: Anime, summary: ScoreSummary = unrated): AnimeCard {
  const { slug, title, originalTitle, year, genres, episodeCount, cover, hasQuiz } = entry;
  return { slug, title, originalTitle, year, genres, episodeCount, cover, hasQuiz, ...summary };
}

function episodeSummaries(anime: Anime, summaries: Map<string, ScoreSummary>) {
  return Array.from({ length: anime.episodeCount }, (_, index) => ({
    number: index + 1,
    ...(summaries.get(`${anime.slug}/${index + 1}`) ?? unrated),
  }));
}

function parseEpisode(value: string, episodeCount: number) {
  const episode = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(episode) || episode < 1 || episode > episodeCount) {
    throw new NotFoundException('회차를 찾을 수 없어요.');
  }
  return episode;
}

function validateReview(value: unknown): ReviewInput {
  if (typeof value !== 'object' || value === null) throw new BadRequestException('입력값을 확인해 주세요.');
  const { rating, comment, spoiler } = value as Record<string, unknown>;
  if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 10) {
    throw new BadRequestException('평점은 1점에서 10점까지 선택할 수 있어요.');
  }
  if (typeof comment !== 'string' || comment.trim().length > 500 || typeof spoiler !== 'boolean') {
    throw new BadRequestException('감상은 500자까지 입력할 수 있어요.');
  }
  return { rating, comment: comment.trim(), spoiler };
}

@Controller()
export class AnimeController {
  constructor(
    private readonly reviews: ReviewsService,
    private readonly accounts: AccountsService,
    private readonly badges: BadgesService,
    private readonly catalog: CatalogService,
    private readonly limiter: RateLimiter,
  ) {}

  @Get('health')
  health() {
    return { status: 'ok' };
  }

  @Get('anime')
  list(@Query('q') query?: string, @Query('genre') genre?: string, @Query('sort') sort?: string): AnimeCard[] {
    const term = typeof query === 'string' ? normalize(query.slice(0, 120)) : '';
    const summaries = this.reviews.summaries(0);
    const works = this.catalog.list()
      .filter((anime) => !genre || anime.genres.includes(genre))
      .filter((anime) => !term || [anime.title, anime.originalTitle, ...anime.aliases, ...anime.genres]
        .some((value) => normalize(value).includes(term)))
      .map((anime) => animeCard(anime, summaries.get(`${anime.slug}/0`)));

    if (sort === 'rating') {
      works.sort((a, b) => (b.average ?? 0) - (a.average ?? 0) || b.count - a.count);
    } else if (sort === 'recent') {
      works.sort((a, b) => b.year - a.year);
    }
    return works;
  }

  /** 모든 작품의 회차별 평점을 한 번에 */
  @Get('episodes')
  allEpisodes(): AnimeEpisodes[] {
    const summaries = this.reviews.summaries();
    return this.catalog.list().map((anime) => ({
      ...animeCard(anime, summaries.get(`${anime.slug}/0`)),
      episodes: episodeSummaries(anime, summaries),
    }));
  }

  @Get('ranking')
  ranking(@Headers('authorization') authorization?: string): Ranking {
    return this.badges.ranking(this.accounts.findAccount(authorization)?.id ?? null);
  }

  @Get('reviews/recent')
  latest(): LatestReview[] {
    return this.reviews.latest().flatMap((review) => {
      const anime = this.catalog.find(review.animeSlug);
      return anime ? [{ ...review, animeTitle: anime.title }] : [];
    });
  }

  @Get('anime/:slug')
  detail(@Param('slug') slug: string): AnimeDetail {
    const anime = this.catalog.require(slug);
    const summaries = this.reviews.summaries();
    return {
      ...animeCard(anime, summaries.get(`${slug}/0`)),
      description: anime.description,
      episodes: episodeSummaries(anime, summaries),
      reviews: this.reviews.list(slug, 0),
    };
  }

  @Get('anime/:slug/episodes/:episode')
  episode(@Param('slug') slug: string, @Param('episode') value: string): EpisodeDetail {
    const anime = this.catalog.require(slug);
    const episode = parseEpisode(value, anime.episodeCount);
    const summaries = this.reviews.summaries();
    return {
      anime: animeCard(anime, summaries.get(`${slug}/0`)),
      number: episode,
      ...(summaries.get(`${slug}/${episode}`) ?? unrated),
      reviews: this.reviews.list(slug, episode),
    };
  }

  @Post('anime/:slug/reviews')
  rateAnime(@Param('slug') slug: string, @Headers('authorization') authorization: string | undefined, @Body() value: unknown) {
    return this.saveReview(this.catalog.require(slug), 0, authorization, value);
  }

  @Post('anime/:slug/episodes/:episode/reviews')
  rateEpisode(
    @Param('slug') slug: string,
    @Param('episode') value: string,
    @Headers('authorization') authorization: string | undefined,
    @Body() body: unknown,
  ) {
    const anime = this.catalog.require(slug);
    const episode = parseEpisode(value, anime.episodeCount);
    return this.saveReview(anime, episode, authorization, body);
  }

  // ── 내 리뷰 불러오기·삭제 (수정은 같은 POST로 다시 저장하면 된다) ──

  @Get('anime/:slug/reviews/mine')
  myAnimeReview(@Param('slug') slug: string, @Headers('authorization') authorization?: string): MyReview {
    const anime = this.catalog.require(slug);
    return { review: this.reviews.mine(anime.slug, 0, this.accounts.requireAccount(authorization)) };
  }

  @Get('anime/:slug/episodes/:episode/reviews/mine')
  myEpisodeReview(
    @Param('slug') slug: string,
    @Param('episode') value: string,
    @Headers('authorization') authorization?: string,
  ): MyReview {
    const anime = this.catalog.require(slug);
    const episode = parseEpisode(value, anime.episodeCount);
    return { review: this.reviews.mine(anime.slug, episode, this.accounts.requireAccount(authorization)) };
  }

  @Delete('anime/:slug/reviews/mine')
  @HttpCode(204)
  deleteAnimeReview(@Param('slug') slug: string, @Headers('authorization') authorization?: string) {
    const anime = this.catalog.require(slug);
    this.removeReview(anime.slug, 0, authorization);
  }

  @Delete('anime/:slug/episodes/:episode/reviews/mine')
  @HttpCode(204)
  deleteEpisodeReview(
    @Param('slug') slug: string,
    @Param('episode') value: string,
    @Headers('authorization') authorization?: string,
  ) {
    const anime = this.catalog.require(slug);
    this.removeReview(anime.slug, parseEpisode(value, anime.episodeCount), authorization);
  }

  private removeReview(slug: string, episode: number, authorization: string | undefined) {
    const account = this.accounts.requireAccount(authorization);
    if (!this.reviews.remove(slug, episode, account)) throw new NotFoundException('삭제할 리뷰가 없어요.');
  }

  private saveReview(anime: Anime, episode: number, authorization: string | undefined, value: unknown) {
    const account = this.accounts.requireAccount(authorization);
    const badge = this.badges.get(account.id, anime.slug);
    // 퀴즈가 있는 작품만 퀴즈를 먼저 풀어야 한다. AniList에서 가져온 작품은 퀴즈가 없어 바로 쓸 수 있다.
    // 퀴즈가 생기기 전에 쓴 내 리뷰는 그대로 고칠 수 있다.
    if (anime.hasQuiz && !badge && !this.reviews.mine(anime.slug, episode, account)) throw new ForbiddenException('이 작품의 퀴즈를 먼저 완료해 주세요.');
    const review = validateReview(value);
    this.limiter.use('review', account.id);
    return this.reviews.save(anime.slug, episode, account, badge, review);
  }
}
