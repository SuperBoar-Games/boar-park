import { SQL } from 'bun';
import { drizzle } from 'drizzle-orm/bun-sql';
import { env } from '../env';
import * as schema from './schema';

const client = new SQL({
    hostname: env.PGHOST,
    port: env.PGPORT,
    username: env.PGUSER,
    password: env.PGPASSWORD,
    database: env.PGDATABASE,
    max: 10,
});

export const db = drizzle({ client, schema });
export type Db = typeof db;
