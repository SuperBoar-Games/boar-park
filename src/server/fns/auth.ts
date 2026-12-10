import { createServerFn } from '@tanstack/react-start';
import { and, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { Email, Password, Username } from '~/shared/validation';
import { loadViewer } from '../auth/access';
import { burnVerifyTime, hashPassword, verifyPassword } from '../auth/password';
import { createSession, destroyAllSessions, destroySession, readSession } from '../auth/session';
import { consumePasswordToken, issuePasswordToken } from '../auth/tokens';
import { db } from '../db/client';
import { isUniqueViolation } from '../db/errors';
import { permissions, rolePermissions, systemRoles, userGameRoles, users } from '../db/schema';
import { publish } from '../events';
import { sendResetEmail } from '../mail';
import { notify } from '../notify';

export type Result = { ok: true } | { ok: false; error: string };

export const getViewer = createServerFn({ method: 'GET' }).handler(async () => {
    const session = await readSession();
    return session ? loadViewer(session.userId, session.impersonatorId) : null;
});

export const login = createServerFn({ method: 'POST' })
    .validator(z.object({ identifier: z.string().trim().min(1).max(255), password: z.string().min(1).max(1024) }))
    .handler(async ({ data }): Promise<Result> => {
        const id = data.identifier.toLowerCase();
        const [user] = await db
            .select({ id: users.id, passwordHash: users.passwordHash, status: users.status })
            .from(users)
            .where(or(sql`lower(${users.username}) = ${id}`, sql`lower(${users.email}) = ${id}`));

        if (!user) {
            await burnVerifyTime(data.password);
            return { ok: false, error: 'Wrong username or password.' };
        }
        if (!(await verifyPassword(data.password, user.passwordHash))) return { ok: false, error: 'Wrong username or password.' };
        // Status is checked only after the password, so it can't be used to probe accounts
        if (user.status === 'pending') return { ok: false, error: 'Your account is waiting for approval.' };
        if (user.status !== 'active') return { ok: false, error: 'This account is disabled.' };

        await destroySession();
        await createSession(user.id);
        return { ok: true };
    });

export const logout = createServerFn({ method: 'POST' }).handler(async () => {
    await destroySession();
});

export const signup = createServerFn({ method: 'POST' })
    .validator(z.object({ username: Username, email: Email, password: Password }))
    .handler(async ({ data }): Promise<Result> => {
        const clash = await db
            .select({ username: users.username })
            .from(users)
            .where(or(sql`lower(${users.username}) = ${data.username.toLowerCase()}`, eq(users.email, data.email)));
        if (clash.length) return { ok: false, error: 'That username or email is already registered.' };

        try {
            await db.insert(users).values({
                username: data.username,
                email: data.email,
                passwordHash: await hashPassword(data.password),
                status: 'pending',
            });
        } catch (error) {
            if (isUniqueViolation(error)) return { ok: false, error: 'That username or email is already registered.' };
            throw error;
        }

        // Tell the people who can approve accounts, not everyone
        const approvers = await db
            .selectDistinct({ id: userGameRoles.userId })
            .from(userGameRoles)
            .innerJoin(users, eq(users.id, userGameRoles.userId))
            .innerJoin(systemRoles, eq(systemRoles.id, userGameRoles.roleId))
            .leftJoin(rolePermissions, eq(rolePermissions.roleId, systemRoles.id))
            .leftJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
            .where(
                and(eq(users.status, 'active'), isNull(userGameRoles.gameId), or(eq(systemRoles.name, 'admin'), inArray(permissions.name, ['users:update']))),
            );
        await notify(
            approvers.map((a) => a.id),
            { title: 'New sign-up', body: `${data.username} is waiting for approval.`, url: '/admin/users?status=pending' },
        );
        publish({ type: 'users' });
        return { ok: true };
    });

export const requestPasswordReset = createServerFn({ method: 'POST' })
    .validator(z.object({ email: z.string().trim().toLowerCase().max(255) }))
    .handler(async ({ data }) => {
        const [user] = await db
            .select({ id: users.id, username: users.username, email: users.email })
            .from(users)
            .where(and(eq(users.email, data.email), eq(users.status, 'active')));
        if (user) await sendResetEmail(user.email, user.username, await issuePasswordToken(user.id));
        // Same answer either way, so the form can't be used to find accounts
        return { ok: true as const };
    });

export const setPasswordWithToken = createServerFn({ method: 'POST' })
    .validator(z.object({ token: z.string().min(10).max(200), password: Password }))
    .handler(async ({ data }): Promise<Result> => {
        const userId = await consumePasswordToken(data.token);
        if (!userId) return { ok: false, error: 'This link is invalid or has expired. Ask for a new one.' };
        await db
            .update(users)
            .set({ passwordHash: await hashPassword(data.password), isVerified: true, updatedAt: new Date() })
            .where(eq(users.id, userId));
        await destroyAllSessions(userId);
        return { ok: true };
    });
