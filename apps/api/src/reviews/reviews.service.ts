import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Account, AnimeBadge, LatestReview, Review, ScoreSummary } from '@cutlog/contracts';
import { sampleReviews } from '../anime/catalog';
import { badgeFromScore } from '../quiz/badges.service';
import { CutlogDatabase } from '../common/database';

interface ReviewRow {
  id: string;
  anime_slug: string;
  episode: number;
  nickname: string;
  rating: number;
  comment: string;
  spoiler: number;
  sample: number;
  updated_at: string;
  badge_score?: number | null;
  badge_total?: number | null;
  comment_count: number;
  like_count: number;
}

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
    spoiler: Boolean(row.spoiler),
    sample: Boolean(row.sample),
    updatedAt: row.updated_at,
    badge: row.badge_score != null && row.badge_total != null
      ? badgeFromScore(row.badge_score, row.badge_total)
      : null,
    commentCount: row.comment_count,
    likeCount: row.like_count,
  };
}

// 뱃지는 리뷰를 처음 쓴 그때의 뱃지를 리뷰에 함께 저장해 둔다(badge_score, badge_total).
// 나중에 퀴즈를 다시 풀어 뱃지가 올라가도 예전 리뷰의 뱃지는 바뀌지 않는다.
const reviewsWithBadges = `
  SELECT reviews.*, (SELECT COUNT(*) FROM comments WHERE kind = 'reviews' AND target_id = reviews.id AND deleted = 0) AS comment_count,
    (SELECT COUNT(*) FROM likes WHERE kind = 'reviews' AND target_id = reviews.id) AS like_count
  FROM reviews
`;

@Injectable()
export class ReviewsService {
  private readonly database: CutlogDatabase['connection'];

  constructor(storage: CutlogDatabase) {
    this.database = storage.connection;
    // 예시 감상은 새 DB에 한 번만 넣는다. 켤 때마다 넣으면 관리자가 지운 것이 되살아난다.
    const fresh = !this.database.prepare("SELECT 1 FROM sqlite_master WHERE name = 'reviews'").get();
    this.database.exec('BEGIN IMMEDIATE');
    try {
      this.database.exec(`
        CREATE TABLE IF NOT EXISTS reviews (
          id TEXT PRIMARY KEY,
          anime_slug TEXT NOT NULL,
          episode INTEGER NOT NULL CHECK (episode >= 0),
          viewer_id TEXT NOT NULL,
          account_id TEXT REFERENCES accounts(id),
          nickname TEXT NOT NULL,
          rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 10),
          comment TEXT NOT NULL,
          spoiler INTEGER NOT NULL CHECK (spoiler IN (0, 1)),
          sample INTEGER NOT NULL CHECK (sample IN (0, 1)),
          updated_at TEXT NOT NULL,
          badge_score INTEGER,
          badge_total INTEGER,
          UNIQUE (anime_slug, episode, viewer_id)
        ) STRICT;
        CREATE INDEX IF NOT EXISTS reviews_latest ON reviews (updated_at DESC, id DESC);
        CREATE TRIGGER IF NOT EXISTS reviews_delete_comments AFTER DELETE ON reviews
          BEGIN DELETE FROM comments WHERE kind = 'reviews' AND target_id = OLD.id; END;
        CREATE TRIGGER IF NOT EXISTS reviews_delete_likes AFTER DELETE ON reviews
          BEGIN DELETE FROM likes WHERE kind = 'reviews' AND target_id = OLD.id; END;
      `);
      const columns = this.database.prepare('PRAGMA table_info(reviews)').all();
      if (!columns.some((column) => column.name === 'account_id')) {
        this.database.exec('ALTER TABLE reviews ADD COLUMN account_id TEXT REFERENCES accounts(id)');
      }
      if (!columns.some((column) => column.name === 'badge_score')) {
        // 뱃지를 리뷰에 저장하기 전에 쓴 리뷰는 당시 뱃지를 알 수 없으니, 지금 가진 뱃지로 한 번 채워 둔다.
        this.database.exec(`
          ALTER TABLE reviews ADD COLUMN badge_score INTEGER;
          ALTER TABLE reviews ADD COLUMN badge_total INTEGER;
          UPDATE reviews SET
            badge_score = (SELECT score FROM quiz_badges WHERE quiz_badges.account_id = reviews.account_id AND quiz_badges.anime_slug = reviews.anime_slug),
            badge_total = (SELECT total FROM quiz_badges WHERE quiz_badges.account_id = reviews.account_id AND quiz_badges.anime_slug = reviews.anime_slug)
          WHERE account_id IS NOT NULL;
        `);
      }
      this.database.exec('COMMIT');
    } catch (error) {
      this.database.exec('ROLLBACK');
      throw error;
    }
    if (fresh && process.env.SEED_SAMPLE_REVIEWS !== 'false') this.seed();
  }

  summaries(episode?: number) {
    const select = 'SELECT anime_slug, episode, ROUND(AVG(rating), 1) AS average, COUNT(*) AS count FROM reviews';
    const rows = (episode === undefined
      ? this.database.prepare(`${select} GROUP BY anime_slug, episode`).all()
      : this.database.prepare(`${select} WHERE episode = ? GROUP BY anime_slug, episode`).all(episode)
    ) as unknown as (ScoreSummary & { anime_slug: string; episode: number })[];
    return new Map(rows.map((row) => [
      `${row.anime_slug}/${row.episode}`,
      { average: row.average, count: row.count },
    ]));
  }

  /** 작품별 리뷰 수 (작품 전체와 모든 회차를 합쳐서) */
  countsByAnime(): Map<string, number> {
    const rows = this.database.prepare('SELECT anime_slug, COUNT(*) AS count FROM reviews GROUP BY anime_slug').all() as
      unknown as { anime_slug: string; count: number }[];
    return new Map(rows.map((row) => [row.anime_slug, row.count]));
  }

  list(slug: string, episode: number): Review[] {
    const rows = this.database.prepare(`
      ${reviewsWithBadges} WHERE reviews.anime_slug = ? AND reviews.episode = ? AND reviews.comment <> ''
      ORDER BY reviews.updated_at DESC, reviews.id DESC LIMIT 50
    `).all(slug, episode) as unknown as ReviewRow[];
    return rows.map(toReview);
  }

  latest(): Omit<LatestReview, 'animeTitle'>[] {
    const rows = this.database.prepare(`
      ${reviewsWithBadges} WHERE reviews.comment <> ''
      ORDER BY reviews.updated_at DESC, reviews.id DESC LIMIT 6
    `).all() as unknown as ReviewRow[];
    return rows.map((row) => ({ ...toReview(row), animeSlug: row.anime_slug, episode: row.episode }));
  }

  find(id: string): Omit<LatestReview, 'animeTitle'> | null {
    const row = this.database.prepare(`${reviewsWithBadges} WHERE reviews.id = ?`).get(id) as unknown as ReviewRow | undefined;
    return row ? { ...toReview(row), animeSlug: row.anime_slug, episode: row.episode } : null;
  }

  /** 이 계정이 남긴 리뷰 (감상 없이 평점만 남긴 것도 포함) */
  mine(slug: string, episode: number, account: Account): Review | null {
    const row = this.database.prepare(`
      ${reviewsWithBadges} WHERE reviews.anime_slug = ? AND reviews.episode = ? AND reviews.viewer_id = ?
    `).get(slug, episode, `account:${account.id}`) as unknown as ReviewRow | undefined;
    return row ? toReview(row) : null;
  }

  /** 쓴 회원의 id. 샘플 리뷰면 null */
  author(id: string): string | null {
    const row = this.database.prepare('SELECT account_id FROM reviews WHERE id = ?').get(id) as { account_id: string | null } | undefined;
    return row?.account_id ?? null;
  }

  removeById(id: string) {
    this.database.prepare('DELETE FROM reviews WHERE id = ?').run(id);
  }

  removeAllBy(accountId: string) {
    this.database.prepare('DELETE FROM reviews WHERE account_id = ?').run(accountId);
  }

  remove(slug: string, episode: number, account: Account): boolean {
    const result = this.database.prepare(`
      DELETE FROM reviews WHERE anime_slug = ? AND episode = ? AND viewer_id = ?
    `).run(slug, episode, `account:${account.id}`);
    return Number(result.changes) > 0;
  }

  /**
   * 처음 쓸 때는 지금 뱃지를 함께 저장하고, 수정할 때는 내용만 바꾼다.
   * 그래서 리뷰에는 처음 쓴 그때의 뱃지가 계속 남는다.
   */
  save(slug: string, episode: number, account: Account, badge: AnimeBadge | null, review: ReviewInput): Review {
    this.database.prepare(`
      INSERT INTO reviews (id, anime_slug, episode, viewer_id, account_id, nickname, rating, comment, spoiler, sample, updated_at, badge_score, badge_total)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
      ON CONFLICT (anime_slug, episode, viewer_id) DO UPDATE SET
        nickname = excluded.nickname, rating = excluded.rating, comment = excluded.comment,
        spoiler = excluded.spoiler, updated_at = excluded.updated_at
    `).run(
      randomUUID(), slug, episode, `account:${account.id}`, account.id, account.nickname, review.rating,
      review.comment, Number(review.spoiler), new Date().toISOString(), badge?.score ?? null, badge?.total ?? null,
    );
    const saved = this.mine(slug, episode, account);
    if (!saved) throw new Error('Review was not stored');
    return saved;
  }

  private seed() {
    const insert = this.database.prepare(`
      INSERT INTO reviews (id, anime_slug, episode, viewer_id, nickname, rating, comment, spoiler, sample, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1, ?)
      ON CONFLICT (id) DO NOTHING
    `);
    this.database.exec('BEGIN IMMEDIATE');
    try {
      sampleReviews.forEach(([slug, episode, nickname, rating, comment], index) => {
        const id = `sample-${index + 1}`;
        const timestamp = new Date(Date.UTC(2025, 0, 14 - index)).toISOString();
        insert.run(id, slug, episode, id, nickname, rating, comment, timestamp);
      });
      this.database.exec('COMMIT');
    } catch (error) {
      this.database.exec('ROLLBACK');
      throw error;
    }
  }
}
