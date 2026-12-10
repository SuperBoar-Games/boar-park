import { Link, type LinkProps, useRouter, useRouterState } from '@tanstack/react-router';
import { type ReactNode, useState } from 'react';
import { logout } from '~/server/fns/auth';
import { stopViewAs } from '~/server/fns/users';
import { can, type Viewer } from '~/shared/viewer';
import { BoarMark, Wordmark } from '~/ui/BoarMark';
import { PixelAvatar, PixelIcon, type PixelIconName } from '~/ui/PixelIcon';
import { ThemeToggle } from '~/ui/ThemeToggle';
import { ConfirmProvider, humanize, ToastProvider } from './kit';
import { useLiveUpdates } from './live';

export type Shell = {
    viewer: Viewer;
    games: { id: number; name: string; slug: string; type: string }[];
    unread: number;
    pendingUsers: number;
    vapidPublicKey: string | null;
};

type Item = { label: string; icon: PixelIconName; to: LinkProps['to']; params?: Record<string, string>; exact?: boolean; count?: number };

function NavItem({ item, onNavigate }: { item: Item; onNavigate: () => void }) {
    return (
        <Link
            to={item.to}
            params={item.params as never}
            className="nav-item"
            activeOptions={{ exact: item.exact ?? false }}
            activeProps={{ 'aria-current': 'page' }}
            onClick={onNavigate}
        >
            <PixelIcon name={item.icon} />
            {item.label}
            {item.count ? <span className="nav-count">{item.count}</span> : null}
        </Link>
    );
}

export function AdminShell({ shell, children }: { shell: Shell; children: ReactNode }) {
    const { viewer } = shell;
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const pathname = useRouterState({ select: (s) => s.location.pathname });
    useLiveUpdates();

    const [shownPath, setShownPath] = useState(pathname);
    if (shownPath !== pathname) {
        setShownPath(pathname);
        setOpen(false);
    }

    async function signOut() {
        await logout();
        await router.invalidate();
        await router.navigate({ to: '/login' });
    }

    async function exitViewAs() {
        await stopViewAs();
        await router.invalidate();
        await router.navigate({ to: '/admin/users' });
    }

    const groups: { label: string; items: Item[] }[] = [
        {
            label: 'Workspace',
            items: [
                { label: 'Dashboard', icon: 'dashboard', to: '/admin', exact: true },
                { label: 'Inbox', icon: 'bell', to: '/admin/inbox', count: shell.unread },
            ],
        },
        {
            label: 'Games',
            items: shell.games.map((g) => ({ label: g.name, icon: 'clapper', to: '/admin/games/$slug', params: { slug: g.slug } })),
        },
        {
            label: 'Administration',
            items: [
                ...(can(viewer, 'users:read') ? [{ label: 'Users', icon: 'users', to: '/admin/users', count: shell.pendingUsers } as Item] : []),
                ...(can(viewer, 'roles:read') ? [{ label: 'Roles', icon: 'shield', to: '/admin/roles' } as Item] : []),
            ],
        },
    ];

    const roleLabel = viewer.roles.map((r) => (r.gameName ? `${humanize(r.role)} · ${r.gameName}` : humanize(r.role))).join(', ') || 'No role yet';
    const close = () => setOpen(false);

    return (
        <ToastProvider>
            <ConfirmProvider>
                <div className="admin" data-nav-open={open || undefined}>
                    <aside className="admin-side" aria-label="Sidebar">
                        <div className="admin-brand">
                            <Link to="/admin" className="admin-brand-link">
                                <BoarMark className="admin-brand-mark" />
                                <Wordmark />
                            </Link>
                            <button type="button" className="icon-btn admin-close" onClick={close} aria-label="Close menu">
                                <PixelIcon name="close" />
                            </button>
                        </div>
                        <nav className="admin-nav" aria-label="Admin">
                            {groups
                                .filter((g) => g.items.length > 0)
                                .map((g) => (
                                    <div key={g.label} className="nav-group">
                                        <div className="nav-group-label">{g.label}</div>
                                        {g.items.map((item) => (
                                            <NavItem key={item.label} item={item} onNavigate={close} />
                                        ))}
                                    </div>
                                ))}
                        </nav>
                        <div className="admin-account">
                            <Link to="/admin/profile" className="admin-account-link" title="Your profile">
                                <PixelAvatar name={viewer.username} />
                                <span className="admin-account-text">
                                    <strong>{viewer.username}</strong>
                                    <span>{roleLabel}</span>
                                </span>
                            </Link>
                            <button type="button" className="icon-btn" onClick={signOut} aria-label="Sign out" title="Sign out">
                                <PixelIcon name="logout" />
                            </button>
                        </div>
                    </aside>

                    <div className="admin-main">
                        {viewer.impersonatedBy && (
                            <div className="admin-banner" role="status">
                                <PixelIcon name="eye" size={18} />
                                <span>
                                    Viewing as <strong>{viewer.username}</strong>. Read-only.
                                </span>
                                <button type="button" className="btn" onClick={exitViewAs}>
                                    Back to {viewer.impersonatedBy.username}
                                </button>
                            </div>
                        )}
                        <header className="admin-topbar">
                            <button type="button" className="icon-btn admin-menu" onClick={() => setOpen(true)} aria-label="Open menu">
                                <PixelIcon name="menu" />
                            </button>
                            <div className="admin-topbar-spacer" />
                            <Link to="/admin/inbox" className="icon-btn bell" aria-label={`Inbox, ${shell.unread} unread`}>
                                <PixelIcon name="bell" />
                                {shell.unread > 0 && <span className="bell-count">{shell.unread > 99 ? '99+' : shell.unread}</span>}
                            </Link>
                            <ThemeToggle />
                        </header>
                        <main className="admin-content">{children}</main>
                    </div>
                    <button type="button" className="admin-scrim" onClick={close} aria-label="Close menu" tabIndex={-1} />
                </div>
            </ConfirmProvider>
        </ToastProvider>
    );
}
