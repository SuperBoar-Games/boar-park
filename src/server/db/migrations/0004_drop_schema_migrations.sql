-- Bookkeeping of the removed scripts/run-migrations.sh; Drizzle records migrations in drizzle.__drizzle_migrations.
DROP TABLE IF EXISTS "public"."schema_migrations";
