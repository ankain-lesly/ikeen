ALTER TABLE `media_sync_outbox` RENAME COLUMN "block_id" TO "entity_id";--> statement-breakpoint
CREATE TABLE `user_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`background` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
DROP INDEX `idx_media_sync_outbox_block_id`;--> statement-breakpoint
ALTER TABLE `media_sync_outbox` ADD `entity` text DEFAULT 'note_block' NOT NULL;--> statement-breakpoint
CREATE INDEX `idx_media_sync_outbox_entity` ON `media_sync_outbox` (`entity`,`entity_id`);--> statement-breakpoint
ALTER TABLE `notes` ADD `settings` text;