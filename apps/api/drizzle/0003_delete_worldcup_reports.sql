-- 월드컵을 지우면 들어온 신고도 지운다. 만든 사람이 탈퇴해 외래 키로 지워질 때도 돈다. 트리거는 schema.ts에 적을 수 없어 직접 썼다.
CREATE TRIGGER `worldcups_delete_reports` AFTER DELETE ON `worldcups`
  BEGIN DELETE FROM `reports` WHERE `kind` = 'worldcups' AND `target_id` = OLD.`id`; END;
