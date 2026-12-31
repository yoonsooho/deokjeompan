import { Injectable } from '@nestjs/common';
import { and, count, desc, eq, gt, inArray, isNotNull, isNull, ne, or, sql, type SQL, type SQLWrapper } from 'drizzle-orm';
import { alias, unionAll } from 'drizzle-orm/sqlite-core';
import { randomUUID } from 'node:crypto';
import type { Account, BoardComment, BoardItem, BoardKind, BoardPage, CommentKind, Notification, ReviewLikers } from '@cutlog/contracts';
import { CatalogService } from '../anime/catalog.service';
import { mentions } from '../auth/accounts.service';
import { CutlogDatabase } from '../common/database';
import { accounts, anime as animeTable, comments, likes, posts, reviews as reviewTable, worldcups } from '../common/schema';
import { ReviewsService } from '../reviews/reviews.service';
import { findOfficial, officialCups } from '../worldcups/official';
import { strongestTitle } from '../worldcups/strongest';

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

export type CommentRow = typeof comments.$inferSelect;

const me = alias(accounts, 'me');
const author = alias(accounts, 'author');
const parent = alias(comments, 'parent');

const like = (kind: BoardKind, id: string, accountId: string) =>
  and(eq(likes.kind, kind), eq(likes.targetId, id), eq(likes.accountId, accountId));

/** 게시판: 애니 리뷰와 자유게시판 글을 한 목록으로 보여주고, 둘 다 댓글을 달 수 있게 한다. */
@Injectable()
export class BoardService {
  private readonly db: CutlogDatabase['db'];

  constructor(storage: CutlogDatabase, private readonly reviews: ReviewsService, private readonly catalog: CatalogService) {
    this.db = storage.db;
  }

  list({ kind, anime, episode, accountId, query, popular, page }: BoardFilter): BoardPage {
    const { db } = this;
    // LIKE에서 특별한 뜻이 있는 글자도 그대로 찾는다.
    const pattern = query && `%${query.replace(/[\\%_]/g, '\\$&')}%`;
    const matches = (column: SQLWrapper) =>
      sql`${column} LIKE ${pattern} ESCAPE '\\'`;
    const slugs = (where?: SQL) => db.select({ slug: animeTable.slug }).from(animeTable).where(where);

    const reviewItems = db.select({ kind: sql<BoardKind>`'reviews'`.as('kind'), id: reviewTable.id, at: sql<string>`${reviewTable.updatedAt}`.as('at') })
      .from(reviewTable).where(and(
        kind === 'posts' ? sql`0` : undefined,
        inArray(reviewTable.animeSlug, slugs()),
        // 평점만 남긴 리뷰는 읽을 글이 없으니 뺀다.
        accountId ? eq(reviewTable.accountId, accountId) : ne(reviewTable.comment, ''),
        anime ? eq(reviewTable.animeSlug, anime) : undefined,
        anime && episode !== undefined ? eq(reviewTable.episode, episode) : undefined,
        // 스포일러 감상은 내용이 검색으로 새지 않게 작품 제목으로만 찾는다.
        pattern ? or(and(eq(reviewTable.spoiler, false), matches(reviewTable.comment)), inArray(reviewTable.animeSlug, slugs(matches(animeTable.title)))) : undefined,
      ));
    const postItems = db.select({ kind: sql<BoardKind>`'posts'`.as('kind'), id: posts.id, at: sql<string>`${posts.createdAt}`.as('at') })
      .from(posts).where(and(
        kind === 'reviews' ? sql`0` : undefined,
        accountId ? eq(posts.accountId, accountId) : undefined,
        pattern ? or(matches(posts.title), matches(posts.body)) : undefined,
      ));
    const items = unionAll(reviewItems, postItems).as('items');

    const { total } = db.select({ total: count() }).from(items).get()!;
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    const current = Math.min(page, pageCount);
    // items.kind를 그대로 넣으면 표 이름 없이 "kind"가 되어 likes 자신의 칸을 가리킨다.
    const itemKind = sql`items.kind`;
    const reactions = sql`${db.$count(likes, and(eq(likes.kind, itemKind), eq(likes.targetId, items.id)))}
      + ${db.$count(comments, and(eq(comments.kind, itemKind), eq(comments.targetId, items.id), eq(comments.deleted, false)))}`;
    const rows = db.select({ kind: items.kind, id: items.id }).from(items)
      .orderBy(...(popular ? [desc(reactions)] : []), desc(items.at), desc(items.id)).limit(pageSize).offset((current - 1) * pageSize).all();
    return {
      items: rows.flatMap((row) => this.find(row.kind, row.id) ?? []),
      total, page: current, pageCount,
    };
  }

  find(kind: BoardKind, id: string): BoardItem | null {
    if (kind === 'posts') {
      const row = this.db.select({
        nickname: accounts.nickname, id: posts.id, title: posts.title, body: posts.body, createdAt: posts.createdAt, editedAt: posts.editedAt,
        commentCount: this.db.$count(comments, and(eq(comments.kind, 'posts'), eq(comments.targetId, posts.id), eq(comments.deleted, false))),
        likeCount: this.db.$count(likes, and(eq(likes.kind, 'posts'), eq(likes.targetId, posts.id))),
      }).from(posts).innerJoin(accounts, eq(accounts.id, posts.accountId)).where(eq(posts.id, id)).get();
      return row ? { kind: 'posts', ...row } : null;
    }
    const review = this.reviews.find(id);
    const anime = review && this.catalog.find(review.animeSlug);
    return anime ? { kind: 'reviews', ...review, animeTitle: anime.title } : null;
  }

  /** 자유게시판 글을 쓴 계정 id. 글이 없으면 null */
  postAuthor(id: string): string | null {
    return this.db.select().from(posts).where(eq(posts.id, id)).get()?.accountId ?? null;
  }

  createPost(account: Account, title: string, body: string): string {
    const id = randomUUID();
    this.db.insert(posts).values({ id, accountId: account.id, title, body, createdAt: new Date().toISOString() }).run();
    return id;
  }

  updatePost(id: string, title: string, body: string) {
    this.db.update(posts).set({ title, body, editedAt: new Date().toISOString() }).where(eq(posts.id, id)).run();
  }

  removePost(id: string) {
    this.db.delete(posts).where(eq(posts.id, id)).run();
  }

  /** 댓글을 오래된 순으로, 답글은 각 댓글 안에 묶어서 */
  comments(kind: CommentKind, id: string, viewer: Account | null, admin: boolean): BoardComment[] {
    const rows = this.db.select({ comment: comments, nickname: accounts.nickname }).from(comments)
      .innerJoin(accounts, eq(accounts.id, comments.accountId))
      .where(and(eq(comments.kind, kind), eq(comments.targetId, id))).orderBy(comments.createdAt, sql`comments.rowid`).all()
      .map(({ comment, nickname }) => ({ ...comment, nickname }));
    const toComment = (row: (typeof rows)[number]): BoardComment => ({
      id: row.id,
      // 삭제된 댓글은 누가 무엇을 썼는지 내보내지 않는다.
      nickname: row.deleted ? '' : row.nickname,
      body: row.deleted ? '' : row.body,
      createdAt: row.createdAt,
      canDelete: !row.deleted && (admin || row.accountId === viewer?.id),
      deleted: row.deleted,
      replies: rows.filter((reply) => reply.parentId === row.id).map(toComment),
    });
    return rows.filter((row) => row.parentId === null).map(toComment);
  }

  /** 삭제된 댓글은 빼고 센 수 */
  commentCount(kind: CommentKind, id: string): number {
    return this.db.select({ total: count() }).from(comments)
      .where(and(eq(comments.kind, kind), eq(comments.targetId, id), eq(comments.deleted, false))).get()!.total;
  }

  liked(kind: BoardKind, id: string, accountId: string): boolean {
    return Boolean(this.db.select().from(likes).where(like(kind, id, accountId)).get());
  }

  /** 좋아요를 누른 회원의 닉네임. 아이디나 회원 번호는 내보내지 않는다. */
  likers(kind: BoardKind, id: string): ReviewLikers {
    const rows = this.db.select({ nickname: accounts.nickname }).from(likes).innerJoin(accounts, eq(accounts.id, likes.accountId))
      .where(and(eq(likes.kind, kind), eq(likes.targetId, id))).orderBy(accounts.nickname).all();
    return { nicknames: rows.slice(0, 100).map(({ nickname }) => nickname), total: rows.length };
  }

  /** 여러 번 눌러도 한 번만 센다. */
  setLike(kind: BoardKind, id: string, accountId: string, liked: boolean) {
    if (liked) this.db.insert(likes).values({ kind, targetId: id, accountId }).onConflictDoNothing().run();
    else this.db.delete(likes).where(like(kind, id, accountId)).run();
  }

  /** 나에게 온 댓글: 내가 쓰지 않았고, 내 글·리뷰·월드컵에 달렸거나 내 댓글의 답글이거나 나를 @닉네임으로 부른 것. 가려진 월드컵의 댓글은 뺀다. */
  private incoming(accountId: string, extra?: SQL) {
    return this.db.select({
      id: comments.id, kind: comments.kind, targetId: comments.targetId, body: comments.body, createdAt: comments.createdAt, nickname: author.nickname,
      hidden: sql<number>`COALESCE(${reviewTable.spoiler} = 1 AND ${reviewTable.accountId} IS NOT ${me.id}, ${worldcups.spoiler} = 1 AND ${worldcups.accountId} IS NOT ${me.id}, 0)`.as('hidden'),
      worldcupTitle: worldcups.title,
      isReply: sql<number | null>`${parent.accountId} = ${me.id}`.as('is_reply'),
      unread: sql<number>`${comments.createdAt} > ${me.newsSeenAt}`.as('unread'),
    }).from(comments)
      .innerJoin(me, eq(me.id, accountId))
      .innerJoin(author, eq(author.id, comments.accountId))
      .leftJoin(parent, eq(parent.id, comments.parentId))
      .leftJoin(posts, and(eq(comments.kind, 'posts'), eq(posts.id, comments.targetId)))
      .leftJoin(reviewTable, and(eq(comments.kind, 'reviews'), eq(reviewTable.id, comments.targetId)))
      .leftJoin(worldcups, and(eq(comments.kind, 'worldcups'), eq(worldcups.id, comments.targetId)))
      .where(and(
        ne(comments.accountId, me.id), eq(comments.deleted, false), isNull(worldcups.hiddenAt),
        or(eq(posts.accountId, me.id), eq(reviewTable.accountId, me.id), eq(worldcups.accountId, me.id), eq(parent.accountId, me.id),
          and(isNotNull(comments.parentId), mentions(me.nickname))),
        extra,
      )).$dynamic();
  }

  /** 내 글·리뷰·월드컵에 달린 댓글과 내 댓글에 달린 답글을 최신순으로 30개 */
  notifications(accountId: string): Notification[] {
    const rows = this.incoming(accountId).orderBy(desc(comments.createdAt), sql`comments.rowid DESC`).limit(30).all();
    return rows.flatMap((row) => {
      const title = row.kind === 'worldcups' ? row.worldcupTitle ?? findOfficial(officialCups, row.targetId)?.title ?? strongestTitle : this.itemTitle(row.kind, row.targetId);
      if (title === null) return [];
      return [{
        id: row.id, type: row.isReply ? 'reply' as const : 'comment' as const, nickname: row.nickname, body: row.hidden ? '' : row.body, hidden: Boolean(row.hidden),
        createdAt: row.createdAt, unread: Boolean(row.unread), target: { kind: row.kind, id: row.targetId, title },
      }];
    });
  }

  private itemTitle(kind: BoardKind, id: string): string | null {
    const item = this.find(kind, id);
    if (!item) return null;
    return item.kind === 'posts' ? item.title : `${item.animeTitle}${item.episode ? ` ${item.episode}화` : ''} 감상`;
  }

  unreadCount(accountId: string): number {
    const unread = this.incoming(accountId, gt(comments.createdAt, me.newsSeenAt)).as('incoming');
    return this.db.select({ count: count() }).from(unread).get()!.count;
  }

  markNewsSeen(accountId: string) {
    this.db.update(accounts).set({ newsSeenAt: new Date().toISOString() }).where(eq(accounts.id, accountId)).run();
  }

  findComment(id: string): CommentRow | null {
    return this.db.select().from(comments).where(and(eq(comments.id, id), eq(comments.deleted, false))).get() ?? null;
  }

  addComment(kind: CommentKind, targetId: string, account: Account, body: string, parentId: string | null): string {
    const id = randomUUID();
    this.db.insert(comments).values({ id, kind, targetId, accountId: account.id, body, createdAt: new Date().toISOString(), parentId }).run();
    return id;
  }

  /**
   * 탈퇴하는 회원의 글과 댓글을 지운다. 남의 답글이 달린 댓글은 대화가 끊기지 않게
   * "삭제된 댓글" 자리만 남기고, 누가 썼는지 알 수 없게 빈 계정으로 옮긴다.
   */
  removeAllBy(accountId: string) {
    this.db.delete(posts).where(eq(posts.accountId, accountId)).run();
    const mine = this.db.select().from(comments).where(and(eq(comments.accountId, accountId), eq(comments.deleted, false))).all();
    for (const comment of mine) this.removeComment(comment);
    // 남이 "@닉네임 "으로 부른 답글을 그대로 두면, 그 닉네임을 새로 쓰는 사람의 새 소식에 나온다.
    const { nickname } = this.db.select().from(accounts).where(eq(accounts.id, accountId)).get()!;
    this.db.update(comments).set({ body: sql`'(탈퇴한 회원) ' || substr(${comments.body}, length(${nickname}) + 3)` })
      .where(and(isNotNull(comments.parentId), mentions(sql`${nickname}`))).run();
    // 아이디 규칙에 맞지 않는 이름이라 아무도 가입하거나 로그인할 수 없다.
    this.db.insert(accounts).values({
      id: 'withdrawn', username: '-withdrawn-', nickname: '탈퇴한 회원', nicknameKey: '-withdrawn-\u0001', passwordHash: '', passwordSalt: '',
    }).onConflictDoNothing().run();
    this.db.update(comments).set({ accountId: 'withdrawn' }).where(eq(comments.accountId, accountId)).run();
  }

  /** 답글이 있으면 자리만 남기고, 없으면 완전히 지운다. 자리만 남은 댓글의 마지막 답글이 지워지면 그 자리도 지운다. */
  removeComment({ id, parentId }: CommentRow) {
    const hasReplies = (commentId: string) => Boolean(this.db.select().from(comments).where(eq(comments.parentId, commentId)).get());
    if (hasReplies(id)) {
      this.db.update(comments).set({ deleted: true, body: '' }).where(eq(comments.id, id)).run();
      return;
    }
    this.db.delete(comments).where(eq(comments.id, id)).run();
    if (parentId && !hasReplies(parentId)) {
      this.db.delete(comments).where(and(eq(comments.id, parentId), eq(comments.deleted, true))).run();
    }
  }
}
