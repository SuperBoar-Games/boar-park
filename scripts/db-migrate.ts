// Applies pending Drizzle migrations. Databases created before Drizzle already hold everything in
// 0000_baseline, so on those the baseline is recorded as applied instead of being run.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/bun-sql/migrator';
import { db } from '../src/server/db/client';

const MIGRATIONS = new URL('../src/server/db/migrations/', import.meta.url).pathname;
const journal = JSON.parse(readFileSync(`${MIGRATIONS}meta/_journal.json`, 'utf8')) as {
    entries: { tag: string; when: number }[];
};
const baseline = journal.entries[0];
if (baseline?.tag !== '0000_baseline') throw new Error('First migration must be 0000_baseline');

await db.execute(sql`CREATE SCHEMA IF NOT EXISTS drizzle`);
await db.execute(sql`CREATE TABLE IF NOT EXISTS drizzle.__drizzle_migrations (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at bigint)`);

const applied = await db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations`);
const legacy = await db.execute<{ exists: boolean }>(sql`SELECT to_regclass('public.users') IS NOT NULL AS exists`);

if (applied[0]?.n === 0 && legacy[0]?.exists) {
    const hash = createHash('sha256')
        .update(readFileSync(`${MIGRATIONS}${baseline.tag}.sql`, 'utf8'))
        .digest('hex');
    await db.execute(sql`INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES (${hash}, ${baseline.when})`);
    console.log('Existing database: recorded 0000_baseline as applied');
}

await migrate(db, { migrationsFolder: MIGRATIONS });
console.log('Migrations up to date');
process.exit(0);
