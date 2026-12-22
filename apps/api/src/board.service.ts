import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Account, BoardComment, BoardItem, BoardKind, BoardPage, BoardPost } from '@cutlog/contracts';
import { CatalogService } from './catalog.service';
import { CutlogDatabase } from './database';
import { ReviewsService } from './reviews.service';

const pageSize = 20;

export interface BoardFilter {
  /** 없으면 리뷰와 자유게시판 글을 합쳐서 */
  kind?: BoardKind;
  anime?: string;
  /** 0은 작품 전체 감상 */
  episode?: number;
  page: number;
}

interface PostRow {
  id: string;
  account_id: string;
  nickname: string;
  title: string;
  body: string;
  created_at: string;
  edited_at: string | null;
  comment_count: number;
}

const selectPost = `
  SELECT posts.*, accounts.nickname,
    (SELECT COUNT(*) FROM comments WHERE kind = 'posts' AND target_id = posts.id) AS comment_count
  FROM posts JOIN accounts ON accounts.id = posts.account_id
`;

function toPost(row: PostRow): BoardPost {
  return {
    kind: 'posts', id: row.id, nickname: row.nickname, title: row.title, body: row.body,
    createdAt: row.created_at, editedAt: row.edited_at, commentCount: row.comment_count,
  };
}

/** 게시판: 애니 리뷰와 자유게시판 글을 한 목록으로 보여주고, 둘 다 댓글을 달 수 있게 한다. */
@Injectable()
export class BoardService {
  private readonly database: CutlogDatabase['connection'];

  constructor(storage: CutlogDatabase, private readonly reviews: ReviewsService, private readonly catalog: CatalogService) {
    this.database = storage.connection;
  }

  list({ kind, anime, episode, page }: BoardFilter): BoardPage {
    const sources: string[] = [];
    const values: (string | number)[] = [];
    if (kind !== 'posts') {
      // 평점만 남긴 리뷰는 읽을 글이 없으니 뺀다.
      let where = "comment <> '' AND anime_slug IN (SELECT slug FROM anime)";
      if (anime) { where += ' AND anime_slug = ?'; values.push(anime); }
      if (anime && episode !== undefined) { where += ' AND episode = ?'; values.push(episode); }
      sources.push(`SELECT 'reviews' AS kind, id, updated_at AS at FROM reviews WHERE ${where}`);
    }
    if (kind !== 'reviews') sources.push("SELECT 'posts' AS kind, id, created_at AS at FROM posts");
    const union = sources.join(' UNION ALL ');

    const { total } = this.database.prepare(`SELECT COUNT(*) AS total FROM (${union})`).get(...values) as unknown as { total: number };
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    const current = Math.min(page, pageCount);
    const rows = this.database.prepare(`${union} ORDER BY at DESC, id DESC LIMIT ? OFFSET ?`)
      .all(...values, pageSize, (current - 1) * pageSize) as unknown as { kind: BoardKind; id: string }[];
    return {
      items: rows.flatMap((row) => this.find(row.kind, row.id) ?? []),
      total, page: current, pageCount,
    };
  }

  find(kind: BoardKind, id: string): BoardItem | null {
    if (kind === 'posts') {
      const row = this.database.prepare(`${selectPost} WHERE posts.id = ?`).get(id) as unknown as PostRow | undefined;
      return row ? toPost(row) : null;
    }
    const review = this.reviews.find(id);
    const anime = review && this.catalog.find(review.animeSlug);
    return anime ? { kind: 'reviews', ...review, animeTitle: anime.title } : null;
  }

  /** 자유게시판 글을 쓴 계정 id. 글이 없으면 null */
  postAuthor(id: string): string | null {
    const row = this.database.prepare('SELECT account_id FROM posts WHERE id = ?').get(id) as unknown as Pick<PostRow, 'account_id'> | undefined;
    return row?.account_id ?? null;
  }

  createPost(account: Account, title: string, body: string): string {
    const id = randomUUID();
    this.database.prepare('INSERT INTO posts (id, account_id, title, body, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, account.id, title, body, new Date().toISOString());
    return id;
  }

  updatePost(id: string, title: string, body: string) {
    this.database.prepare('UPDATE posts SET title = ?, body = ?, edited_at = ? WHERE id = ?')
      .run(title, body, new Date().toISOString(), id);
  }

  removePost(id: string) {
    this.database.prepare('DELETE FROM posts WHERE id = ?').run(id);
  }

  comments(kind: BoardKind, id: string, viewer: Account | null, admin: boolean): BoardComment[] {
    const rows = this.database.prepare(`
      SELECT comments.id, comments.account_id, comments.body, comments.created_at, accounts.nickname
      FROM comments JOIN accounts ON accounts.id = comments.account_id
      WHERE kind = ? AND target_id = ? ORDER BY comments.created_at, comments.rowid
    `).all(kind, id) as unknown as { id: string; account_id: string; body: string; created_at: string; nickname: string }[];
    return rows.map((row) => ({
      id: row.id, nickname: row.nickname, body: row.body, createdAt: row.created_at,
      canDelete: admin || row.account_id === viewer?.id,
    }));
  }

  addComment(kind: BoardKind, targetId: string, account: Account, body: string): string {
    const id = randomUUID();
    this.database.prepare('INSERT INTO comments (id, kind, target_id, account_id, body, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, kind, targetId, account.id, body, new Date().toISOString());
    return id;
  }

  commentAuthor(id: string): string | null {
    const row = this.database.prepare('SELECT account_id FROM comments WHERE id = ?').get(id) as unknown as { account_id: string } | undefined;
    return row?.account_id ?? null;
  }

  removeComment(id: string) {
    this.database.prepare('DELETE FROM comments WHERE id = ?').run(id);
  }
}
