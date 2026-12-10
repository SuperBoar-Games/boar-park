import { createServerFn } from '@tanstack/react-start';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { Id } from '~/shared/validation';
import { authedWrite, HttpError, notFound, requirePermission } from '../auth/middleware';
import { db } from '../db/client';
import { cardFiles, cards, heroes, movies } from '../db/schema';
import { publish } from '../events';
import { type FileType, removeCardFile, storedName, validateUpload, writeCardFile } from '../media';

const FileTypeSchema = z.coerce.number().pipe(z.union([z.literal(1), z.literal(2), z.literal(3)]));

async function cardForFiles(cardId: number) {
    const [row] = await db
        .select({ gameId: heroes.gameId, filesLocked: movies.filesLocked })
        .from(cards)
        .innerJoin(heroes, eq(heroes.id, cards.heroId))
        .leftJoin(movies, eq(movies.id, cards.movieId))
        .where(eq(cards.id, cardId));
    if (!row) notFound('Card');
    if (row.filesLocked) throw new HttpError(409, 'Files are locked for this movie.');
    return row;
}

export const uploadCardFile = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator((input: FormData) => {
        if (!(input instanceof FormData)) throw new HttpError(400, 'Expected a file upload.');
        const file = input.get('file');
        if (!(file instanceof File)) throw new HttpError(400, 'Choose a file.');
        return { cardId: Id.parse(Number(input.get('cardId'))), fileType: FileTypeSchema.parse(input.get('fileType')) as FileType, file };
    })
    .handler(async ({ data, context: { viewer } }) => {
        const card = await cardForFiles(data.cardId);
        requirePermission(viewer, 'files:create', card.gameId);
        const problem = validateUpload(data.fileType, data.file);
        if (problem) throw new HttpError(400, problem);

        const filename = storedName(data.fileType, data.file.name);
        const [previous] = await db
            .select({ filename: cardFiles.filename })
            .from(cardFiles)
            .where(and(eq(cardFiles.cardId, data.cardId), eq(cardFiles.fileType, data.fileType)));

        await writeCardFile(data.cardId, filename, data.file);
        await db
            .insert(cardFiles)
            .values({
                cardId: data.cardId,
                fileType: data.fileType,
                filename,
                originalName: data.file.name.slice(0, 255),
                mimeType: data.file.type || null,
                sizeBytes: data.file.size,
                uploadedBy: viewer.username,
            })
            .onConflictDoUpdate({
                target: [cardFiles.fileType, cardFiles.cardId],
                set: {
                    filename,
                    originalName: data.file.name.slice(0, 255),
                    mimeType: data.file.type || null,
                    sizeBytes: data.file.size,
                    uploadedBy: viewer.username,
                    uploadedAt: new Date(),
                },
            });
        if (previous && previous.filename !== filename) await removeCardFile(data.cardId, previous.filename);
        publish({ type: 'game', gameId: card.gameId });
    });

export const deleteCardFile = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(z.object({ cardId: Id, fileType: FileTypeSchema }))
    .handler(async ({ data, context: { viewer } }) => {
        const card = await cardForFiles(data.cardId);
        requirePermission(viewer, 'files:delete', card.gameId);
        const [row] = await db
            .delete(cardFiles)
            .where(and(eq(cardFiles.cardId, data.cardId), eq(cardFiles.fileType, data.fileType)))
            .returning({ filename: cardFiles.filename });
        if (!row) notFound('File');
        await removeCardFile(data.cardId, row.filename);
        publish({ type: 'game', gameId: card.gameId });
    });
