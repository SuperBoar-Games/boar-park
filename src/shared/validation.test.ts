import { describe, expect, test } from 'bun:test';
import { Email, Password, RoleName, Username } from './validation';

describe('Username', () => {
    test('accepts existing-style names', () => {
        expect(Username.parse('claude_test')).toBe('claude_test');
        expect(Username.parse('  Abc ')).toBe('Abc');
    });

    test('rejects too short, too long and odd characters', () => {
        for (const bad of ['ab', 'a'.repeat(33), 'has space', 'dot.name', 'emoji🐗']) {
            expect(Username.safeParse(bad).success).toBe(false);
        }
    });
});

describe('Email', () => {
    test('normalises case and whitespace', () => {
        expect(Email.parse('  Someone@Example.COM ')).toBe('someone@example.com');
    });

    test('rejects malformed addresses', () => {
        expect(Email.safeParse('not-an-email').success).toBe(false);
    });
});

describe('Password', () => {
    test('needs at least 8 characters', () => {
        expect(Password.safeParse('1234567').success).toBe(false);
        expect(Password.safeParse('12345678').success).toBe(true);
    });
});

describe('RoleName', () => {
    test('lowercase letters and underscores only', () => {
        expect(RoleName.safeParse('card_editor').success).toBe(true);
        expect(RoleName.safeParse('Editor').success).toBe(false);
        expect(RoleName.safeParse('x').success).toBe(false);
    });
});
