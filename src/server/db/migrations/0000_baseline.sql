CREATE TABLE "password_resets" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"token" varchar(255) NOT NULL,
	"expires_at" timestamp NOT NULL,
	"used" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "password_resets_token_key" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "cards" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"movie_id" bigint,
	"hero_id" bigint NOT NULL,
	"name" varchar(255) NOT NULL,
	"type" varchar(20) NOT NULL,
	"call_sign" text,
	"ability_text" text NOT NULL,
	"ability_text2" text,
	"need_review" boolean DEFAULT false,
	"last_update_dt" timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
	"last_update_user" varchar(255) DEFAULT 'admin',
	CONSTRAINT "cards_type_check" CHECK ((type)::text = ANY (ARRAY[('HERO'::character varying)::text, ('VILLAIN'::character varying)::text, ('SR1'::character varying)::text, ('SR2'::character varying)::text, ('WC'::character varying)::text]))
);
--> statement-breakpoint
CREATE TABLE "movies" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"hero_id" bigint NOT NULL,
	"title" varchar(255) NOT NULL,
	"need_review" boolean DEFAULT false,
	"last_update_dt" timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
	"last_update_user" varchar(255) DEFAULT 'admin',
	"locked" boolean DEFAULT false NOT NULL,
	"files_locked" boolean DEFAULT false
);
--> statement-breakpoint
CREATE TABLE "system_roles" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(50) NOT NULL,
	"description" text,
	"created_at" timestamp DEFAULT CURRENT_TIMESTAMP,
	"updated_at" timestamp DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT "system_roles_name_key" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "user_game_roles" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"game_id" integer,
	"role_id" integer NOT NULL,
	CONSTRAINT "user_game_roles_user_id_game_id_role_id_key" UNIQUE("user_id","role_id","game_id")
);
--> statement-breakpoint
CREATE TABLE "heroes" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"name" varchar(255) NOT NULL,
	"industry" varchar(50) NOT NULL,
	"game_id" bigint NOT NULL,
	"last_update_dt" timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
	"last_update_user" varchar(255) DEFAULT 'admin',
	CONSTRAINT "heroes_game_id_name_key" UNIQUE("name","game_id")
);
--> statement-breakpoint
CREATE TABLE "tags" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"name" varchar(255) NOT NULL,
	CONSTRAINT "tags_name_key" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "games" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"name" varchar(255) NOT NULL,
	"slug" varchar(255) NOT NULL,
	"type" varchar(50) NOT NULL,
	"last_update_dt" timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
	"last_update_user" varchar(255) DEFAULT 'admin',
	CONSTRAINT "games_name_key" UNIQUE("name"),
	CONSTRAINT "games_slug_key" UNIQUE("slug"),
	CONSTRAINT "games_type_check" CHECK ((type)::text = ANY (ARRAY[('CARDS'::character varying)::text, ('BOARDS'::character varying)::text]))
);
--> statement-breakpoint
CREATE TABLE "refresh_tokens" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"token" varchar(255) NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "refresh_tokens_token_key" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "permissions" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(100) NOT NULL,
	"description" text,
	"created_at" timestamp DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT "permissions_name_key" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"username" varchar(32) NOT NULL,
	"email" varchar(255) NOT NULL,
	"password_hash" varchar(255),
	"is_verified" boolean DEFAULT false NOT NULL,
	"status" varchar(16) DEFAULT 'pending' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"role_id" integer,
	CONSTRAINT "users_email_key" UNIQUE("email"),
	CONSTRAINT "users_username_key" UNIQUE("username")
);
--> statement-breakpoint
CREATE TABLE "role_permissions" (
	"id" serial PRIMARY KEY NOT NULL,
	"role_id" integer NOT NULL,
	"permission_id" integer NOT NULL,
	"created_at" timestamp DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT "role_permissions_role_id_permission_id_key" UNIQUE("role_id","permission_id")
);
--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "push_subscriptions_endpoint_key" UNIQUE("endpoint")
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"url" text,
	"is_read" boolean DEFAULT false,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "card_files" (
	"id" serial PRIMARY KEY NOT NULL,
	"card_id" integer,
	"file_type" integer NOT NULL,
	"filename" text NOT NULL,
	"original_name" text NOT NULL,
	"mime_type" text,
	"size_bytes" integer,
	"uploaded_by" text NOT NULL,
	"uploaded_at" timestamp DEFAULT now(),
	CONSTRAINT "card_files_card_id_file_type_key" UNIQUE("file_type","card_id"),
	CONSTRAINT "card_files_file_type_check" CHECK (file_type = ANY (ARRAY[1, 2, 3]))
);
--> statement-breakpoint
CREATE TABLE "card_tags" (
	"card_id" bigint NOT NULL,
	"tag_id" bigint NOT NULL,
	CONSTRAINT "card_tags_pkey" PRIMARY KEY("tag_id","card_id")
);
--> statement-breakpoint
ALTER TABLE "password_resets" ADD CONSTRAINT "password_resets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cards" ADD CONSTRAINT "cards_hero_id_fkey" FOREIGN KEY ("hero_id") REFERENCES "public"."heroes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cards" ADD CONSTRAINT "cards_movie_id_fkey" FOREIGN KEY ("movie_id") REFERENCES "public"."movies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movies" ADD CONSTRAINT "movies_hero_id_fkey" FOREIGN KEY ("hero_id") REFERENCES "public"."heroes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_game_roles" ADD CONSTRAINT "user_game_roles_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_game_roles" ADD CONSTRAINT "user_game_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "heroes" ADD CONSTRAINT "heroes_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "public"."system_roles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "public"."permissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "public"."system_roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_files" ADD CONSTRAINT "card_files_card_id_fkey" FOREIGN KEY ("card_id") REFERENCES "public"."cards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_tags" ADD CONSTRAINT "card_tags_card_id_fkey" FOREIGN KEY ("card_id") REFERENCES "public"."cards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_tags" ADD CONSTRAINT "card_tags_tag_id_fkey" FOREIGN KEY ("tag_id") REFERENCES "public"."tags"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_cards_hero_movie_name" ON "cards" USING btree ("hero_id","movie_id","name");--> statement-breakpoint
CREATE INDEX "idx_movies_hero_id" ON "movies" USING btree ("hero_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_movies_hero_title" ON "movies" USING btree ("hero_id","title");--> statement-breakpoint
CREATE INDEX "idx_heroes_game_id" ON "heroes" USING btree ("game_id");--> statement-breakpoint
CREATE INDEX "idx_users_role_id" ON "users" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "idx_role_permissions_permission_id" ON "role_permissions" USING btree ("permission_id");--> statement-breakpoint
CREATE INDEX "idx_role_permissions_role_id" ON "role_permissions" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "push_subscriptions_user_id_idx" ON "push_subscriptions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "notifications_user_id_is_read_idx" ON "notifications" USING btree ("user_id","is_read");--> statement-breakpoint
CREATE INDEX "idx_card_files_card_id" ON "card_files" USING btree ("card_id");--> statement-breakpoint
CREATE INDEX "idx_card_tags_card_id" ON "card_tags" USING btree ("card_id");--> statement-breakpoint
CREATE INDEX "idx_card_tags_tag_id" ON "card_tags" USING btree ("tag_id");--> statement-breakpoint
CREATE MATERIALIZED VIEW "public"."movie_stats" AS (SELECT m.id AS movie_id, m.hero_id, m.title, m.need_review, m.locked, m.last_update_user, m.last_update_dt, count(c.id) AS total_cards, count( CASE WHEN c.need_review = true THEN 1 ELSE NULL::integer END) AS total_cards_need_review, CASE WHEN count(c.id) < 5 OR count( CASE WHEN c.need_review = true THEN 1 ELSE NULL::integer END) > 0 THEN false ELSE true END AS done FROM movies m LEFT JOIN cards c ON c.movie_id = m.id GROUP BY m.id, m.hero_id, m.title, m.need_review, m.locked, m.last_update_user, m.last_update_dt);--> statement-breakpoint
CREATE MATERIALIZED VIEW "public"."hero_stats" AS (SELECT h.id AS hero_id, h.name, h.industry, h.game_id, count(DISTINCT m.id) AS total_movies, count(DISTINCT CASE WHEN ms.done = false THEN m.id ELSE NULL::bigint END) AS pending_movies, count(DISTINCT c.id) AS total_cards, count(DISTINCT CASE WHEN c.need_review = true THEN c.id ELSE NULL::bigint END) AS cards_need_review FROM heroes h LEFT JOIN movies m ON m.hero_id = h.id LEFT JOIN movie_stats ms ON ms.movie_id = m.id LEFT JOIN cards c ON c.hero_id = h.id GROUP BY h.id, h.name, h.industry, h.game_id);--> statement-breakpoint
CREATE MATERIALIZED VIEW "public"."tag_stats" AS (SELECT t.id AS tag_id, t.name AS tag_name, count(ct.card_id) AS card_count, count(DISTINCT c.hero_id) AS hero_count FROM tags t LEFT JOIN card_tags ct ON ct.tag_id = t.id LEFT JOIN cards c ON c.id = ct.card_id GROUP BY t.id, t.name);--> statement-breakpoint
CREATE VIEW "public"."user_permissions" AS (SELECT u.id AS user_id, u.username, u.email, sr.id AS role_id, sr.name AS role_name, p.id AS permission_id, p.name AS permission_name FROM users u LEFT JOIN system_roles sr ON u.role_id = sr.id LEFT JOIN role_permissions rp ON sr.id = rp.role_id LEFT JOIN permissions p ON rp.permission_id = p.id);