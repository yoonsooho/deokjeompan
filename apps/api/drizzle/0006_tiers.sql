-- 티어표도 신고할 수 있게 kind 제한을 넓힌다. CHECK는 고칠 수 없어서 테이블을 새로 만들고 신고를 옮긴다.
PRAGMA foreign_keys=OFF;--> statement-breakpoint
-- 신고 테이블이 잠시 없는 동안 이것을 쓰는 트리거가 있으면 이름을 바꿀 수 없다. 지웠다가 마지막에 티어표까지 넣어 다시 만든다.
DROP TRIGGER `worldcups_delete_reports`;--> statement-breakpoint
CREATE TABLE `__new_reports` (
	`kind` text NOT NULL,
	`target_id` text NOT NULL,
	`account_id` text NOT NULL,
	`reason` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`kind`, `target_id`, `account_id`),
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "reports_kind" CHECK("__new_reports"."kind" IN ('reviews', 'posts', 'comments', 'worldcups', 'tiers'))
) STRICT;
--> statement-breakpoint
INSERT INTO `__new_reports`("kind", "target_id", "account_id", "reason", "created_at") SELECT "kind", "target_id", "account_id", "reason", "created_at" FROM `reports`;--> statement-breakpoint
DROP TABLE `reports`;--> statement-breakpoint
ALTER TABLE `__new_reports` RENAME TO `reports`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
-- 전에 있던 것은 모두 월드컵이 된다.
ALTER TABLE `worldcups` ADD `kind` text DEFAULT 'worldcup' NOT NULL;--> statement-breakpoint
CREATE TRIGGER `worldcups_delete_reports` AFTER DELETE ON `worldcups`
  BEGIN DELETE FROM `reports` WHERE `kind` IN ('worldcups', 'tiers') AND `target_id` = OLD.`id`; END;
