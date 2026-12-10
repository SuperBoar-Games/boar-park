-- The refresh triggers predate the Drizzle baseline, so databases created from it never had them.
DROP TRIGGER IF EXISTS "trigger_refresh_movie_stats_on_card_change" ON "public"."cards";--> statement-breakpoint
DROP TRIGGER IF EXISTS "trigger_refresh_movie_stats_on_movie_change" ON "public"."movies";--> statement-breakpoint
DROP TRIGGER IF EXISTS "trigger_refresh_hero_stats_on_movie_change" ON "public"."movies";--> statement-breakpoint
DROP TRIGGER IF EXISTS "trigger_refresh_hero_stats_on_hero_change" ON "public"."heroes";--> statement-breakpoint
DROP FUNCTION IF EXISTS "public"."refresh_movie_stats_trigger"();--> statement-breakpoint
DROP FUNCTION IF EXISTS "public"."refresh_hero_stats_trigger"();--> statement-breakpoint
DROP FUNCTION IF EXISTS "public"."refresh_all_stats"();--> statement-breakpoint
DROP VIEW "public"."user_permissions";--> statement-breakpoint
DROP MATERIALIZED VIEW "public"."hero_stats";--> statement-breakpoint
DROP MATERIALIZED VIEW "public"."movie_stats";--> statement-breakpoint
DROP MATERIALIZED VIEW "public"."tag_stats";
