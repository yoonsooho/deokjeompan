import { desc, sql } from 'drizzle-orm';
import { check, index, integer, primaryKey, sqliteTable, text, unique, uniqueIndex } from 'drizzle-orm/sqlite-core';
import type { Question } from '../quiz/quiz-content';

/**
 * DB의 모든 테이블. 여기를 고친 뒤 `npm run db:generate -w @cutlog/api`를 실행하면
 * 달라진 만큼의 마이그레이션 파일이 apps/api/drizzle/에 생기고, 서버가 켜질 때 적용된다.
 */

export const accounts = sqliteTable('accounts', {
  id: text().primaryKey(),
  username: text().notNull().unique(),
  nickname: text().notNull(),
  nicknameKey: text('nickname_key').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  passwordSalt: text('password_salt').notNull(),
  /** 새 소식을 마지막으로 본 때. 이 뒤에 달린 댓글을 새것으로 센다. */
  newsSeenAt: text('news_seen_at').notNull().default(''),
  /** 이메일 인증이 생기기 전에 가입한 회원은 비어 있다. */
  emailHash: text('email_hash'),
}, (table) => [uniqueIndex('accounts_email').on(table.emailHash)]);

const accountId = () => text('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' });

export const sessions = sqliteTable('sessions', {
  tokenHash: text('token_hash').primaryKey(),
  accountId: accountId(),
  expiresAt: integer('expires_at').notNull(),
}, (table) => [index('sessions_expires_at').on(table.expiresAt)]);

/** 가입할 때 이메일로 보낸 인증번호. 주소와 번호는 해시만 둔다. */
export const emailCodes = sqliteTable('email_codes', {
  emailHash: text('email_hash').primaryKey(),
  codeHash: text('code_hash').notNull(),
  expiresAt: integer('expires_at').notNull(),
  attempts: integer().notNull(),
});

export const anime = sqliteTable('anime', {
  slug: text().primaryKey(),
  anilistId: integer('anilist_id').unique(),
  title: text().notNull(),
  originalTitle: text('original_title').notNull(),
  aliases: text({ mode: 'json' }).$type<string[]>().notNull(),
  year: integer().notNull(),
  genres: text({ mode: 'json' }).$type<string[]>().notNull(),
  episodeCount: integer('episode_count').notNull(),
  cover: text().notNull(),
  description: text().notNull(),
  source: text({ enum: ['seed', 'anilist'] }).notNull(),
  createdAt: text('created_at').notNull(),
  /** 회원이 추가한 작품이면 그 계정 id */
  addedBy: text('added_by'),
}, (table) => [
  check('anime_episode_count', sql`${table.episodeCount} >= 0`),
  check('anime_source', sql`${table.source} IN ('seed', 'anilist')`),
]);

/** 관리자가 지운 작품. 매일 도는 자동 추가가 되살리지 않게 기억해 둔다. */
export const removedAnime = sqliteTable('removed_anime', { anilistId: integer('anilist_id').primaryKey() });

export const quizzes = sqliteTable('quizzes', {
  animeSlug: text('anime_slug').primaryKey(),
  questions: text({ mode: 'json' }).$type<readonly Question[]>().notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const quizBadges = sqliteTable('quiz_badges', {
  accountId: accountId(),
  animeSlug: text('anime_slug').notNull(),
  score: integer().notNull(),
  total: integer().notNull(),
  earnedAt: text('earned_at').notNull(),
}, (table) => [
  primaryKey({ columns: [table.accountId, table.animeSlug] }),
  check('quiz_badges_score', sql`${table.total} > 0 AND ${table.score} BETWEEN 0 AND ${table.total}`),
]);

export const reviews = sqliteTable('reviews', {
  id: text().primaryKey(),
  animeSlug: text('anime_slug').notNull(),
  /** 0은 작품 전체 감상 */
  episode: integer().notNull(),
  viewerId: text('viewer_id').notNull(),
  accountId: text('account_id').references(() => accounts.id),
  nickname: text().notNull(),
  rating: integer().notNull(),
  comment: text().notNull(),
  spoiler: integer({ mode: 'boolean' }).notNull(),
  sample: integer({ mode: 'boolean' }).notNull(),
  updatedAt: text('updated_at').notNull(),
  /** 리뷰를 처음 쓴 그때의 뱃지. 나중에 뱃지가 올라가도 바꾸지 않는다. */
  badgeScore: integer('badge_score'),
  badgeTotal: integer('badge_total'),
}, (table) => [
  unique('reviews_place').on(table.animeSlug, table.episode, table.viewerId),
  index('reviews_latest').on(desc(table.updatedAt), desc(table.id)),
  check('reviews_episode', sql`${table.episode} >= 0`),
  check('reviews_rating', sql`${table.rating} BETWEEN 1 AND 10`),
  check('reviews_spoiler', sql`${table.spoiler} IN (0, 1)`),
  check('reviews_sample', sql`${table.sample} IN (0, 1)`),
]);

export const posts = sqliteTable('posts', {
  id: text().primaryKey(),
  accountId: accountId(),
  title: text().notNull(),
  body: text().notNull(),
  createdAt: text('created_at').notNull(),
  editedAt: text('edited_at'),
}, (table) => [index('posts_latest').on(desc(table.createdAt), desc(table.id))]);

/** 댓글은 애니 리뷰와 자유게시판 글에 똑같이 달린다. 어느 쪽인지는 kind로 구분한다. */
export const comments = sqliteTable('comments', {
  id: text().primaryKey(),
  kind: text({ enum: ['reviews', 'posts'] }).notNull(),
  targetId: text('target_id').notNull(),
  accountId: accountId(),
  body: text().notNull(),
  createdAt: text('created_at').notNull(),
  /** 답글이면 묶음의 맨 위 댓글 id */
  parentId: text('parent_id'),
  deleted: integer({ mode: 'boolean' }).notNull().default(false),
}, (table) => [
  index('comments_target').on(table.kind, table.targetId, table.createdAt),
  check('comments_kind', sql`${table.kind} IN ('reviews', 'posts')`),
  check('comments_deleted', sql`${table.deleted} IN (0, 1)`),
]);

export const likes = sqliteTable('likes', {
  accountId: accountId(),
  kind: text({ enum: ['reviews', 'posts'] }).notNull(),
  targetId: text('target_id').notNull(),
}, (table) => [
  primaryKey({ columns: [table.kind, table.targetId, table.accountId] }),
  check('likes_kind', sql`${table.kind} IN ('reviews', 'posts')`),
]);

export const watchlist = sqliteTable('watchlist', {
  accountId: accountId(),
  animeSlug: text('anime_slug').notNull(),
  status: text({ enum: ['want', 'watching', 'done'] }).notNull(),
  updatedAt: text('updated_at').notNull(),
}, (table) => [
  primaryKey({ columns: [table.accountId, table.animeSlug] }),
  check('watchlist_status', sql`${table.status} IN ('want', 'watching', 'done')`),
]);

export const reports = sqliteTable('reports', {
  kind: text({ enum: ['reviews', 'posts', 'comments'] }).notNull(),
  targetId: text('target_id').notNull(),
  accountId: accountId(),
  reason: text().notNull(),
  createdAt: text('created_at').notNull(),
}, (table) => [
  primaryKey({ columns: [table.kind, table.targetId, table.accountId] }),
  check('reports_kind', sql`${table.kind} IN ('reviews', 'posts', 'comments')`),
]);
