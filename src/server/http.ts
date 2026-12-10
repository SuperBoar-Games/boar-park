// Plain HTTP handlers for what server functions can't do: the SSE stream, serving card files
// and ZIP downloads. Imported lazily from route files so none of this reaches the browser.
import { Readable } from 'node:stream';
import archiver from 'archiver';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { can, type Viewer } from '~/shared/viewer';
import { loadViewer } from './auth/access';
import { readSession } from './auth/session';
import { db } from './db/client';
import { cardFiles, cards, heroes, movies } from './db/schema';
import { isProduction } from './env';
import { type AppEvent, subscribe } from './events';
import { cardFilePath, cardFileRel, FILE_TYPES, safeZipName } from './media';

const text = (status: number, body: string) => new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });

async function currentViewer(): Promise<Viewer | null> {
    const session = await readSession();
    return session ? loadViewer(session.userId, session.impersonatorId) : null;
}

// ---------- Live updates ----------

export async function eventStream(request: Request): Promise<Response> {
    const viewer = await currentViewer();
    if (!viewer) return text(401, 'Not signed in');

    const encoder = new TextEncoder();
    let cleanup = () => {};
    const stream = new ReadableStream({
        start(controller) {
            const write = (chunk: string) => {
                try {
                    controller.enqueue(encoder.encode(chunk));
                } catch {
                    cleanup();
                }
            };
            write('retry: 5000\n\n');
            const unsubscribe = subscribe({ viewer, send: (e: AppEvent) => write(`event: change\ndata: ${JSON.stringify(e)}\n\n`) });
            // Comment lines keep proxies from closing an idle connection
            const ping = setInterval(() => write(': ping\n\n'), 25_000);
            cleanup = () => {
                clearInterval(ping);
                unsubscribe();
            };
            request.signal.addEventListener('abort', () => {
                cleanup();
                try {
                    controller.close();
                } catch {}
            });
        },
        cancel() {
            cleanup();
        },
    });
    return new Response(stream, {
        headers: {
            'content-type': 'text/event-stream',
            'cache-control': 'no-cache, no-transform',
            'x-accel-buffering': 'no',
        },
    });
}

// ---------- Card files ----------

export async function serveCardFile(cardId: number, fileType: number): Promise<Response> {
    const viewer = await currentViewer();
    if (!viewer) return text(401, 'Not signed in');
    const [row] = await db
        .select({ gameId: heroes.gameId, filename: cardFiles.filename, mimeType: cardFiles.mimeType, originalName: cardFiles.originalName })
        .from(cardFiles)
        .innerJoin(cards, eq(cards.id, cardFiles.cardId))
        .innerJoin(heroes, eq(heroes.id, cards.heroId))
        .where(and(eq(cardFiles.cardId, cardId), eq(cardFiles.fileType, fileType)));
    if (!row || !can(viewer, 'talkies:read', row.gameId)) return text(404, 'Not found');

    const headers = new Headers({
        'cache-control': 'private, max-age=3600',
        'x-content-type-options': 'nosniff',
        // Only images are shown inline; everything else downloads
        'content-disposition': `${fileType === 2 ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(row.originalName)}`,
    });
    if (row.mimeType) headers.set('content-type', row.mimeType);

    if (isProduction) {
        // nginx streams the file from its internal /media/ location
        headers.set('x-accel-redirect', `/media/${cardFileRel(cardId, row.filename)}`);
        return new Response(null, { headers });
    }
    const file = Bun.file(cardFilePath(cardId, row.filename));
    if (!(await file.exists())) return text(404, 'Not found');
    return new Response(file, { headers });
}

// ---------- ZIP downloads ----------

function parseTypes(url: URL): number[] {
    const types = (url.searchParams.get('types') ?? '1,2,3')
        .split(',')
        .map(Number)
        .filter((t) => t in FILE_TYPES);
    return [...new Set(types)];
}

type ZipEntry = { cardId: number; filename: string; path: string };

async function zipResponse(all: ZipEntry[], name: string): Promise<Response> {
    // A row whose file is gone from disk would abort the archive mid-stream
    const present = await Promise.all(all.map((e) => Bun.file(cardFilePath(e.cardId, e.filename)).exists()));
    const entries = all.filter((_, i) => present[i]);
    if (!entries.length) return text(404, 'No files of those types yet');
    const archive = archiver('zip', { zlib: { level: 6 } });
    const used = new Set<string>();
    for (const e of entries) {
        let path = e.path;
        for (let i = 2; used.has(path); i++) path = e.path.replace(/(\.[^./]+)?$/, ` (${i})$1`);
        used.add(path);
        archive.file(cardFilePath(e.cardId, e.filename), { name: path });
    }
    archive.finalize();
    return new Response(Readable.toWeb(archive) as unknown as ReadableStream, {
        headers: {
            'content-type': 'application/zip',
            'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(`${safeZipName(name)}-files.zip`)}`,
            'cache-control': 'no-store',
        },
    });
}

export async function downloadMovie(movieId: number, url: URL): Promise<Response> {
    const viewer = await currentViewer();
    if (!viewer) return text(401, 'Not signed in');
    const [movie] = await db
        .select({ title: movies.title, gameId: heroes.gameId })
        .from(movies)
        .innerJoin(heroes, eq(heroes.id, movies.heroId))
        .where(eq(movies.id, movieId));
    if (!movie || !can(viewer, 'talkies:read', movie.gameId)) return text(404, 'Not found');
    const types = parseTypes(url);
    if (!types.length) return text(400, 'Pick at least one file type');
    const rows = await db
        .select({ cardId: cards.id, card: cards.name, filename: cardFiles.filename })
        .from(cardFiles)
        .innerJoin(cards, eq(cards.id, cardFiles.cardId))
        .where(and(eq(cards.movieId, movieId), inArray(cardFiles.fileType, types)))
        .orderBy(asc(cards.name));
    if (!rows.length) return text(404, 'No files of those types yet');
    return zipResponse(
        rows.map((r) => ({ cardId: r.cardId, filename: r.filename, path: `${safeZipName(r.card)}/${r.filename}` })),
        movie.title,
    );
}

export async function downloadHero(heroId: number, url: URL): Promise<Response> {
    const viewer = await currentViewer();
    if (!viewer) return text(401, 'Not signed in');
    const [hero] = await db.select({ name: heroes.name, gameId: heroes.gameId }).from(heroes).where(eq(heroes.id, heroId));
    if (!hero || !can(viewer, 'talkies:read', hero.gameId)) return text(404, 'Not found');
    const types = parseTypes(url);
    if (!types.length) return text(400, 'Pick at least one file type');
    const rows = await db
        .select({ cardId: cards.id, card: cards.name, movie: movies.title, filename: cardFiles.filename })
        .from(cardFiles)
        .innerJoin(cards, eq(cards.id, cardFiles.cardId))
        .leftJoin(movies, eq(movies.id, cards.movieId))
        .where(and(eq(cards.heroId, heroId), inArray(cardFiles.fileType, types)))
        .orderBy(asc(movies.title), asc(cards.name));
    if (!rows.length) return text(404, 'No files of those types yet');
    return zipResponse(
        rows.map((r) => ({
            cardId: r.cardId,
            filename: r.filename,
            path: `${safeZipName(r.movie ?? 'No movie')}/${safeZipName(r.card)}/${r.filename}`,
        })),
        hero.name,
    );
}
