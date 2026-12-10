import { createServerFn } from '@tanstack/react-start';
import { count, desc, eq, inArray, sql } from 'drizzle-orm';
import { can } from '~/shared/viewer';
import { authed } from '../auth/middleware';
import { db } from '../db/client';
import { cards, games, heroes, movies, users } from '../db/schema';

const DONE_MIN_CARDS = 5;

export const getDashboard = createServerFn({ method: 'GET' })
    .middleware([authed])
    .handler(async ({ context: { viewer } }) => {
        let people: { total: number; pending: { id: number; username: string; email: string; createdAt: Date }[] } | null = null;
        if (can(viewer, 'users:read')) {
            const [total] = await db.select({ n: count() }).from(users);
            const pending = await db
                .select({ id: users.id, username: users.username, email: users.email, createdAt: users.createdAt })
                .from(users)
                .where(eq(users.status, 'pending'))
                .orderBy(desc(users.createdAt))
                .limit(5);
            people = { total: total?.n ?? 0, pending };
        }

        const visible = (await db.select({ id: games.id, name: games.name, slug: games.slug, type: games.type }).from(games)).filter((g) =>
            can(viewer, 'talkies:read', g.id),
        );
        const ids = visible.map((g) => g.id);

        const perMovie = ids.length
            ? await db
                  .select({
                      gameId: heroes.gameId,
                      heroId: heroes.id,
                      total: sql<number>`count(${cards.id})::int`,
                      review: sql<number>`count(${cards.id}) filter (where ${cards.needReview})::int`,
                  })
                  .from(movies)
                  .innerJoin(heroes, eq(heroes.id, movies.heroId))
                  .leftJoin(cards, eq(cards.movieId, movies.id))
                  .where(inArray(heroes.gameId, ids))
                  .groupBy(movies.id, heroes.id)
            : [];
        const heroCounts = ids.length
            ? await db.select({ gameId: heroes.gameId, n: count() }).from(heroes).where(inArray(heroes.gameId, ids)).groupBy(heroes.gameId)
            : [];

        const gameStats = visible.map((g) => {
            const ms = perMovie.filter((m) => m.gameId === g.id);
            return {
                ...g,
                heroes: heroCounts.find((h) => h.gameId === g.id)?.n ?? 0,
                movies: ms.length,
                moviesDone: ms.filter((m) => m.total >= DONE_MIN_CARDS && m.review === 0).length,
                cards: ms.reduce((s, m) => s + m.total, 0),
                reviewCards: ms.reduce((s, m) => s + m.review, 0),
            };
        });

        return { people, games: gameStats };
    });
