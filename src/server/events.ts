import { can, type Viewer } from '~/shared/viewer';

// Live updates over SSE. One process serves every client, so an in-memory fan-out is enough.
export type AppEvent = { type: 'users' } | { type: 'roles' } | { type: 'game'; gameId: number } | { type: 'inbox'; userId: number };

type Listener = { viewer: Viewer; send: (event: AppEvent) => void };
const listeners = new Set<Listener>();

function visibleTo(viewer: Viewer, event: AppEvent): boolean {
    switch (event.type) {
        case 'users':
            return can(viewer, 'users:read');
        case 'roles':
            return can(viewer, 'roles:read');
        case 'game':
            return can(viewer, 'talkies:read', event.gameId);
        case 'inbox':
            return viewer.id === event.userId;
    }
}

export function subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export function publish(event: AppEvent): void {
    for (const l of listeners) if (visibleTo(l.viewer, event)) l.send(event);
}
