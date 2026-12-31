import { Injectable, NotFoundException } from '@nestjs/common';
import { and, count, eq, gt, inArray, ne, or, sql } from 'drizzle-orm';
import { seedCatalog, type CatalogEntry } from './catalog';
import { CutlogDatabase } from '../common/database';
import { accounts, anime, quizzes, removedAnime, watchlist } from '../common/schema';
import { koreanTitles } from './korean-titles';
import { preparedWorks } from './prepared-works';

type AnimeRow = typeof anime.$inferSelect;

export type Anime = CatalogEntry & { hasQuiz: boolean; source: AnimeRow['source'] };

/** AniList 데이터를 덕점판 작품 형태로 바꾼 값 (slug는 저장할 때 정한다) */
export type AnimeImport = Omit<CatalogEntry, 'slug'> & { anilistId: number; romajiTitle: string };

function toAnime({ createdAt: _, addedBy: __, ...row }: AnimeRow, quizSlug: string | null): Anime {
  return { ...row, hasQuiz: quizSlug !== null };
}

function slugify(value: string) {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
}

/** 작품 목록을 DB에서 관리한다. 기본 작품은 처음 실행할 때 한 번 넣는다. */
@Injectable()
export class CatalogService {
  private readonly db: CutlogDatabase['db'];

  constructor(storage: CutlogDatabase) {
    this.db = storage.db;
    const createdAt = new Date().toISOString();
    this.db.insert(anime).values(seedCatalog.map((entry) => ({ ...entry, source: 'seed' as const, createdAt }))).onConflictDoNothing().run();
    this.fillKoreanTitles();
  }

  /** 한국 제목을 준비하기 전에 가져온 작품 중 아직 한글이 없는 제목을 고친다. 관리자가 한글로 고친 제목은 건드리지 않는다. */
  private fillKoreanTitles() {
    for (const row of this.db.select().from(anime).where(eq(anime.source, 'anilist')).all()) {
      const korean = row.anilistId === null ? undefined : koreanTitles[row.anilistId];
      if (korean && !/\p{Script=Hangul}/u.test(row.title)) this.updateTitle(row.slug, korean);
    }
  }

  private select() {
    return this.db.select({ anime, quizSlug: quizzes.animeSlug }).from(anime).leftJoin(quizzes, eq(quizzes.animeSlug, anime.slug)).$dynamic();
  }

  /** 기본 작품이 먼저, 가져온 작품은 가져온 순서대로 */
  list(): Anime[] {
    return this.select().orderBy(sql`anime.rowid`).all().map((row) => toAnime(row.anime, row.quizSlug));
  }

  find(slug: string): Anime | null {
    const row = this.select().where(eq(anime.slug, slug)).get();
    return row ? toAnime(row.anime, row.quizSlug) : null;
  }

  require(slug: string): Anime {
    const found = this.find(slug);
    if (!found) throw new NotFoundException('작품을 찾을 수 없어요.');
    return found;
  }

  /** anilistId → slug (이미 가져온 작품인지 표시할 때 쓴다) */
  slugsByAnilistId(ids: number[]): Map<number, string> {
    const rows = this.db.select().from(anime).where(inArray(anime.anilistId, ids)).all();
    return new Map(rows.map((row) => [row.anilistId!, row.slug]));
  }

  anilistIdsToRefresh(): number[] {
    return this.db.select().from(anime).where(eq(anime.source, 'anilist')).orderBy(sql`rowid`).all().map((row) => row.anilistId!);
  }

  /** 새 작품이면 추가하고, 이미 있으면 그대로 돌려준다. */
  import(data: AnimeImport, addedBy: string | null = null): Anime {
    const existing = this.slugsByAnilistId([data.anilistId]).get(data.anilistId);
    if (existing) return this.require(existing);

    this.db.delete(removedAnime).where(eq(removedAnime.anilistId, data.anilistId)).run();
    const base = slugify(data.romajiTitle) || 'anime';
    const slug = this.find(base) ? `${base}-${data.anilistId}` : base;
    const { romajiTitle: _, ...entry } = data;
    this.db.insert(anime).values({ ...entry, slug, source: 'anilist', createdAt: new Date().toISOString(), addedBy }).run();
    const quiz = preparedWorks[data.anilistId]?.quiz;
    if (quiz) {
      this.db.insert(quizzes).values({ animeSlug: slug, questions: quiz, updatedAt: new Date().toISOString() }).onConflictDoNothing().run();
    }
    return this.require(slug);
  }

  /** 제목을 한국어로 다듬을 때 쓴다. 새로고침해도 유지된다. */
  updateTitle(slug: string, title: string) {
    this.db.update(anime).set({ title }).where(eq(anime.slug, slug)).run();
  }

  /** 이 계정이 최근 24시간 동안 추가한 작품 수 */
  addedInLastDay(accountId: string): number {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    return this.db.select({ count: count() }).from(anime).where(and(eq(anime.addedBy, accountId), gt(anime.createdAt, since))).get()!.count;
  }

  /** 탈퇴한 회원이 추가한 작품은 남기고 누가 추가했는지만 지운다. */
  forgetContributor(accountId: string) {
    this.db.update(anime).set({ addedBy: null }).where(eq(anime.addedBy, accountId)).run();
  }

  /** 회원이 추가한 작품의 slug → 닉네임 */
  contributors(): Map<string, string> {
    const rows = this.db.select({ slug: anime.slug, nickname: accounts.nickname }).from(anime).innerJoin(accounts, eq(accounts.id, anime.addedBy)).all();
    return new Map(rows.map((row) => [row.slug, row.nickname]));
  }

  removedIds(): Set<number> {
    return new Set(this.db.select().from(removedAnime).all().map((row) => row.anilistId));
  }

  remove(slug: string) {
    const imported = this.db.select().from(anime).where(and(eq(anime.slug, slug), eq(anime.source, 'anilist'))).get();
    if (imported?.anilistId) this.db.insert(removedAnime).values({ anilistId: imported.anilistId }).onConflictDoNothing().run();
    this.db.delete(quizzes).where(eq(quizzes.animeSlug, slug)).run();
    this.db.delete(watchlist).where(eq(watchlist.animeSlug, slug)).run();
    this.db.delete(anime).where(and(eq(anime.slug, slug), eq(anime.source, 'anilist'))).run();
  }

  /**
   * 방영 중인 작품의 화수처럼 바뀌는 값만 갱신한다.
   * 제목·줄거리는 나중에 직접 다듬을 수 있게 덮어쓰지 않는다.
   */
  refresh(data: AnimeImport): boolean {
    const { episodeCount, cover, year, genres } = data;
    return this.db.update(anime).set({ episodeCount, cover, year, genres }).where(and(
      eq(anime.anilistId, data.anilistId), eq(anime.source, 'anilist'),
      or(ne(anime.episodeCount, episodeCount), ne(anime.cover, cover), ne(anime.year, year), ne(anime.genres, genres)),
    )).run().changes > 0;
  }
}
