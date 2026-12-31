import { Injectable } from '@nestjs/common';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { Report, ReportKind } from '@cutlog/contracts';
import { BoardService } from './board.service';
import { CutlogDatabase } from '../common/database';
import { accounts, reports } from '../common/schema';
import { ReviewsService } from '../reviews/reviews.service';

/** 관리자가 볼 때 내용이 이 길이보다 길면 줄인다. 전체는 링크에서 본다. */
const excerptLength = 300;

/** 회원이 부적절한 리뷰·글·댓글을 알리고, 관리자가 모아서 처리한다. */
@Injectable()
export class ReportsService {
  constructor(
    private readonly storage: CutlogDatabase,
    private readonly board: BoardService,
    private readonly reviews: ReviewsService,
  ) {}

  /** 신고할 대상. 이미 지워졌으면 null */
  target(kind: ReportKind, id: string): (Pick<Report, 'nickname' | 'excerpt' | 'link'> & { authorId: string | null }) | null {
    if (kind === 'comments') {
      const comment = this.board.findComment(id);
      if (!comment) return null;
      const { nickname } = this.storage.db.select().from(accounts).where(eq(accounts.id, comment.accountId)).get()!;
      return { authorId: comment.accountId, nickname, excerpt: comment.body.slice(0, excerptLength), link: { kind: comment.kind, id: comment.targetId } };
    }
    const item = this.board.find(kind, id);
    if (!item) return null;
    return {
      authorId: kind === 'posts' ? this.board.postAuthor(id) : this.reviews.author(id),
      nickname: item.nickname,
      excerpt: (item.kind === 'posts' ? `${item.title}\n${item.body}` : item.comment || `평점 ${item.rating}점`).slice(0, excerptLength),
      link: { kind, id },
    };
  }

  /** 한 사람이 같은 대상을 여러 번 신고해도 한 번으로 센다. */
  add(kind: ReportKind, id: string, accountId: string, reason: string) {
    this.storage.db.insert(reports).values({ kind, targetId: id, accountId, reason, createdAt: new Date().toISOString() })
      .onConflictDoNothing().run();
  }

  /** 많이 신고된 순서. 그 사이 지워진 대상의 신고는 정리한다. */
  list(): Report[] {
    const count = sql<number>`COUNT(*)`;
    const latest = sql<string>`MAX(${reports.createdAt})`;
    const rows = this.storage.db.select({
      kind: reports.kind, targetId: reports.targetId, count, latest, reasons: sql<string>`json_group_array(DISTINCT ${reports.reason})`,
    }).from(reports).groupBy(reports.kind, reports.targetId).orderBy(desc(count), desc(latest)).all();
    return rows.flatMap((row) => {
      const target = this.target(row.kind, row.targetId);
      if (!target) {
        this.dismiss(row.kind, row.targetId);
        return [];
      }
      const { nickname, excerpt, link } = target;
      return [{ kind: row.kind, id: row.targetId, count: row.count, reasons: JSON.parse(row.reasons) as string[], latest: row.latest, nickname, excerpt, link }];
    });
  }

  dismiss(kind: ReportKind, id: string) {
    this.storage.db.delete(reports).where(and(eq(reports.kind, kind), eq(reports.targetId, id))).run();
  }

  /** 신고된 내용을 지우고 신고를 닫는다. */
  removeTarget(kind: ReportKind, id: string) {
    if (kind === 'posts') this.board.removePost(id);
    else if (kind === 'reviews') this.reviews.removeById(id);
    else {
      const comment = this.board.findComment(id);
      if (comment) this.board.removeComment(comment);
    }
    this.dismiss(kind, id);
  }
}
