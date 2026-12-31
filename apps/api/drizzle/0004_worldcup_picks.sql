CREATE TABLE `worldcup_picks` (
	`worldcup_id` text NOT NULL,
	`voter` text NOT NULL,
	`account_id` text,
	`candidate_id` text NOT NULL,
	PRIMARY KEY(`worldcup_id`, `voter`),
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade
) STRICT;
--> statement-breakpoint
CREATE INDEX `worldcup_picks_account` ON `worldcup_picks` (`account_id`);--> statement-breakpoint
-- 월드컵에도 댓글을 달 수 있게 kind 제한을 넓힌다. CHECK는 고칠 수 없어서 테이블을 새로 만들고 댓글을 옮긴다.
PRAGMA foreign_keys=OFF;--> statement-breakpoint
-- 댓글 테이블이 잠시 없는 동안 이것을 쓰는 트리거가 있으면 이름을 바꿀 수 없다. 지웠다가 마지막에 똑같이 만든다.
DROP TRIGGER `posts_delete_comments`;--> statement-breakpoint
DROP TRIGGER `reviews_delete_comments`;--> statement-breakpoint
CREATE TABLE `__new_comments` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`target_id` text NOT NULL,
	`account_id` text NOT NULL,
	`body` text NOT NULL,
	`created_at` text NOT NULL,
	`parent_id` text,
	`deleted` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "comments_kind" CHECK("__new_comments"."kind" IN ('reviews', 'posts', 'worldcups')),
	CONSTRAINT "comments_deleted" CHECK("__new_comments"."deleted" IN (0, 1))
) STRICT;
--> statement-breakpoint
INSERT INTO `__new_comments`("id", "kind", "target_id", "account_id", "body", "created_at", "parent_id", "deleted") SELECT "id", "kind", "target_id", "account_id", "body", "created_at", "parent_id", "deleted" FROM `comments` ORDER BY rowid;--> statement-breakpoint
DROP TABLE `comments`;--> statement-breakpoint
ALTER TABLE `__new_comments` RENAME TO `comments`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `comments_target` ON `comments` (`kind`,`target_id`,`created_at`);--> statement-breakpoint
CREATE TRIGGER `posts_delete_comments` AFTER DELETE ON `posts`
  BEGIN DELETE FROM `comments` WHERE `kind` = 'posts' AND `target_id` = OLD.`id`; END;
--> statement-breakpoint
CREATE TRIGGER `reviews_delete_comments` AFTER DELETE ON `reviews`
  BEGIN DELETE FROM `comments` WHERE `kind` = 'reviews' AND `target_id` = OLD.`id`; END;
