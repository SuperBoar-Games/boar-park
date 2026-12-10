import { createMiddleware } from '@tanstack/react-start';
import { can, canAnywhere, type Viewer } from '~/shared/viewer';

export class HttpError extends Error {
    constructor(
        readonly status: number,
        message: string,
    ) {
        super(message);
        this.name = 'HttpError';
    }
}

// Server modules are imported inside .server() so this file stays safe in the client graph,
// where middleware definitions are kept and only their server bodies are stripped.
export const authed = createMiddleware({ type: 'function' }).server(async ({ next }) => {
    const { readSession } = await import('./session');
    const { loadViewer } = await import('./access');
    const session = await readSession();
    const viewer = session && (await loadViewer(session.userId, session.impersonatorId));
    if (!viewer) throw new HttpError(401, 'Not signed in');
    return next({ context: { viewer: viewer as Viewer } });
});

// For changes. "View as" sessions are read-only, so an admin can look around as someone
// else without acting in their name.
export const authedWrite = createMiddleware({ type: 'function' })
    .middleware([authed])
    .server(async ({ next, context }) => {
        if (context.viewer.impersonatedBy) throw new HttpError(403, 'Read-only while viewing as another user');
        return next();
    });

export function requirePermission(viewer: Viewer, permission: string, gameId?: number): void {
    if (!can(viewer, permission, gameId)) throw new HttpError(403, `You don't have permission to do that (${permission})`);
}

export function requireAnywhere(viewer: Viewer, permission: string): void {
    if (!canAnywhere(viewer, permission)) throw new HttpError(403, `You don't have permission to do that (${permission})`);
}

export function notFound(what: string): never {
    throw new HttpError(404, `${what} not found`);
}
