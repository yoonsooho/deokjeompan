CREATE TABLE `worldcup_candidates` (
	`id` text PRIMARY KEY NOT NULL,
	`worldcup_id` text NOT NULL,
	`position` integer NOT NULL,
	`name` text NOT NULL,
	FOREIGN KEY (`worldcup_id`) REFERENCES `worldcups`(`id`) ON UPDATE no action ON DELETE cascade
) STRICT;
--> statement-breakpoint
CREATE UNIQUE INDEX `worldcup_candidates_place` ON `worldcup_candidates` (`worldcup_id`,`position`);--> statement-breakpoint
CREATE TABLE `worldcup_photos` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`candidate_id` text,
	`created_at` text NOT NULL,
	`data` blob NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`candidate_id`) REFERENCES `worldcup_candidates`(`id`) ON UPDATE no action ON DELETE cascade
) STRICT;
--> statement-breakpoint
CREATE UNIQUE INDEX `worldcup_photos_candidate_id_unique` ON `worldcup_photos` (`candidate_id`);--> statement-breakpoint
CREATE INDEX `worldcup_photos_account` ON `worldcup_photos` (`account_id`);--> statement-breakpoint
CREATE TABLE `worldcups` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`title` text NOT NULL,
	`spoiler` integer NOT NULL,
	`created_at` text NOT NULL,
	`hidden_at` text,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "worldcups_spoiler" CHECK("worldcups"."spoiler" IN (0, 1))
) STRICT;
--> statement-breakpoint
CREATE INDEX `worldcups_latest` ON `worldcups` ("created_at" desc,"id" desc);--> statement-breakpoint
CREATE INDEX `worldcups_account` ON `worldcups` (`account_id`);--> statement-breakpoint
-- 월드컵도 신고할 수 있게 kind 제한을 넓힌다. CHECK는 고칠 수 없어서 테이블을 새로 만들고 신고를 옮긴다.
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_reports` (
	`kind` text NOT NULL,
	`target_id` text NOT NULL,
	`account_id` text NOT NULL,
	`reason` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`kind`, `target_id`, `account_id`),
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "reports_kind" CHECK("__new_reports"."kind" IN ('reviews', 'posts', 'comments', 'worldcups'))
) STRICT;
--> statement-breakpoint
INSERT INTO `__new_reports`("kind", "target_id", "account_id", "reason", "created_at") SELECT "kind", "target_id", "account_id", "reason", "created_at" FROM `reports`;--> statement-breakpoint
DROP TABLE `reports`;--> statement-breakpoint
ALTER TABLE `__new_reports` RENAME TO `reports`;--> statement-breakpoint
PRAGMA foreign_keys=ON;