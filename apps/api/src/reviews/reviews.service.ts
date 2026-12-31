import { Injectable } from '@nestjs/common';
import { and, count, desc, eq, ne, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { Account, AnimeBadge, LatestReview, Review, ScoreSummary } from '@cutlog/contracts';
import { sampleReviews } from '../anime/catalog';
import { badgeFromScore } from '../quiz/badges.service';
import { CutlogDatabase } from '../common/database';
import { comments, likes, reviews } from '../common/schema';

type ReviewRow = typeof reviews.$inferSelect & { commentCount: number; likeCount: number };

export interface ReviewInput {
  rating: number;
  comment: string;
  spoiler: boolean;
}

function toReview(row: ReviewRow): Review {
  return {
    id: row.id,
    nickname: row.nickname,
    rating: row.rating,
    comment: row.comment,
    spoiler: row.spoiler,
    sample: row.sample,
    updatedAt: row.updatedAt,
    badge: row.badgeScore !== null && row.badgeTotal !== null ? badgeFromScore(row.badgeScore, row.badgeTotal) : null,
    commentCount: row.commentCount,
    likeCount: row.likeCount,
  };
}

const toLatest = (row: ReviewRow) => ({ ...toReview(row), animeSlug: row.animeSlug, episode: row.episode });

/** 이 회원이 이 자리(작품이나 회차)에 쓴 리뷰 */
const written = (slug: string, episode: number, account: Account) =>
  and(eq(reviews.animeSlug, slug), eq(reviews.episode, episode), eq(reviews.viewerId, `account:${account.id}`));

@Injectable()
export class ReviewsService {
  private readonly db: CutlogDatabase['db'];

  constructor(storage: CutlogDatabase) {
    this.db = storage.db;
    // 예시 감상은 새 DB에 한 번만 넣는다. 켤 때마다 넣으면 관리자가 지운 것이 되살아난다.
    if (storage.isNew && process.env.SEED_SAMPLE_REVIEWS !== 'false') this.seed();
  }

  private select() {
    return this.db.select({
      review: reviews,
      commentCount: this.db.$count(comments, and(eq(comments.kind, 'reviews'), eq(comments.targetId, reviews.id), eq(comments.deleted, false))),
      likeCount: this.db.$count(likes, and(eq(likes.kind, 'reviews'), eq(likes.targetId, reviews.id))),
    }).from(reviews).$dynamic();
  }

  summaries(episode?: number): Map<string, ScoreSummary> {
    const rows = this.db.select({
      slug: reviews.animeSlug, episode: reviews.episode, average: sql<number>`ROUND(AVG(${reviews.rating}), 1)`, count: count(),
    }).from(reviews).where(episode === undefined ? undefined : eq(reviews.episode, episode)).groupBy(reviews.animeSlug, reviews.episode).all();
    return new Map(rows.map((row) => [`${row.slug}/${row.episode}`, { average: row.average, count: row.count }]));
  }

  /** 작품별 리뷰 수 (작품 전체와 모든 회차를 합쳐서) */
  countsByAnime(): Map<string, number> {
    const rows = this.db.select({ slug: reviews.animeSlug, count: count() }).from(reviews).groupBy(reviews.animeSlug).all();
    return new Map(rows.map((row) => [row.slug, row.count]));
  }

  list(slug: string, episode: number): Review[] {
    return this.select().where(and(eq(reviews.animeSlug, slug), eq(reviews.episode, episode), ne(reviews.comment, '')))
      .orderBy(desc(reviews.updatedAt), desc(reviews.id)).limit(50).all().map(({ review, ...counts }) => toReview({ ...review, ...counts }));
  }

  latest(): Omit<LatestReview, 'animeTitle'>[] {
    return this.select().where(ne(reviews.comment, '')).orderBy(desc(reviews.updatedAt), desc(reviews.id)).limit(6).all()
      .map(({ review, ...counts }) => toLatest({ ...review, ...counts }));
  }

  find(id: string): Omit<LatestReview, 'animeTitle'> | null {
    const row = this.select().where(eq(reviews.id, id)).get();
    return row ? toLatest({ ...row.review, commentCount: row.commentCount, likeCount: row.likeCount }) : null;
  }

  /** 이 계정이 남긴 리뷰 (감상 없이 평점만 남긴 것도 포함) */
  mine(slug: string, episode: number, account: Account): Review | null {
    const row = this.select().where(written(slug, episode, account)).get();
    return row ? toReview({ ...row.review, commentCount: row.commentCount, likeCount: row.likeCount }) : null;
  }

  /** 쓴 회원의 id. 샘플 리뷰면 null */
  author(id: string): string | null {
    return this.db.select().from(reviews).where(eq(reviews.id, id)).get()?.accountId ?? null;
  }

  removeById(id: string) {
    this.db.delete(reviews).where(eq(reviews.id, id)).run();
  }

  removeAllBy(accountId: string) {
    this.db.delete(reviews).where(eq(reviews.accountId, accountId)).run();
  }

  remove(slug: string, episode: number, account: Account): boolean {
    return this.db.delete(reviews).where(written(slug, episode, account)).run().changes > 0;
  }

  /**
   * 처음 쓸 때는 지금 뱃지를 함께 저장하고, 수정할 때는 내용만 바꾼다.
   * 그래서 나중에 뱃지가 올라가도 리뷰에는 처음 쓴 그때의 뱃지가 계속 남는다.
   */
  save(slug: string, episode: number, account: Account, badge: AnimeBadge | null, review: ReviewInput): Review {
    const content = {
      nickname: account.nickname, rating: review.rating, comment: review.comment, spoiler: review.spoiler, updatedAt: new Date().toISOString(),
    };
    this.db.insert(reviews).values({
      id: randomUUID(), animeSlug: slug, episode, viewerId: `account:${account.id}`, accountId: account.id, sample: false,
      badgeScore: badge?.score, badgeTotal: badge?.total, ...content,
    }).onConflictDoUpdate({ target: [reviews.animeSlug, reviews.episode, reviews.viewerId], set: content }).run();
    const saved = this.mine(slug, episode, account);
    if (!saved) throw new Error('Review was not stored');
    return saved;
  }

  private seed() {
    this.db.insert(reviews).values(sampleReviews.map(([animeSlug, episode, nickname, rating, comment], index) => ({
      id: `sample-${index + 1}`, viewerId: `sample-${index + 1}`, animeSlug, episode, nickname, rating, comment, spoiler: false, sample: true,
      updatedAt: new Date(Date.UTC(2025, 0, 14 - index)).toISOString(),
    }))).onConflictDoNothing().run();
  }
}
