import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Account, BoardComment, BoardItem, BoardKind, BoardPage, BoardPost, Notification, ReviewLikers } from '@cutlog/contracts';
import { CatalogService } from '../anime/catalog.service';
import { CutlogDatabase } from '../common/database';
import { ReviewsService } from '../reviews/reviews.service';

const pageSize = 20;

export interface BoardFilter {
  /** 없으면 리뷰와 자유게시판 글을 합쳐서 */
  kind?: BoardKind;
  anime?: string;
  /** 0은 작품 전체 감상 */
  episode?: number;
  /** 이 계정이 쓴 것만. 평점만 남긴 리뷰도 나온다. */
  query?: string;
  /** 좋아요와 댓글이 많은 순서 */
  popular?: boolean;
  accountId?: string;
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
  like_count: number;
}

export interface CommentRow {
  id: string;
  kind: BoardKind;
  target_id: string;
  account_id: string;
  parent_id: string | null;
  deleted: number;
}

const selectPost = `
  SELECT posts.*, accounts.nickname,
    (SELECT COUNT(*) FROM comments WHERE kind = 'posts' AND target_id = posts.id AND deleted = 0) AS comment_count,
    (SELECT COUNT(*) FROM likes WHERE kind = 'posts' AND target_id = posts.id) AS like_count
  FROM posts JOIN accounts ON accounts.id = posts.account_id
`;

// 나에게 온 댓글: 내가 쓰지 않았고, 내 글·리뷰에 달렸거나 내 댓글의 답글이거나 나를 @닉네임으로 부른 것
const incoming = `
  FROM comments
  JOIN accounts AS me ON me.id = ?
  JOIN accounts AS author ON author.id = comments.account_id
  LEFT JOIN comments AS parent ON parent.id = comments.parent_id
  LEFT JOIN posts ON comments.kind = 'posts' AND posts.id = comments.target_id
  LEFT JOIN reviews ON comments.kind = 'reviews' AND reviews.id = comments.target_id
  WHERE comments.account_id <> me.id AND comments.deleted = 0
    AND (posts.account_id = me.id OR reviews.account_id = me.id OR parent.account_id = me.id
      OR (comments.parent_id IS NOT NULL AND substr(comments.body, 1, length(me.nickname) + 2) = '@' || me.nickname || ' '))
`;

function toPost(row: PostRow): BoardPost {
  return {
    kind: 'posts', id: row.id, nickname: row.nickname, title: row.title, body: row.body,
    createdAt: row.created_at, editedAt: row.edited_at, commentCount: row.comment_count, likeCount: row.like_count,
  };
}

/** 게시판: 애니 리뷰와 자유게시판 글을 한 목록으로 보여주고, 둘 다 댓글을 달 수 있게 한다. */
@Injectable()
export class BoardService {
  private readonly database: CutlogDatabase['connection'];

  constructor(storage: CutlogDatabase, private readonly reviews: ReviewsService, private readonly catalog: CatalogService) {
    this.database = storage.connection;
  }

  list({ kind, anime, episode, accountId, query, popular, page }: BoardFilter): BoardPage {
    const sources: string[] = [];
    const values: (string | number)[] = [];
    // LIKE에서 특별한 뜻이 있는 글자도 그대로 찾는다.
    const like = query && `%${query.replace(/[\\%_]/g, '\\$&')}%`;
    if (kind !== 'posts') {
      // 평점만 남긴 리뷰는 읽을 글이 없으니 뺀다.
      let where = 'anime_slug IN (SELECT slug FROM anime)';
      if (accountId) { where += ' AND account_id = ?'; values.push(accountId); } else where += " AND comment <> ''";
      if (anime) { where += ' AND anime_slug = ?'; values.push(anime); }
      if (anime && episode !== undefined) { where += ' AND episode = ?'; values.push(episode); }
      if (like) {
        // 스포일러 감상은 내용이 검색으로 새지 않게 작품 제목으로만 찾는다.
        where += " AND ((spoiler = 0 AND comment LIKE ? ESCAPE '\\') OR anime_slug IN (SELECT slug FROM anime WHERE title LIKE ? ESCAPE '\\'))";
        values.push(like, like);
      }
      sources.push(`SELECT 'reviews' AS kind, id, updated_at AS at FROM reviews WHERE ${where}`);
    }
    if (kind !== 'reviews') {
      let where = '1';
      if (accountId) { where += ' AND account_id = ?'; values.push(accountId); }
      if (like) { where += " AND (title LIKE ? ESCAPE '\\' OR body LIKE ? ESCAPE '\\')"; values.push(like, like); }
      sources.push(`SELECT 'posts' AS kind, id, created_at AS at FROM posts WHERE ${where}`);
    }
    const union = sources.join(' UNION ALL ');

    const { total } = this.database.prepare(`SELECT COUNT(*) AS total FROM (${union})`).get(...values) as unknown as { total: number };
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    const current = Math.min(page, pageCount);
    const reactions = `(SELECT COUNT(*) FROM likes WHERE likes.kind = items.kind AND likes.target_id = items.id)
      + (SELECT COUNT(*) FROM comments WHERE comments.kind = items.kind AND comments.target_id = items.id AND deleted = 0)`;
    const rows = this.database.prepare(`SELECT kind, id FROM (${union}) AS items ORDER BY ${popular ? `${reactions} DESC,` : ''} at DESC, id DESC LIMIT ? OFFSET ?`)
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

  /** 댓글을 오래된 순으로, 답글은 각 댓글 안에 묶어서 */
  comments(kind: BoardKind, id: string, viewer: Account | null, admin: boolean): BoardComment[] {
    const rows = this.database.prepare(`
      SELECT comments.*, accounts.nickname FROM comments JOIN accounts ON accounts.id = comments.account_id
      WHERE kind = ? AND target_id = ? ORDER BY comments.created_at, comments.rowid
    `).all(kind, id) as unknown as (CommentRow & { body: string; created_at: string; nickname: string })[];
    const toComment = (row: (typeof rows)[number]): BoardComment => ({
      id: row.id,
      // 삭제된 댓글은 누가 무엇을 썼는지 내보내지 않는다.
      nickname: row.deleted ? '' : row.nickname,
      body: row.deleted ? '' : row.body,
      createdAt: row.created_at,
      canDelete: !row.deleted && (admin || row.account_id === viewer?.id),
      deleted: Boolean(row.deleted),
      replies: rows.filter((reply) => reply.parent_id === row.id).map(toComment),
    });
    return rows.filter((row) => row.parent_id === null).map(toComment);
  }

  liked(kind: BoardKind, id: string, accountId: string): boolean {
    return Boolean(this.database.prepare('SELECT 1 FROM likes WHERE kind = ? AND target_id = ? AND account_id = ?').get(kind, id, accountId));
  }

  /** 좋아요를 누른 회원의 닉네임. 아이디나 회원 번호는 내보내지 않는다. */
  likers(kind: BoardKind, id: string): ReviewLikers {
    const rows = this.database.prepare(`
      SELECT accounts.nickname FROM likes JOIN accounts ON accounts.id = likes.account_id
      WHERE likes.kind = ? AND likes.target_id = ? ORDER BY accounts.nickname
    `).all(kind, id) as unknown as { nickname: string }[];
    return { nicknames: rows.slice(0, 100).map(({ nickname }) => nickname), total: rows.length };
  }

  /** 여러 번 눌러도 한 번만 센다. */
  setLike(kind: BoardKind, id: string, accountId: string, liked: boolean) {
    this.database.prepare(liked
      ? 'INSERT INTO likes (kind, target_id, account_id) VALUES (?, ?, ?) ON CONFLICT DO NOTHING'
      : 'DELETE FROM likes WHERE kind = ? AND target_id = ? AND account_id = ?').run(kind, id, accountId);
  }

  /** 내 글·리뷰에 달린 댓글과 내 댓글에 달린 답글을 최신순으로 30개 */
  notifications(accountId: string): Notification[] {
    const rows = this.database.prepare(`
      SELECT comments.id, comments.kind, comments.target_id, comments.body, comments.created_at, author.nickname,
        COALESCE(reviews.spoiler = 1 AND reviews.account_id IS NOT me.id, 0) AS hidden, parent.account_id = me.id AS is_reply, comments.created_at > me.news_seen_at AS unread
      ${incoming} ORDER BY comments.created_at DESC, comments.rowid DESC LIMIT 30
    `).all(accountId) as unknown as {
      id: string; kind: BoardKind; target_id: string; body: string; created_at: string; nickname: string; hidden: number; is_reply: number | null; unread: number;
    }[];
    return rows.flatMap((row) => {
      const item = this.find(row.kind, row.target_id);
      if (!item) return [];
      const title = item.kind === 'posts' ? item.title : `${item.animeTitle}${item.episode ? ` ${item.episode}화` : ''} 감상`;
      return [{
        id: row.id, type: row.is_reply ? 'reply' as const : 'comment' as const, nickname: row.nickname, body: row.hidden ? '' : row.body, hidden: Boolean(row.hidden),
        createdAt: row.created_at, unread: Boolean(row.unread), target: { kind: row.kind, id: row.target_id, title },
      }];
    });
  }

  unreadCount(accountId: string): number {
    const row = this.database.prepare(`SELECT COUNT(*) AS count ${incoming} AND comments.created_at > me.news_seen_at`).get(accountId) as unknown as { count: number };
    return row.count;
  }

  markNewsSeen(accountId: string) {
    this.database.prepare('UPDATE accounts SET news_seen_at = ? WHERE id = ?').run(new Date().toISOString(), accountId);
  }

  findComment(id: string): CommentRow | null {
    const row = this.database.prepare('SELECT * FROM comments WHERE id = ? AND deleted = 0').get(id) as unknown as CommentRow | undefined;
    return row ?? null;
  }

  addComment(kind: BoardKind, targetId: string, account: Account, body: string, parentId: string | null): string {
    const id = randomUUID();
    this.database.prepare('INSERT INTO comments (id, kind, target_id, account_id, body, created_at, parent_id) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id, kind, targetId, account.id, body, new Date().toISOString(), parentId);
    return id;
  }

  /**
   * 탈퇴하는 회원의 글과 댓글을 지운다. 남의 답글이 달린 댓글은 대화가 끊기지 않게
   * "삭제된 댓글" 자리만 남기고, 누가 썼는지 알 수 없게 빈 계정으로 옮긴다.
   */
  removeAllBy(accountId: string) {
    this.database.prepare('DELETE FROM posts WHERE account_id = ?').run(accountId);
    const mine = this.database.prepare('SELECT * FROM comments WHERE account_id = ? AND deleted = 0').all(accountId) as unknown as CommentRow[];
    for (const comment of mine) this.removeComment(comment);
    // 남이 "@닉네임 "으로 부른 답글을 그대로 두면, 그 닉네임을 새로 쓰는 사람의 새 소식에 나온다.
    this.database.prepare(`UPDATE comments SET body = '(탈퇴한 회원) ' || substr(body, length(me.nickname) + 3) FROM accounts AS me
      WHERE me.id = ? AND parent_id IS NOT NULL AND substr(body, 1, length(me.nickname) + 2) = '@' || me.nickname || ' '`).run(accountId);
    // 아이디 규칙에 맞지 않는 이름이라 아무도 가입하거나 로그인할 수 없다.
    this.database.prepare(`INSERT INTO accounts (id, username, nickname, nickname_key, password_hash, password_salt)
      VALUES ('withdrawn', '-withdrawn-', '탈퇴한 회원', '-withdrawn-' || char(1), '', '') ON CONFLICT DO NOTHING`).run();
    this.database.prepare("UPDATE comments SET account_id = 'withdrawn' WHERE account_id = ?").run(accountId);
  }

  /** 답글이 있으면 자리만 남기고, 없으면 완전히 지운다. 자리만 남은 댓글의 마지막 답글이 지워지면 그 자리도 지운다. */
  removeComment({ id, parent_id: parentId }: CommentRow) {
    const hasReplies = this.database.prepare('SELECT 1 FROM comments WHERE parent_id = ?').get(id);
    if (hasReplies) {
      this.database.prepare("UPDATE comments SET deleted = 1, body = '' WHERE id = ?").run(id);
      return;
    }
    this.database.prepare('DELETE FROM comments WHERE id = ?').run(id);
    if (parentId) {
      this.database.prepare('DELETE FROM comments WHERE id = ? AND deleted = 1 AND NOT EXISTS (SELECT 1 FROM comments AS replies WHERE replies.parent_id = ?)')
        .run(parentId, parentId);
    }
  }
}
