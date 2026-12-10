// Shared by server and browser: the signed-in user and the permission checks on them.

export type RoleAssignment = { role: string; gameId: number | null; gameName: string | null };

export type Viewer = {
    id: number;
    username: string;
    email: string;
    roles: RoleAssignment[];
    // Permissions from global roles apply everywhere
    globalPermissions: string[];
    // Permissions from per-game roles apply only to that game (the old API leaked them globally)
    gamePermissions: Record<number, string[]>;
    impersonatedBy: { id: number; username: string } | null;
};

export function can(viewer: Viewer, permission: string, gameId?: number): boolean {
    if (viewer.globalPermissions.includes(permission)) return true;
    return gameId !== undefined && (viewer.gamePermissions[gameId]?.includes(permission) ?? false);
}

export function canAnywhere(viewer: Viewer, permission: string): boolean {
    return viewer.globalPermissions.includes(permission) || Object.values(viewer.gamePermissions).some((perms) => perms.includes(permission));
}

export function isAdmin(viewer: Viewer): boolean {
    return viewer.roles.some((r) => r.role === 'admin' && r.gameId === null);
}
