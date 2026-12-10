import { createServerFn } from '@tanstack/react-start';
import { and, desc, eq, isNull, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { Email, Id, Username } from '~/shared/validation';
import { isAdmin } from '~/shared/viewer';
import { authed, authedWrite, HttpError, notFound, requirePermission } from '../auth/middleware';
import { createSession, destroyAllSessions, destroySession, readSession } from '../auth/session';
import { issuePasswordToken } from '../auth/tokens';
import { db } from '../db/client';
import { isUniqueViolation } from '../db/errors';
import { games, sessions, systemRoles, userGameRoles, users } from '../db/schema';
import { publish } from '../events';
import { sendApprovedEmail, sendInviteEmail, sendResetEmail } from '../mail';

export type UserRow = {
    id: number;
    username: string;
    email: string;
    status: 'pending' | 'active' | 'disabled';
    hasPassword: boolean;
    createdAt: Date;
    roles: { roleId: number; role: string; gameId: number | null; gameName: string | null }[];
};

async function loadUsers(userId?: number): Promise<UserRow[]> {
    const rows = await db
        .select({
            id: users.id,
            username: users.username,
            email: users.email,
            status: users.status,
            hasPassword: sql<boolean>`${users.passwordHash} is not null`,
            createdAt: users.createdAt,
        })
        .from(users)
        .where(userId ? eq(users.id, userId) : undefined)
        .orderBy(desc(users.createdAt));
    const roleRows = await db
        .select({
            userId: userGameRoles.userId,
            roleId: systemRoles.id,
            role: systemRoles.name,
            gameId: userGameRoles.gameId,
            gameName: games.name,
        })
        .from(userGameRoles)
        .innerJoin(systemRoles, eq(systemRoles.id, userGameRoles.roleId))
        .leftJoin(games, eq(games.id, userGameRoles.gameId))
        .where(userId ? eq(userGameRoles.userId, userId) : undefined);
    return rows.map((u) => ({
        ...u,
        roles: roleRows.filter((r) => r.userId === u.id).map(({ userId: _, ...r }) => r),
    }));
}

async function activeAdminCount(excludingUserId: number): Promise<number> {
    const [row] = await db
        .select({ n: sql<number>`count(distinct ${users.id})::int` })
        .from(users)
        .innerJoin(userGameRoles, eq(userGameRoles.userId, users.id))
        .innerJoin(systemRoles, eq(systemRoles.id, userGameRoles.roleId))
        .where(and(eq(systemRoles.name, 'admin'), isNull(userGameRoles.gameId), eq(users.status, 'active'), ne(users.id, excludingUserId)));
    return row?.n ?? 0;
}

async function isGlobalAdmin(userId: number): Promise<boolean> {
    const [row] = await db
        .select({ id: userGameRoles.id })
        .from(userGameRoles)
        .innerJoin(systemRoles, eq(systemRoles.id, userGameRoles.roleId))
        .where(and(eq(userGameRoles.userId, userId), eq(systemRoles.name, 'admin'), isNull(userGameRoles.gameId)));
    return Boolean(row);
}

async function guardLastAdmin(userId: number, action: string) {
    if ((await isGlobalAdmin(userId)) && (await activeAdminCount(userId)) === 0) {
        throw new HttpError(409, `Can't ${action} the last active admin.`);
    }
}

async function userOrThrow(id: number) {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user ?? notFound('User');
}

export const listUsers = createServerFn({ method: 'GET' })
    .middleware([authed])
    .handler(async ({ context: { viewer } }) => {
        requirePermission(viewer, 'users:read');
        const roles = await db.select({ id: systemRoles.id, name: systemRoles.name }).from(systemRoles).orderBy(systemRoles.name);
        const allGames = await db.select({ id: games.id, name: games.name }).from(games).orderBy(games.name);
        return { users: await loadUsers(), roles, games: allGames };
    });

export const getUser = createServerFn({ method: 'GET' })
    .middleware([authed])
    .validator(z.object({ id: Id }))
    .handler(async ({ data, context: { viewer } }) => {
        requirePermission(viewer, 'users:read');
        const [user] = await loadUsers(data.id);
        if (!user) notFound('User');
        const roles = await db.select({ id: systemRoles.id, name: systemRoles.name }).from(systemRoles).orderBy(systemRoles.name);
        const allGames = await db.select({ id: games.id, name: games.name }).from(games).orderBy(games.name);
        const [s] = await db
            .select({ last: sql<Date | null>`max(${sessions.lastSeenAt})` })
            .from(sessions)
            .where(and(eq(sessions.userId, data.id), isNull(sessions.impersonatorId)));
        return { user, roles, games: allGames, lastSeenAt: s?.last ? new Date(s.last) : null };
    });

const RoleTarget = z.object({ roleId: Id, gameId: Id.nullable() });

async function validateAssignment(roleId: number, gameId: number | null) {
    const [role] = await db.select({ name: systemRoles.name }).from(systemRoles).where(eq(systemRoles.id, roleId));
    if (!role) notFound('Role');
    if (role.name === 'admin' && gameId !== null) throw new HttpError(400, 'Admin is a global role; leave the game empty.');
    if (role.name !== 'admin' && gameId === null) throw new HttpError(400, 'Pick the game this role applies to.');
}

export const createUser = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(z.object({ username: Username, email: Email }).and(RoleTarget))
    .handler(async ({ data, context: { viewer } }) => {
        requirePermission(viewer, 'users:create');
        await validateAssignment(data.roleId, data.gameId);
        let created: { id: number };
        try {
            created = await db.transaction(async (tx) => {
                const [u] = await tx.insert(users).values({ username: data.username, email: data.email, status: 'active' }).returning({ id: users.id });
                if (!u) throw new Error('insert failed');
                await tx.insert(userGameRoles).values({ userId: u.id, roleId: data.roleId, gameId: data.gameId });
                return u;
            });
        } catch (error) {
            if (isUniqueViolation(error)) throw new HttpError(409, 'That username or email is already registered.');
            throw error;
        }
        const sent = await sendInviteEmail(data.email, data.username, await issuePasswordToken(created.id));
        publish({ type: 'users' });
        return { id: created.id, emailSent: sent };
    });

export const setUserStatus = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(z.object({ id: Id, status: z.enum(['active', 'disabled']) }))
    .handler(async ({ data, context: { viewer } }) => {
        requirePermission(viewer, 'users:update');
        const user = await userOrThrow(data.id);
        if (data.status === 'disabled') {
            if (data.id === viewer.id) throw new HttpError(400, "You can't disable your own account.");
            await guardLastAdmin(data.id, 'disable');
        }
        await db.update(users).set({ status: data.status, updatedAt: new Date() }).where(eq(users.id, data.id));
        if (data.status === 'disabled') await destroyAllSessions(data.id);
        const emailSent = data.status === 'active' && user.status === 'pending' ? await sendApprovedEmail(user.email, user.username) : null;
        publish({ type: 'users' });
        return { emailSent };
    });

export const updateUser = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(z.object({ id: Id, username: Username, email: Email }))
    .handler(async ({ data, context: { viewer } }) => {
        requirePermission(viewer, 'users:update');
        await userOrThrow(data.id);
        try {
            await db.update(users).set({ username: data.username, email: data.email, updatedAt: new Date() }).where(eq(users.id, data.id));
        } catch (error) {
            if (isUniqueViolation(error)) throw new HttpError(409, 'That username or email is taken.');
            throw error;
        }
        publish({ type: 'users' });
    });

export const sendUserPasswordEmail = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(z.object({ id: Id }))
    .handler(async ({ data, context: { viewer } }) => {
        requirePermission(viewer, 'users:update');
        const user = await userOrThrow(data.id);
        if (user.status !== 'active') throw new HttpError(400, 'Only active users can get a password link.');
        const token = await issuePasswordToken(user.id);
        const sent = user.passwordHash ? await sendResetEmail(user.email, user.username, token) : await sendInviteEmail(user.email, user.username, token);
        if (!sent) throw new HttpError(502, "The email couldn't be sent. Check the mail settings.");
    });

export const deleteUser = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(z.object({ id: Id }))
    .handler(async ({ data, context: { viewer } }) => {
        requirePermission(viewer, 'users:delete');
        if (data.id === viewer.id) throw new HttpError(400, "You can't delete your own account.");
        await userOrThrow(data.id);
        await guardLastAdmin(data.id, 'delete');
        await db.delete(users).where(eq(users.id, data.id));
        publish({ type: 'users' });
    });

export const assignRole = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(z.object({ userId: Id }).and(RoleTarget))
    .handler(async ({ data, context: { viewer } }) => {
        requirePermission(viewer, 'users:update');
        await userOrThrow(data.userId);
        await validateAssignment(data.roleId, data.gameId);
        // NULL game ids never collide in the unique index, so global duplicates are checked here
        const [existing] = await db
            .select({ id: userGameRoles.id })
            .from(userGameRoles)
            .where(
                and(
                    eq(userGameRoles.userId, data.userId),
                    eq(userGameRoles.roleId, data.roleId),
                    data.gameId === null ? isNull(userGameRoles.gameId) : eq(userGameRoles.gameId, data.gameId),
                ),
            );
        if (existing) throw new HttpError(409, 'The user already has that role.');
        await db.insert(userGameRoles).values({ userId: data.userId, roleId: data.roleId, gameId: data.gameId });
        publish({ type: 'users' });
    });

export const removeRole = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(z.object({ userId: Id }).and(RoleTarget))
    .handler(async ({ data, context: { viewer } }) => {
        requirePermission(viewer, 'users:update');
        const [role] = await db.select({ name: systemRoles.name }).from(systemRoles).where(eq(systemRoles.id, data.roleId));
        if (role?.name === 'admin' && data.gameId === null) {
            if (data.userId === viewer.id) throw new HttpError(400, "You can't remove your own admin role.");
            await guardLastAdmin(data.userId, 'remove admin from');
        }
        await db
            .delete(userGameRoles)
            .where(
                and(
                    eq(userGameRoles.userId, data.userId),
                    eq(userGameRoles.roleId, data.roleId),
                    data.gameId === null ? isNull(userGameRoles.gameId) : eq(userGameRoles.gameId, data.gameId),
                ),
            );
        publish({ type: 'users' });
    });

// ---------- View as ----------

export const startViewAs = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(z.object({ id: Id }))
    .handler(async ({ data, context: { viewer } }) => {
        if (!isAdmin(viewer)) throw new HttpError(403, 'Only admins can view as another user.');
        if (data.id === viewer.id) throw new HttpError(400, "That's you.");
        const user = await userOrThrow(data.id);
        if (user.status !== 'active') throw new HttpError(400, 'Only active users can be viewed as.');
        await destroySession();
        await createSession(data.id, viewer.id);
    });

export const stopViewAs = createServerFn({ method: 'POST' })
    .middleware([authed])
    .handler(async ({ context: { viewer } }) => {
        const session = await readSession();
        if (!session?.impersonatorId || !viewer.impersonatedBy) return;
        await destroySession();
        await createSession(session.impersonatorId);
    });
