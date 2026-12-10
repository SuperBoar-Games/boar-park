import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { createServerFn } from '@tanstack/react-start';
import { asc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { CARD_TYPES, Id } from '~/shared/validation';
import { can } from '~/shared/viewer';
import { authed, authedWrite, HttpError, notFound, requirePermission } from '../auth/middleware';
import { db } from '../db/client';
import { isUniqueViolation } from '../db/errors';
import { cardFiles, cards, cardTags, games, heroes, movies, tags } from '../db/schema';
import { publish } from '../events';
import { type FILE_TYPES, MEDIA_ROOT } from '../media';

// A movie counts as done once it has at least this many cards and none are flagged for review
// (same rule as the old movie_stats view).
const DONE_MIN_CARDS = 5;

// ---------- Lookups ----------

async function gameBySlug(slug: string) {
    const [game] = await db.select().from(games).where(eq(games.slug, slug));
    return game ?? notFound('Game');
}

async function heroCtx(heroId: number) {
    const [row] = await db
        .select({ hero: heroes, game: { id: games.id, name: games.name, slug: games.slug } })
        .from(heroes)
        .innerJoin(games, eq(games.id, heroes.gameId))
        .where(eq(heroes.id, heroId));
    return row ?? notFound('Hero');
}

async function movieCtx(movieId: number) {
    const [row] = await db
        .select({
            movie: movies,
            hero: { id: heroes.id, name: heroes.name, gameId: heroes.gameId },
            game: { id: games.id, name: games.name, slug: games.slug },
        })
        .from(movies)
        .innerJoin(heroes, eq(heroes.id, movies.heroId))
        .innerJoin(games, eq(games.id, heroes.gameId))
        .where(eq(movies.id, movieId));
    return row ?? notFound('Movie');
}

async function cardCtx(cardId: number) {
    const [row] = await db
        .select({ card: cards, gameId: heroes.gameId, locked: movies.locked, filesLocked: movies.filesLocked })
        .from(cards)
        .innerJoin(heroes, eq(heroes.id, cards.heroId))
        .leftJoin(movies, eq(movies.id, cards.movieId))
        .where(eq(cards.id, cardId));
    return row ?? notFound('Card');
}

function assertUnlocked(locked: boolean | null) {
    if (locked) throw new HttpError(409, 'This movie is locked. Unlock it to make changes.');
}

const audit = (username: string) => ({ lastUpdateUser: username, lastUpdateDt: new Date() });

async function removeCardDirs(cardIds: number[]) {
    await Promise.all(cardIds.map((id) => rm(join(MEDIA_ROOT, 'talkies/cards', String(id)), { recursive: true, force: true })));
}

function conflict(error: unknown, message: string): never {
    if (isUniqueViolation(error)) throw new HttpError(409, message);
    throw error;
}

// ---------- Game overview ----------

export const getGameOverview = createServerFn({ method: 'GET' })
    .middleware([authed])
    .validator(z.object({ slug: z.string().max(255) }))
    .handler(async ({ data, context: { viewer } }) => {
        const game = await gameBySlug(data.slug);
        requirePermission(viewer, 'talkies:read', game.id);

        const movieStats = db
            .select({
                id: movies.id,
                heroId: movies.heroId,
                total: sql<number>`count(${cards.id})::int`.as('total'),
                review: sql<number>`count(${cards.id}) filter (where ${cards.needReview})::int`.as('review'),
            })
            .from(movies)
            .leftJoin(cards, eq(cards.movieId, movies.id))
            .groupBy(movies.id)
            .as('ms');

        const heroRows = await db
            .select({
                id: heroes.id,
                name: heroes.name,
                industry: heroes.industry,
                movies: sql<number>`count(${movieStats.id})::int`,
                pendingMovies: sql<number>`count(${movieStats.id}) filter (where ${movieStats.total} < ${DONE_MIN_CARDS} or ${movieStats.review} > 0)::int`,
                cards: sql<number>`coalesce(sum(${movieStats.total}), 0)::int`,
                reviewCards: sql<number>`coalesce(sum(${movieStats.review}), 0)::int`,
            })
            .from(heroes)
            .leftJoin(movieStats, eq(movieStats.heroId, heroes.id))
            .where(eq(heroes.gameId, game.id))
            .groupBy(heroes.id)
            .orderBy(asc(heroes.industry), asc(heroes.name));

        const tagRows = await db
            .select({
                id: tags.id,
                name: tags.name,
                cards: sql<number>`count(${cardTags.cardId})::int`,
            })
            .from(tags)
            .leftJoin(cardTags, eq(cardTags.tagId, tags.id))
            .groupBy(tags.id)
            .orderBy(asc(tags.name));

        return {
            game: { id: game.id, name: game.name, slug: game.slug, type: game.type },
            heroes: heroRows,
            tags: tagRows,
            can: {
                heroes: {
                    create: can(viewer, 'heroes:create', game.id),
                    update: can(viewer, 'heroes:update', game.id),
                    delete: can(viewer, 'heroes:delete', game.id),
                },
                tags: { create: can(viewer, 'tags:create', game.id), update: can(viewer, 'tags:update', game.id), delete: can(viewer, 'tags:delete', game.id) },
            },
        };
    });

// ---------- Heroes ----------

const HeroInput = z.object({
    name: z.string().trim().min(1, 'Enter a name.').max(255),
    industry: z.string().trim().min(1, 'Enter an industry.').max(50),
});

export const createHero = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(HeroInput.extend({ gameId: Id }))
    .handler(async ({ data, context: { viewer } }) => {
        requirePermission(viewer, 'heroes:create', data.gameId);
        const [row] = await db
            .insert(heroes)
            .values({ name: data.name, industry: data.industry, gameId: data.gameId, lastUpdateUser: viewer.username })
            .returning({ id: heroes.id })
            .catch((e) => conflict(e, 'A hero with that name exists.'));
        publish({ type: 'game', gameId: data.gameId });
        return { id: row?.id ?? 0 };
    });

export const updateHero = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(HeroInput.extend({ id: Id }))
    .handler(async ({ data, context: { viewer } }) => {
        const { hero } = await heroCtx(data.id);
        requirePermission(viewer, 'heroes:update', hero.gameId);
        await db
            .update(heroes)
            .set({ name: data.name, industry: data.industry, ...audit(viewer.username) })
            .where(eq(heroes.id, data.id))
            .catch((e) => conflict(e, 'A hero with that name exists.'));
        publish({ type: 'game', gameId: hero.gameId });
    });

export const deleteHero = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(z.object({ id: Id }))
    .handler(async ({ data, context: { viewer } }) => {
        const { hero } = await heroCtx(data.id);
        requirePermission(viewer, 'heroes:delete', hero.gameId);
        const cardIds = (await db.select({ id: cards.id }).from(cards).where(eq(cards.heroId, data.id))).map((c) => c.id);
        await db.delete(heroes).where(eq(heroes.id, data.id));
        await removeCardDirs(cardIds);
        publish({ type: 'game', gameId: hero.gameId });
    });

// ---------- Hero page ----------

export const getHero = createServerFn({ method: 'GET' })
    .middleware([authed])
    .validator(z.object({ id: Id }))
    .handler(async ({ data, context: { viewer } }) => {
        const { hero, game } = await heroCtx(data.id);
        requirePermission(viewer, 'talkies:read', game.id);

        const movieRows = await db
            .select({
                id: movies.id,
                title: movies.title,
                needReview: movies.needReview,
                locked: movies.locked,
                filesLocked: movies.filesLocked,
                lastUpdateUser: movies.lastUpdateUser,
                lastUpdateDt: movies.lastUpdateDt,
                cards: sql<number>`count(${cards.id})::int`,
                reviewCards: sql<number>`count(${cards.id}) filter (where ${cards.needReview})::int`,
            })
            .from(movies)
            .leftJoin(cards, eq(cards.movieId, movies.id))
            .where(eq(movies.heroId, data.id))
            .groupBy(movies.id)
            .orderBy(asc(movies.title));

        const cardRows = await db
            .select({
                id: cards.id,
                movieId: cards.movieId,
                name: cards.name,
                type: cards.type,
                callSign: cards.callSign,
                abilityText: cards.abilityText,
                abilityText2: cards.abilityText2,
                needReview: cards.needReview,
            })
            .from(cards)
            .where(eq(cards.heroId, data.id))
            .orderBy(asc(cards.type), asc(cards.id));

        const gid = game.id;
        return {
            hero: { id: hero.id, name: hero.name, industry: hero.industry },
            game,
            movies: movieRows.map((m) => ({ ...m, done: m.cards >= DONE_MIN_CARDS && m.reviewCards === 0 })),
            cards: cardRows,
            can: {
                hero: { update: can(viewer, 'heroes:update', gid), delete: can(viewer, 'heroes:delete', gid) },
                movies: { create: can(viewer, 'movies:create', gid), update: can(viewer, 'movies:update', gid), delete: can(viewer, 'movies:delete', gid) },
                cards: { create: can(viewer, 'cards:create', gid), update: can(viewer, 'cards:update', gid), delete: can(viewer, 'cards:delete', gid) },
            },
        };
    });

// ---------- Movies ----------

const Title = z.string().trim().min(1, 'Enter a title.').max(255);

export const createMovie = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(z.object({ heroId: Id, title: Title }))
    .handler(async ({ data, context: { viewer } }) => {
        const { hero } = await heroCtx(data.heroId);
        requirePermission(viewer, 'movies:create', hero.gameId);
        const [row] = await db
            .insert(movies)
            .values({ heroId: data.heroId, title: data.title, lastUpdateUser: viewer.username })
            .returning({ id: movies.id })
            .catch((e) => conflict(e, 'This hero already has a movie with that title.'));
        publish({ type: 'game', gameId: hero.gameId });
        return { id: row?.id ?? 0 };
    });

export const updateMovie = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(z.object({ id: Id, title: Title }))
    .handler(async ({ data, context: { viewer } }) => {
        const { movie, hero } = await movieCtx(data.id);
        requirePermission(viewer, 'movies:update', hero.gameId);
        assertUnlocked(movie.locked);
        await db
            .update(movies)
            .set({ title: data.title, ...audit(viewer.username) })
            .where(eq(movies.id, data.id))
            .catch((e) => conflict(e, 'This hero already has a movie with that title.'));
        publish({ type: 'game', gameId: hero.gameId });
    });

export const setMovieFlags = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(z.object({ id: Id, needReview: z.boolean().optional(), locked: z.boolean().optional(), filesLocked: z.boolean().optional() }))
    .handler(async ({ data, context: { viewer } }) => {
        const { movie, hero } = await movieCtx(data.id);
        requirePermission(viewer, 'movies:update', hero.gameId);
        if (data.needReview !== undefined) assertUnlocked(movie.locked && data.locked !== false);
        await db
            .update(movies)
            .set({
                ...(data.needReview !== undefined && { needReview: data.needReview }),
                ...(data.locked !== undefined && { locked: data.locked }),
                ...(data.filesLocked !== undefined && { filesLocked: data.filesLocked }),
                ...audit(viewer.username),
            })
            .where(eq(movies.id, data.id));
        publish({ type: 'game', gameId: hero.gameId });
    });

export const deleteMovie = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(z.object({ id: Id }))
    .handler(async ({ data, context: { viewer } }) => {
        const { movie, hero } = await movieCtx(data.id);
        requirePermission(viewer, 'movies:delete', hero.gameId);
        assertUnlocked(movie.locked);
        const cardIds = (await db.select({ id: cards.id }).from(cards).where(eq(cards.movieId, data.id))).map((c) => c.id);
        await db.delete(movies).where(eq(movies.id, data.id));
        await removeCardDirs(cardIds);
        publish({ type: 'game', gameId: hero.gameId });
    });

// ---------- Movie page ----------

export const getMovie = createServerFn({ method: 'GET' })
    .middleware([authed])
    .validator(z.object({ id: Id }))
    .handler(async ({ data, context: { viewer } }) => {
        const { movie, hero, game } = await movieCtx(data.id);
        requirePermission(viewer, 'talkies:read', game.id);

        const cardRows = await db
            .select({
                id: cards.id,
                name: cards.name,
                type: cards.type,
                callSign: cards.callSign,
                abilityText: cards.abilityText,
                abilityText2: cards.abilityText2,
                needReview: cards.needReview,
            })
            .from(cards)
            .where(eq(cards.movieId, data.id))
            .orderBy(asc(cards.type), asc(cards.id));
        const ids = cardRows.map((c) => c.id);

        const tagRows = ids.length
            ? await db
                  .select({ cardId: cardTags.cardId, id: tags.id, name: tags.name })
                  .from(cardTags)
                  .innerJoin(tags, eq(tags.id, cardTags.tagId))
                  .where(inArray(cardTags.cardId, ids))
                  .orderBy(asc(tags.name))
            : [];
        const fileRows = ids.length
            ? await db
                  .select({
                      cardId: cardFiles.cardId,
                      fileType: cardFiles.fileType,
                      originalName: cardFiles.originalName,
                      sizeBytes: cardFiles.sizeBytes,
                      uploadedBy: cardFiles.uploadedBy,
                      uploadedAt: cardFiles.uploadedAt,
                  })
                  .from(cardFiles)
                  .where(inArray(cardFiles.cardId, ids))
            : [];
        const allTags = await db.select({ id: tags.id, name: tags.name }).from(tags).orderBy(asc(tags.name));

        const gid = game.id;
        const stamp = movie.lastUpdateDt?.getTime() ?? 0;
        return {
            movie: { id: movie.id, title: movie.title, needReview: movie.needReview, locked: movie.locked, filesLocked: Boolean(movie.filesLocked) },
            hero,
            game,
            allTags,
            cards: cardRows.map((c) => ({
                ...c,
                tags: tagRows.filter((t) => t.cardId === c.id).map(({ id, name }) => ({ id, name })),
                files: fileRows
                    .filter((f) => f.cardId === c.id)
                    .map((f) => ({
                        fileType: f.fileType as keyof typeof FILE_TYPES,
                        originalName: f.originalName,
                        sizeBytes: f.sizeBytes,
                        uploadedBy: f.uploadedBy,
                        url: `/files/cards/${c.id}/${f.fileType}?v=${f.uploadedAt?.getTime() ?? stamp}`,
                    })),
            })),
            can: {
                movie: { update: can(viewer, 'movies:update', gid) },
                cards: { create: can(viewer, 'cards:create', gid), update: can(viewer, 'cards:update', gid), delete: can(viewer, 'cards:delete', gid) },
                files: { create: can(viewer, 'files:create', gid), delete: can(viewer, 'files:delete', gid) },
            },
        };
    });

// ---------- Cards ----------

const CardInput = z.object({
    name: z.string().trim().min(1, 'Enter a name.').max(255),
    type: z.enum(CARD_TYPES),
    callSign: z.string().trim().max(2000),
    abilityText: z.string().trim().min(1, 'Enter the first ability.').max(5000),
    abilityText2: z.string().trim().max(5000),
});

export const createCard = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(CardInput.extend({ movieId: Id }))
    .handler(async ({ data, context: { viewer } }) => {
        const { movie, hero } = await movieCtx(data.movieId);
        requirePermission(viewer, 'cards:create', hero.gameId);
        assertUnlocked(movie.locked);
        await db
            .insert(cards)
            .values({
                heroId: hero.id,
                movieId: movie.id,
                name: data.name,
                type: data.type,
                callSign: data.callSign || null,
                abilityText: data.abilityText,
                abilityText2: data.abilityText2 || null,
                lastUpdateUser: viewer.username,
            })
            .catch((e) => conflict(e, 'This movie already has a card with that name.'));
        publish({ type: 'game', gameId: hero.gameId });
    });

export const updateCard = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(CardInput.extend({ id: Id }))
    .handler(async ({ data, context: { viewer } }) => {
        const ctx = await cardCtx(data.id);
        requirePermission(viewer, 'cards:update', ctx.gameId);
        assertUnlocked(ctx.locked);
        await db
            .update(cards)
            .set({
                name: data.name,
                type: data.type,
                callSign: data.callSign || null,
                abilityText: data.abilityText,
                abilityText2: data.abilityText2 || null,
                ...audit(viewer.username),
            })
            .where(eq(cards.id, data.id))
            .catch((e) => conflict(e, 'This movie already has a card with that name.'));
        publish({ type: 'game', gameId: ctx.gameId });
    });

export const setCardReview = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(z.object({ id: Id, needReview: z.boolean() }))
    .handler(async ({ data, context: { viewer } }) => {
        const ctx = await cardCtx(data.id);
        requirePermission(viewer, 'cards:update', ctx.gameId);
        assertUnlocked(ctx.locked);
        await db
            .update(cards)
            .set({ needReview: data.needReview, ...audit(viewer.username) })
            .where(eq(cards.id, data.id));
        publish({ type: 'game', gameId: ctx.gameId });
    });

export const setCardTags = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(z.object({ id: Id, tagIds: z.array(Id).max(100) }))
    .handler(async ({ data, context: { viewer } }) => {
        const ctx = await cardCtx(data.id);
        requirePermission(viewer, 'cards:update', ctx.gameId);
        assertUnlocked(ctx.locked);
        const ids = [...new Set(data.tagIds)];
        await db.transaction(async (tx) => {
            await tx.delete(cardTags).where(eq(cardTags.cardId, data.id));
            if (ids.length) await tx.insert(cardTags).values(ids.map((tagId) => ({ cardId: data.id, tagId })));
            await tx.update(cards).set(audit(viewer.username)).where(eq(cards.id, data.id));
        });
        publish({ type: 'game', gameId: ctx.gameId });
    });

export const deleteCard = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(z.object({ id: Id }))
    .handler(async ({ data, context: { viewer } }) => {
        const ctx = await cardCtx(data.id);
        requirePermission(viewer, 'cards:delete', ctx.gameId);
        assertUnlocked(ctx.locked);
        await db.delete(cards).where(eq(cards.id, data.id));
        await removeCardDirs([data.id]);
        publish({ type: 'game', gameId: ctx.gameId });
    });

// ---------- Tags (shared across heroes) ----------

const TagName = z.string().trim().min(1, 'Enter a tag name.').max(255);

export const createTag = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(z.object({ gameId: Id, name: TagName }))
    .handler(async ({ data, context: { viewer } }) => {
        requirePermission(viewer, 'tags:create', data.gameId);
        const [row] = await db
            .insert(tags)
            .values({ name: data.name })
            .returning({ id: tags.id, name: tags.name })
            .catch((e) => conflict(e, 'That tag exists.'));
        publish({ type: 'game', gameId: data.gameId });
        return row;
    });

export const renameTag = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(z.object({ gameId: Id, id: Id, name: TagName }))
    .handler(async ({ data, context: { viewer } }) => {
        requirePermission(viewer, 'tags:update', data.gameId);
        const [row] = await db
            .update(tags)
            .set({ name: data.name })
            .where(eq(tags.id, data.id))
            .returning({ id: tags.id })
            .catch((e) => conflict(e, 'That tag exists.'));
        if (!row) notFound('Tag');
        publish({ type: 'game', gameId: data.gameId });
    });

export const deleteTag = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(z.object({ gameId: Id, id: Id }))
    .handler(async ({ data, context: { viewer } }) => {
        requirePermission(viewer, 'tags:delete', data.gameId);
        await db.delete(tags).where(eq(tags.id, data.id));
        publish({ type: 'game', gameId: data.gameId });
    });
