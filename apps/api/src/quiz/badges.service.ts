import { Injectable } from '@nestjs/common';
import type { AnimeBadge, EarnedBadge, Ranking, RankingEntry } from '@cutlog/contracts';
import { CatalogService } from '../anime/catalog.service';
import { CutlogDatabase } from '../common/database';

interface BadgeRow {
  anime_slug: string;
  score: number;
  total: number;
  earned_at: string;
}

export function badgeFromScore(score: number, total: number): AnimeBadge {
  let tier: AnimeBadge['tier'] = 'participant';
  if (score === total) tier = 'gold';
  else if (score / total >= 0.6) tier = 'silver';
  else if (score > 0) tier = 'bronze';
  return { score, total, tier };
}

@Injectable()
export class BadgesService {
  constructor(private readonly storage: CutlogDatabase, private readonly catalog: CatalogService) {}

  get(accountId: string, slug: string): AnimeBadge | null {
    const row = this.storage.connection.prepare(`
      SELECT score, total FROM quiz_badges WHERE account_id = ? AND anime_slug = ?
    `).get(accountId, slug) as unknown as Pick<BadgeRow, 'score' | 'total'> | undefined;
    return row ? badgeFromScore(row.score, row.total) : null;
  }

  list(accountId: string): EarnedBadge[] {
    const rows = this.storage.connection.prepare(`
      SELECT anime_slug, score, total, earned_at FROM quiz_badges
      WHERE account_id = ? ORDER BY earned_at DESC, anime_slug
    `).all(accountId) as unknown as BadgeRow[];
    return rows.flatMap((row) => {
      const anime = this.catalog.find(row.anime_slug);
      return anime ? [{
        ...badgeFromScore(row.score, row.total),
        animeSlug: anime.slug,
        animeTitle: anime.title,
        cover: anime.cover,
        earnedAt: row.earned_at,
      }] : [];
    });
  }

  /**
   * 덕력 순위: 작품마다 최고 기록만 세서 맞힌 문제 하나에 10점, 다 맞히면 30점을 더한다.
   * 같은 점수면 먼저 도달한 사람이 앞선다.
   */
  ranking(viewerId: string | null): Ranking {
    const rows = this.storage.connection.prepare(`
      SELECT accounts.id, accounts.nickname, COUNT(*) AS quizzes, SUM(score = total) AS golds,
        SUM(score * 10 + (score = total) * 30) AS score
      FROM quiz_badges JOIN accounts ON accounts.id = quiz_badges.account_id
      WHERE anime_slug IN (SELECT slug FROM anime)
      GROUP BY accounts.id HAVING SUM(score) > 0
      ORDER BY score DESC, MAX(earned_at), accounts.id
    `).all() as unknown as (Omit<RankingEntry, 'rank' | 'mine'> & { id: string })[];
    const entries = rows.map(({ id, nickname, quizzes, golds, score }, index) => ({
      rank: index + 1, nickname, score, golds, quizzes, mine: id === viewerId,
    }));
    return { entries: entries.slice(0, 50), me: entries.find((entry) => entry.mine) ?? null };
  }

  award(accountId: string, slug: string, score: number, total: number): AnimeBadge {
    this.storage.connection.prepare(`
      INSERT INTO quiz_badges (account_id, anime_slug, score, total, earned_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (account_id, anime_slug) DO UPDATE SET
        score = excluded.score, total = excluded.total, earned_at = excluded.earned_at
      WHERE excluded.score * quiz_badges.total > quiz_badges.score * excluded.total
    `).run(accountId, slug, score, total, new Date().toISOString());
    const badge = this.get(accountId, slug);
    if (!badge) throw new Error('Quiz badge was not stored');
    return badge;
  }
}
