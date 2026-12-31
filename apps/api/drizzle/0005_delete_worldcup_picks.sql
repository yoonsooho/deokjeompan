-- 월드컵을 지우면 거기 달린 댓글과 1등 선택도 지운다. 만든 사람이 탈퇴해 외래 키로 지워질 때도 돈다. 트리거는 schema.ts에 적을 수 없어 직접 썼다.
CREATE TRIGGER `worldcups_delete_comments` AFTER DELETE ON `worldcups`
  BEGIN DELETE FROM `comments` WHERE `kind` = 'worldcups' AND `target_id` = OLD.`id`; END;
--> statement-breakpoint
CREATE TRIGGER `worldcups_delete_picks` AFTER DELETE ON `worldcups`
  BEGIN DELETE FROM `worldcup_picks` WHERE `worldcup_id` = OLD.`id`; END;
