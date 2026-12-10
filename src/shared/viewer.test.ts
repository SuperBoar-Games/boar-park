import { describe, expect, test } from 'bun:test';
import { can, canAnywhere, isAdmin, type Viewer } from './viewer';

const base: Viewer = {
    id: 1,
    username: 'u',
    email: 'u@example.invalid',
    roles: [],
    globalPermissions: [],
    gamePermissions: {},
    impersonatedBy: null,
};

const admin: Viewer = {
    ...base,
    roles: [{ role: 'admin', gameId: null, gameName: null }],
    globalPermissions: ['users:read', 'cards:update'],
};

const editorOnGame1: Viewer = {
    ...base,
    roles: [{ role: 'editor', gameId: 1, gameName: 'Talkies' }],
    gamePermissions: { 1: ['cards:update', 'talkies:read'] },
};

describe('can', () => {
    test('global permission applies to every game and to no game', () => {
        expect(can(admin, 'cards:update')).toBe(true);
        expect(can(admin, 'cards:update', 1)).toBe(true);
        expect(can(admin, 'cards:update', 99)).toBe(true);
    });

    test('game permission applies only to that game', () => {
        expect(can(editorOnGame1, 'cards:update', 1)).toBe(true);
        expect(can(editorOnGame1, 'cards:update', 2)).toBe(false);
    });

    test('game permission does not leak into global checks', () => {
        expect(can(editorOnGame1, 'cards:update')).toBe(false);
    });

    test('missing permission is denied', () => {
        expect(can(editorOnGame1, 'cards:delete', 1)).toBe(false);
        expect(can(base, 'users:read')).toBe(false);
    });
});

describe('canAnywhere', () => {
    test('true when any game grants it', () => {
        expect(canAnywhere(editorOnGame1, 'talkies:read')).toBe(true);
        expect(canAnywhere(editorOnGame1, 'users:read')).toBe(false);
        expect(canAnywhere(admin, 'users:read')).toBe(true);
    });
});

describe('isAdmin', () => {
    test('only a global admin role counts', () => {
        expect(isAdmin(admin)).toBe(true);
        expect(isAdmin(editorOnGame1)).toBe(false);
        expect(isAdmin({ ...base, roles: [{ role: 'admin', gameId: 1, gameName: 'Talkies' }] })).toBe(false);
    });
});
