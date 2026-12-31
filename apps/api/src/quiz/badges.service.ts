import { Injectable } from '@nestjs/common';
import type { AnimeBadge, EarnedBadge, Ranking } from '@cutlog/contracts';
import { and, asc, desc, eq, inArray, max, sql } from 'drizzle-orm';
import { CatalogService } from '../anime/catalog.service';
import { CutlogDatabase } from '../common/database';
import { accounts, anime as animeTable, quizBadges } from '../common/schema';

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
    const row = this.storage.db.select().from(quizBadges)
      .where(and(eq(quizBadges.accountId, accountId), eq(quizBadges.animeSlug, slug))).get();
    return row ? badgeFromScore(row.score, row.total) : null;
  }

  list(accountId: string): EarnedBadge[] {
    const rows = this.storage.db.select().from(quizBadges).where(eq(quizBadges.accountId, accountId))
      .orderBy(desc(quizBadges.earnedAt), quizBadges.animeSlug).all();
    return rows.flatMap((row) => {
      const anime = this.catalog.find(row.animeSlug);
      return anime ? [{
        ...badgeFromScore(row.score, row.total),
        animeSlug: anime.slug,
        animeTitle: anime.title,
        cover: anime.cover,
        earnedAt: row.earnedAt,
      }] : [];
    });
  }

  /**
   * 덕력 순위: 작품마다 최고 기록만 세서 맞힌 문제 하나에 10점, 다 맞히면 30점을 더한다.
   * 같은 점수면 먼저 도달한 사람이 앞선다.
   */
  ranking(viewerId: string | null): Ranking {
    const { db } = this.storage;
    const { score: correct, total } = quizBadges;
    const points = sql<number>`SUM(${correct} * 10 + (${correct} = ${total}) * 30)`;
    const rows = db.select({
      id: accounts.id, nickname: accounts.nickname, quizzes: sql<number>`COUNT(*)`,
      golds: sql<number>`SUM(${correct} = ${total})`, score: points,
    }).from(quizBadges).innerJoin(accounts, eq(accounts.id, quizBadges.accountId))
      .where(inArray(quizBadges.animeSlug, db.select({ slug: animeTable.slug }).from(animeTable)))
      .groupBy(accounts.id).having(sql`SUM(${correct}) > 0`)
      .orderBy(desc(points), asc(max(quizBadges.earnedAt)), accounts.id).all();
    const entries = rows.map(({ id, nickname, quizzes, golds, score }, index) => ({
      rank: index + 1, nickname, score, golds, quizzes, mine: id === viewerId,
    }));
    return { entries: entries.slice(0, 50), me: entries.find((entry) => entry.mine) ?? null };
  }

  award(accountId: string, slug: string, score: number, total: number): AnimeBadge {
    const record = { score, total, earnedAt: new Date().toISOString() };
    this.storage.db.insert(quizBadges).values({ accountId, animeSlug: slug, ...record }).onConflictDoUpdate({
      target: [quizBadges.accountId, quizBadges.animeSlug], set: record,
      // 전보다 잘했을 때만 바꾼다.
      setWhere: sql`${score} * ${quizBadges.total} > ${quizBadges.score} * ${total}`,
    }).run();
    const badge = this.get(accountId, slug);
    if (!badge) throw new Error('Quiz badge was not stored');
    return badge;
  }
}
