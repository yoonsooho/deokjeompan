import { Injectable } from '@nestjs/common';
import type { Report, ReportKind } from '@cutlog/contracts';
import { BoardService } from './board.service';
import { CutlogDatabase } from '../common/database';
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
      if (!comment || comment.deleted) return null;
      const row = this.storage.connection.prepare('SELECT comments.body, accounts.nickname FROM comments JOIN accounts ON accounts.id = comments.account_id WHERE comments.id = ?')
        .get(id) as unknown as { body: string; nickname: string };
      return { authorId: comment.account_id, nickname: row.nickname, excerpt: row.body.slice(0, excerptLength), link: { kind: comment.kind, id: comment.target_id } };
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
    this.storage.connection.prepare('INSERT INTO reports (kind, target_id, account_id, reason, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING')
      .run(kind, id, accountId, reason, new Date().toISOString());
  }

  /** 많이 신고된 순서. 그 사이 지워진 대상의 신고는 정리한다. */
  list(): Report[] {
    const rows = this.storage.connection.prepare(`
      SELECT kind, target_id, COUNT(*) AS count, json_group_array(DISTINCT reason) AS reasons, MAX(created_at) AS latest
      FROM reports GROUP BY kind, target_id ORDER BY count DESC, latest DESC
    `).all() as unknown as { kind: ReportKind; target_id: string; count: number; reasons: string; latest: string }[];
    return rows.flatMap((row) => {
      const target = this.target(row.kind, row.target_id);
      if (!target) {
        this.dismiss(row.kind, row.target_id);
        return [];
      }
      const { nickname, excerpt, link } = target;
      return [{ kind: row.kind, id: row.target_id, count: row.count, reasons: JSON.parse(row.reasons) as string[], latest: row.latest, nickname, excerpt, link }];
    });
  }

  dismiss(kind: ReportKind, id: string) {
    this.storage.connection.prepare('DELETE FROM reports WHERE kind = ? AND target_id = ?').run(kind, id);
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
