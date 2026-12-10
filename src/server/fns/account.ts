import { createServerFn } from '@tanstack/react-start';
import { and, count, desc, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { Email, Password, Username } from '~/shared/validation';
import { can } from '~/shared/viewer';
import { authed, authedWrite } from '../auth/middleware';
import { hashPassword, verifyPassword } from '../auth/password';
import { createSession, destroySession } from '../auth/session';
import { db } from '../db/client';
import { isUniqueViolation } from '../db/errors';
import { games, notifications, pushSubscriptions, sessions, users } from '../db/schema';
import { vapidPublicKey } from '../notify';

// Everything the admin frame needs on every page: who you are, which games you can open,
// and the counters shown in the sidebar.
export const getShell = createServerFn({ method: 'GET' })
    .middleware([authed])
    .handler(async ({ context: { viewer } }) => {
        const allGames = await db.select({ id: games.id, name: games.name, slug: games.slug, type: games.type }).from(games).orderBy(games.name);
        const visibleGames = allGames.filter((g) => can(viewer, 'talkies:read', g.id));
        const [unread] = await db
            .select({ n: count() })
            .from(notifications)
            .where(and(eq(notifications.userId, viewer.id), eq(notifications.isRead, false)));
        let pendingUsers = 0;
        if (can(viewer, 'users:read')) {
            const [p] = await db.select({ n: count() }).from(users).where(eq(users.status, 'pending'));
            pendingUsers = p?.n ?? 0;
        }
        return { viewer, games: visibleGames, unread: unread?.n ?? 0, pendingUsers, vapidPublicKey };
    });

export const getProfile = createServerFn({ method: 'GET' })
    .middleware([authed])
    .handler(async ({ context: { viewer } }) => {
        const [user] = await db.select({ status: users.status, createdAt: users.createdAt }).from(users).where(eq(users.id, viewer.id));
        const devices = await db
            .select({ id: sessions.id, userAgent: sessions.userAgent, lastSeenAt: sessions.lastSeenAt, createdAt: sessions.createdAt })
            .from(sessions)
            .where(and(eq(sessions.userId, viewer.id), isNull(sessions.impersonatorId)))
            .orderBy(desc(sessions.lastSeenAt));
        return {
            status: user?.status ?? 'active',
            createdAt: user?.createdAt ?? new Date(),
            sessions: devices.map((d) => ({ userAgent: d.userAgent, lastSeenAt: d.lastSeenAt, createdAt: d.createdAt })),
        };
    });

export const updateProfile = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(
        z.object({
            username: Username,
            email: Email,
            newPassword: z.union([z.literal(''), Password]),
            currentPassword: z.string().min(1, 'Enter your current password.').max(1024),
        }),
    )
    .handler(async ({ data, context: { viewer } }): Promise<{ ok: true; message: string } | { ok: false; error: string }> => {
        const [user] = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, viewer.id));
        if (!(await verifyPassword(data.currentPassword, user?.passwordHash ?? null))) {
            return { ok: false, error: 'Your current password is wrong.' };
        }
        try {
            await db
                .update(users)
                .set({
                    username: data.username,
                    email: data.email,
                    ...(data.newPassword ? { passwordHash: await hashPassword(data.newPassword) } : {}),
                    updatedAt: new Date(),
                })
                .where(eq(users.id, viewer.id));
        } catch (error) {
            if (isUniqueViolation(error)) return { ok: false, error: 'That username or email is taken.' };
            throw error;
        }
        if (data.newPassword) {
            // A new password signs out every other device
            await db.delete(sessions).where(eq(sessions.userId, viewer.id));
            await createSession(viewer.id);
            return { ok: true, message: 'Saved. Other devices have been signed out.' };
        }
        return { ok: true, message: 'Saved.' };
    });

export const signOutEverywhere = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .handler(async ({ context: { viewer } }) => {
        await db.delete(sessions).where(eq(sessions.userId, viewer.id));
        await destroySession();
    });

// ---------- Inbox ----------

export const listInbox = createServerFn({ method: 'GET' })
    .middleware([authed])
    .handler(async ({ context: { viewer } }) => {
        return db
            .select({
                id: notifications.id,
                title: notifications.title,
                body: notifications.body,
                url: notifications.url,
                isRead: notifications.isRead,
                createdAt: notifications.createdAt,
            })
            .from(notifications)
            .where(eq(notifications.userId, viewer.id))
            .orderBy(desc(notifications.createdAt))
            .limit(200);
    });

export const markInboxRead = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(z.object({ ids: z.array(z.number().int()).max(500).optional() }))
    .handler(async ({ data, context: { viewer } }) => {
        await db
            .update(notifications)
            .set({ isRead: true })
            .where(and(eq(notifications.userId, viewer.id), data.ids ? inArray(notifications.id, data.ids) : undefined));
    });

export const clearReadInbox = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .handler(async ({ context: { viewer } }) => {
        await db.delete(notifications).where(and(eq(notifications.userId, viewer.id), eq(notifications.isRead, true)));
    });

const PushSubscription = z.object({
    endpoint: z.url().max(2000),
    keys: z.object({ p256dh: z.string().min(1).max(500), auth: z.string().min(1).max(500) }),
});

export const savePushSubscription = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(PushSubscription)
    .handler(async ({ data, context: { viewer } }) => {
        await db
            .insert(pushSubscriptions)
            .values({ userId: viewer.id, endpoint: data.endpoint, p256dh: data.keys.p256dh, auth: data.keys.auth })
            .onConflictDoUpdate({
                target: pushSubscriptions.endpoint,
                set: { userId: viewer.id, p256dh: data.keys.p256dh, auth: data.keys.auth },
            });
    });

export const deletePushSubscription = createServerFn({ method: 'POST' })
    .middleware([authed])
    .validator(z.object({ endpoint: z.string().max(2000) }))
    .handler(async ({ data, context: { viewer } }) => {
        await db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.endpoint, data.endpoint), eq(pushSubscriptions.userId, viewer.id)));
    });
