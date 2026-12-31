-- 리뷰나 글을 지우면 거기 달린 댓글과 좋아요도 지운다. 트리거는 schema.ts에 적을 수 없어 직접 썼다.
CREATE TRIGGER IF NOT EXISTS `posts_delete_comments` AFTER DELETE ON `posts`
  BEGIN DELETE FROM `comments` WHERE `kind` = 'posts' AND `target_id` = OLD.`id`; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `posts_delete_likes` AFTER DELETE ON `posts`
  BEGIN DELETE FROM `likes` WHERE `kind` = 'posts' AND `target_id` = OLD.`id`; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `reviews_delete_comments` AFTER DELETE ON `reviews`
  BEGIN DELETE FROM `comments` WHERE `kind` = 'reviews' AND `target_id` = OLD.`id`; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `reviews_delete_likes` AFTER DELETE ON `reviews`
  BEGIN DELETE FROM `likes` WHERE `kind` = 'reviews' AND `target_id` = OLD.`id`; END;
