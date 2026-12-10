ALTER TABLE "card_files" DROP CONSTRAINT "card_files_card_id_file_type_key";--> statement-breakpoint
ALTER TABLE "heroes" DROP CONSTRAINT "heroes_game_id_name_key";--> statement-breakpoint
ALTER TABLE "user_game_roles" DROP CONSTRAINT "user_game_roles_user_id_game_id_role_id_key";--> statement-breakpoint
ALTER TABLE "card_tags" DROP CONSTRAINT "card_tags_pkey";
--> statement-breakpoint
ALTER TABLE "card_tags" ADD CONSTRAINT "card_tags_pkey" PRIMARY KEY("card_id","tag_id");--> statement-breakpoint
ALTER TABLE "card_files" ADD CONSTRAINT "card_files_card_id_file_type_key" UNIQUE("card_id","file_type");--> statement-breakpoint
ALTER TABLE "heroes" ADD CONSTRAINT "heroes_game_id_name_key" UNIQUE("game_id","name");--> statement-breakpoint
ALTER TABLE "user_game_roles" ADD CONSTRAINT "user_game_roles_user_id_game_id_role_id_key" UNIQUE("user_id","game_id","role_id");--> statement-breakpoint
DROP INDEX "notifications_user_id_created_at_idx";--> statement-breakpoint
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications" USING btree ("user_id","created_at" DESC);