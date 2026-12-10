import { createHash, randomBytes } from 'node:crypto';
import { deleteCookie, getCookie, getRequestHeader, setCookie } from '@tanstack/react-start/server';
import { and, eq, gt, lt } from 'drizzle-orm';
import { db } from '../db/client';
import { sessions, users } from '../db/schema';
import { isProduction } from '../env';

// OWASP Session Management Cheat Sheet: opaque random id, HttpOnly + Secure + SameSite cookie,
// server-side expiry, new id on login, idle and absolute timeouts.
const COOKIE = isProduction ? '__Host-sb_session' : 'sb_session';
const IDLE_TIMEOUT_MS = 7 * 24 * 60 * 60 * 1000;
const ABSOLUTE_TIMEOUT_MS = 30 * 24 * 60 * 60 * 1000;
// Refresh last_seen_at at most this often, so every request isn't a write
const TOUCH_INTERVAL_MS = 5 * 60 * 1000;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

const COOKIE_ATTRS = { httpOnly: true, secure: isProduction, sameSite: 'lax', path: '/' } as const;

function writeCookie(token: string, expires: Date) {
    setCookie(COOKIE, token, { ...COOKIE_ATTRS, expires });
}

// A __Host- cookie must be cleared with the same Secure/Path attributes it was set with.
function clearCookie() {
    deleteCookie(COOKIE, COOKIE_ATTRS);
}

// Idle expiry, capped by the absolute timeout, so expires_at alone decides whether a session is dead
function nextExpiry(createdAt: number, now: number): Date {
    return new Date(Math.min(now + IDLE_TIMEOUT_MS, createdAt + ABSOLUTE_TIMEOUT_MS));
}

export async function createSession(userId: number, impersonatorId: number | null = null): Promise<void> {
    // Abandoned sessions are never read again, so sign-ins sweep them
    await purgeExpiredSessions();
    const token = randomBytes(32).toString('base64url');
    const now = Date.now();
    const expiresAt = nextExpiry(now, now);
    await db.insert(sessions).values({
        id: hashToken(token),
        userId,
        impersonatorId,
        userAgent: getRequestHeader('user-agent')?.slice(0, 500) ?? null,
        expiresAt,
    });
    writeCookie(token, expiresAt);
}

type SessionRow = typeof sessions.$inferSelect;

export async function readSession(): Promise<SessionRow | null> {
    const token = getCookie(COOKIE);
    if (!token) return null;

    const id = hashToken(token);
    const now = new Date();
    const [row] = await db
        .select({ session: sessions, status: users.status })
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.userId))
        .where(and(eq(sessions.id, id), gt(sessions.expiresAt, now)));

    if (row?.status !== 'active') {
        if (row) await db.delete(sessions).where(eq(sessions.id, id));
        clearCookie();
        return null;
    }

    if (now.getTime() - row.session.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
        const expiresAt = nextExpiry(row.session.createdAt.getTime(), now.getTime());
        await db.update(sessions).set({ lastSeenAt: now, expiresAt }).where(eq(sessions.id, id));
        writeCookie(token, expiresAt);
    }
    return row.session;
}

export async function destroySession(): Promise<void> {
    const token = getCookie(COOKIE);
    if (token) await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
    clearCookie();
}

export async function destroyAllSessions(userId: number): Promise<void> {
    await db.delete(sessions).where(eq(sessions.userId, userId));
}

async function purgeExpiredSessions(): Promise<void> {
    await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
}
