-- 마이그레이션을 쓰기 전부터 돌던 서버에는 이 테이블이 이미 있다. 그래서 이 파일만 IF NOT EXISTS를 쓴다.
CREATE TABLE IF NOT EXISTS `accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`username` text NOT NULL,
	`nickname` text NOT NULL,
	`nickname_key` text NOT NULL,
	`password_hash` text NOT NULL,
	`password_salt` text NOT NULL,
	`news_seen_at` text DEFAULT '' NOT NULL,
	`email_hash` text
) STRICT;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `accounts_username_unique` ON `accounts` (`username`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `accounts_nickname_key_unique` ON `accounts` (`nickname_key`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `accounts_email` ON `accounts` (`email_hash`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `anime` (
	`slug` text PRIMARY KEY NOT NULL,
	`anilist_id` integer,
	`title` text NOT NULL,
	`original_title` text NOT NULL,
	`aliases` text NOT NULL,
	`year` integer NOT NULL,
	`genres` text NOT NULL,
	`episode_count` integer NOT NULL,
	`cover` text NOT NULL,
	`description` text NOT NULL,
	`source` text NOT NULL,
	`created_at` text NOT NULL,
	`added_by` text,
	CONSTRAINT "anime_episode_count" CHECK("anime"."episode_count" >= 0),
	CONSTRAINT "anime_source" CHECK("anime"."source" IN ('seed', 'anilist'))
) STRICT;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `anime_anilist_id_unique` ON `anime` (`anilist_id`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `comments` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`target_id` text NOT NULL,
	`account_id` text NOT NULL,
	`body` text NOT NULL,
	`created_at` text NOT NULL,
	`parent_id` text,
	`deleted` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "comments_kind" CHECK("comments"."kind" IN ('reviews', 'posts')),
	CONSTRAINT "comments_deleted" CHECK("comments"."deleted" IN (0, 1))
) STRICT;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `comments_target` ON `comments` (`kind`,`target_id`,`created_at`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `email_codes` (
	`email_hash` text PRIMARY KEY NOT NULL,
	`code_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`attempts` integer NOT NULL
) STRICT;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `likes` (
	`account_id` text NOT NULL,
	`kind` text NOT NULL,
	`target_id` text NOT NULL,
	PRIMARY KEY(`kind`, `target_id`, `account_id`),
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "likes_kind" CHECK("likes"."kind" IN ('reviews', 'posts'))
) STRICT;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `posts` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`created_at` text NOT NULL,
	`edited_at` text,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade
) STRICT;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `posts_latest` ON `posts` ("created_at" desc,"id" desc);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `quiz_badges` (
	`account_id` text NOT NULL,
	`anime_slug` text NOT NULL,
	`score` integer NOT NULL,
	`total` integer NOT NULL,
	`earned_at` text NOT NULL,
	PRIMARY KEY(`account_id`, `anime_slug`),
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "quiz_badges_score" CHECK("quiz_badges"."total" > 0 AND "quiz_badges"."score" BETWEEN 0 AND "quiz_badges"."total")
) STRICT;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `quizzes` (
	`anime_slug` text PRIMARY KEY NOT NULL,
	`questions` text NOT NULL,
	`updated_at` text NOT NULL
) STRICT;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `removed_anime` (
	`anilist_id` integer PRIMARY KEY NOT NULL
) STRICT;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `reports` (
	`kind` text NOT NULL,
	`target_id` text NOT NULL,
	`account_id` text NOT NULL,
	`reason` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`kind`, `target_id`, `account_id`),
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "reports_kind" CHECK("reports"."kind" IN ('reviews', 'posts', 'comments'))
) STRICT;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`anime_slug` text NOT NULL,
	`episode` integer NOT NULL,
	`viewer_id` text NOT NULL,
	`account_id` text,
	`nickname` text NOT NULL,
	`rating` integer NOT NULL,
	`comment` text NOT NULL,
	`spoiler` integer NOT NULL,
	`sample` integer NOT NULL,
	`updated_at` text NOT NULL,
	`badge_score` integer,
	`badge_total` integer,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "reviews_episode" CHECK("reviews"."episode" >= 0),
	CONSTRAINT "reviews_rating" CHECK("reviews"."rating" BETWEEN 1 AND 10),
	CONSTRAINT "reviews_spoiler" CHECK("reviews"."spoiler" IN (0, 1)),
	CONSTRAINT "reviews_sample" CHECK("reviews"."sample" IN (0, 1))
) STRICT;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `reviews_latest` ON `reviews` ("updated_at" desc,"id" desc);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `reviews_place` ON `reviews` (`anime_slug`,`episode`,`viewer_id`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade
) STRICT;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `sessions_expires_at` ON `sessions` (`expires_at`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `watchlist` (
	`account_id` text NOT NULL,
	`anime_slug` text NOT NULL,
	`status` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`account_id`, `anime_slug`),
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "watchlist_status" CHECK("watchlist"."status" IN ('want', 'watching', 'done'))
) STRICT;
