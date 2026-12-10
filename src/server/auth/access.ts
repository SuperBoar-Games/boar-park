import { eq } from 'drizzle-orm';
import type { RoleAssignment, Viewer } from '~/shared/viewer';
import { db } from '../db/client';
import { games, permissions, rolePermissions, systemRoles, userGameRoles, users } from '../db/schema';

export async function loadViewer(userId: number, impersonatorId: number | null): Promise<Viewer | null> {
    const [user] = await db.select({ id: users.id, username: users.username, email: users.email }).from(users).where(eq(users.id, userId));
    if (!user) return null;

    const rows = await db
        .select({
            role: systemRoles.name,
            gameId: userGameRoles.gameId,
            gameName: games.name,
            permission: permissions.name,
        })
        .from(userGameRoles)
        .innerJoin(systemRoles, eq(systemRoles.id, userGameRoles.roleId))
        .leftJoin(games, eq(games.id, userGameRoles.gameId))
        .leftJoin(rolePermissions, eq(rolePermissions.roleId, systemRoles.id))
        .leftJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
        .where(eq(userGameRoles.userId, userId));

    const roles = new Map<string, RoleAssignment>();
    const global = new Set<string>();
    const perGame = new Map<number, Set<string>>();
    for (const r of rows) {
        roles.set(`${r.role}:${r.gameId}`, { role: r.role, gameId: r.gameId, gameName: r.gameName });
        if (!r.permission) continue;
        if (r.gameId === null) global.add(r.permission);
        else (perGame.get(r.gameId) ?? perGame.set(r.gameId, new Set()).get(r.gameId))?.add(r.permission);
    }

    // Global admins hold every permission, including ones not granted to the admin role row
    // (files:*); the old API gave them the same bypass.
    if ([...roles.values()].some((r) => r.role === 'admin' && r.gameId === null)) {
        for (const p of await db.select({ name: permissions.name }).from(permissions)) global.add(p.name);
    }

    let impersonatedBy: Viewer['impersonatedBy'] = null;
    if (impersonatorId !== null) {
        const [admin] = await db.select({ id: users.id, username: users.username }).from(users).where(eq(users.id, impersonatorId));
        impersonatedBy = admin ?? null;
    }

    return {
        ...user,
        roles: [...roles.values()],
        globalPermissions: [...global].sort(),
        gamePermissions: Object.fromEntries([...perGame].map(([g, p]) => [g, [...p].sort()])),
        impersonatedBy,
    };
}
