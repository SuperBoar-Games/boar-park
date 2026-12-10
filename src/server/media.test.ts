import { describe, expect, test } from 'bun:test';
import { safeZipName, storedName, validateUpload } from './media';

const file = (name: string, type: string, size = 10) => new File([new Uint8Array(size)], name, { type });

describe('validateUpload', () => {
    test('accepts design and print files of any non-script type', () => {
        expect(validateUpload(1, file('card.psd', 'application/octet-stream'))).toBeNull();
        expect(validateUpload(3, file('card.pdf', 'application/pdf'))).toBeNull();
    });

    test('rejects files a browser could run', () => {
        for (const name of ['x.html', 'x.HTM', 'x.svg', 'x.js', 'x.xhtml']) {
            expect(validateUpload(1, file(name, 'text/plain'))).not.toBeNull();
        }
    });

    test('images need an image extension and MIME type', () => {
        expect(validateUpload(2, file('a.png', 'image/png'))).toBeNull();
        expect(validateUpload(2, file('a.png', 'text/html'))).not.toBeNull();
        expect(validateUpload(2, file('a.gif', 'image/gif'))).not.toBeNull();
    });

    test('rejects empty files', () => {
        expect(validateUpload(1, file('a.psd', '', 0))).not.toBeNull();
    });
});

describe('storedName', () => {
    test('keeps only the lowercased extension of the upload', () => {
        expect(storedName(2, 'Bantu FINAL.PNG')).toBe('image.png');
        expect(storedName(1, '../../etc/passwd')).toBe('design');
    });
});

describe('safeZipName', () => {
    test('strips path separators and odd characters', () => {
        expect(safeZipName('ARK (Thatha)/design.psd')).toBe('ARK _Thatha__design.psd');
        expect(safeZipName('***')).toBe('___');
        expect(safeZipName('   ')).toBe('file');
    });
});
