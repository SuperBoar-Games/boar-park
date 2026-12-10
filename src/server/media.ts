import { mkdir, unlink } from 'node:fs/promises';
import { extname, join } from 'node:path';

// Card files live under <app dir>/media; nginx serves the same tree from an internal location.
export const MEDIA_ROOT = join(process.cwd(), 'media');
const CARDS = 'talkies/cards';

export const FILE_TYPES = {
    1: { key: 'design', label: 'Design' },
    2: { key: 'image', label: 'Image' },
    3: { key: 'print', label: 'Print' },
} as const;
export type FileType = keyof typeof FILE_TYPES;

export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
// Never stored: types a browser could execute if the file were ever served inline
const FORBIDDEN_EXT = new Set(['.html', '.htm', '.shtml', '.xhtml', '.svg', '.xml', '.js', '.mjs', '.cjs']);
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const IMAGE_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);

export function validateUpload(type: FileType, file: File): string | null {
    const ext = extname(file.name).toLowerCase();
    if (file.size === 0) return 'The file is empty.';
    if (file.size > MAX_UPLOAD_BYTES) return 'Files can be up to 100 MB.';
    if (FORBIDDEN_EXT.has(ext)) return `${ext} files aren't allowed.`;
    if (type === 2 && (!IMAGE_EXT.has(ext) || !IMAGE_MIME.has(file.type))) return 'Images must be PNG, JPEG or WebP.';
    return null;
}

export function storedName(type: FileType, originalName: string): string {
    return `${FILE_TYPES[type].key}${extname(originalName).toLowerCase()}`;
}

export const cardFileRel = (cardId: number, filename: string) => `${CARDS}/${cardId}/${filename}`;
export const cardFilePath = (cardId: number, filename: string) => join(MEDIA_ROOT, cardFileRel(cardId, filename));

export async function writeCardFile(cardId: number, filename: string, file: File): Promise<void> {
    await mkdir(join(MEDIA_ROOT, CARDS, String(cardId)), { recursive: true });
    await Bun.write(cardFilePath(cardId, filename), file);
}

export async function removeCardFile(cardId: number, filename: string): Promise<void> {
    await unlink(cardFilePath(cardId, filename)).catch(() => undefined);
}

export function safeZipName(name: string): string {
    return name.replace(/[^a-zA-Z0-9._\- ]/g, '_').trim() || 'file';
}
