import { createServerFn } from '@tanstack/react-start';
import { count, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { Id, RoleName } from '~/shared/validation';
import { authed, authedWrite, HttpError, notFound, requirePermission } from '../auth/middleware';
import { db } from '../db/client';
import { isUniqueViolation } from '../db/errors';
import { permissions, rolePermissions, systemRoles, userGameRoles } from '../db/schema';
import { publish } from '../events';

export const listRoles = createServerFn({ method: 'GET' })
    .middleware([authed])
    .handler(async ({ context: { viewer } }) => {
        requirePermission(viewer, 'roles:read');
        const roles = await db
            .select({ id: systemRoles.id, name: systemRoles.name, description: systemRoles.description })
            .from(systemRoles)
            .orderBy(systemRoles.id);
        const grants = await db.select({ roleId: rolePermissions.roleId, permissionId: rolePermissions.permissionId }).from(rolePermissions);
        const holders = await db.select({ roleId: userGameRoles.roleId, n: count() }).from(userGameRoles).groupBy(userGameRoles.roleId);
        const perms = await db.select({ id: permissions.id, name: permissions.name }).from(permissions).orderBy(permissions.name);
        return {
            permissions: perms,
            roles: roles.map((r) => ({
                ...r,
                permissionIds: grants.filter((g) => g.roleId === r.id).map((g) => g.permissionId),
                holders: holders.find((h) => h.roleId === r.id)?.n ?? 0,
            })),
        };
    });

const RoleInput = z.object({ name: RoleName, description: z.string().trim().max(500) });

async function editableRole(id: number) {
    const [role] = await db.select().from(systemRoles).where(eq(systemRoles.id, id));
    if (!role) notFound('Role');
    if (role.name === 'admin') throw new HttpError(400, 'The admin role always has every permission and cannot be changed.');
    return role;
}

export const createRole = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(RoleInput)
    .handler(async ({ data, context: { viewer } }) => {
        requirePermission(viewer, 'roles:create');
        try {
            await db.insert(systemRoles).values({ name: data.name, description: data.description || null });
        } catch (error) {
            if (isUniqueViolation(error)) throw new HttpError(409, 'A role with that name exists.');
            throw error;
        }
        publish({ type: 'roles' });
    });

export const updateRole = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(RoleInput.extend({ id: Id }))
    .handler(async ({ data, context: { viewer } }) => {
        requirePermission(viewer, 'roles:update');
        await editableRole(data.id);
        try {
            await db
                .update(systemRoles)
                .set({ name: data.name, description: data.description || null, updatedAt: new Date() })
                .where(eq(systemRoles.id, data.id));
        } catch (error) {
            if (isUniqueViolation(error)) throw new HttpError(409, 'A role with that name exists.');
            throw error;
        }
        publish({ type: 'roles' });
    });

export const deleteRole = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(z.object({ id: Id }))
    .handler(async ({ data, context: { viewer } }) => {
        requirePermission(viewer, 'roles:delete');
        await editableRole(data.id);
        // user_game_roles has no foreign key to roles, so its rows are removed explicitly
        await db.transaction(async (tx) => {
            await tx.delete(userGameRoles).where(eq(userGameRoles.roleId, data.id));
            await tx.delete(systemRoles).where(eq(systemRoles.id, data.id));
        });
        publish({ type: 'roles' });
        publish({ type: 'users' });
    });

export const setRolePermissions = createServerFn({ method: 'POST' })
    .middleware([authedWrite])
    .validator(z.object({ id: Id, permissionIds: z.array(Id).max(500) }))
    .handler(async ({ data, context: { viewer } }) => {
        requirePermission(viewer, 'roles:update');
        await editableRole(data.id);
        const ids = [...new Set(data.permissionIds)];
        if (ids.length) {
            const known = await db.select({ id: permissions.id }).from(permissions).where(inArray(permissions.id, ids));
            if (known.length !== ids.length) throw new HttpError(400, 'Unknown permission.');
        }
        await db.transaction(async (tx) => {
            await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, data.id));
            if (ids.length) await tx.insert(rolePermissions).values(ids.map((permissionId) => ({ roleId: data.id, permissionId })));
        });
        publish({ type: 'roles' });
    });
