import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { type FormEvent, useMemo, useState } from 'react';
import { z } from 'zod';
import { createUser, listUsers, setUserStatus, type UserRow } from '~/server/fns/users';
import { can } from '~/shared/viewer';
import {
    Dialog,
    Empty,
    errorMessage,
    FormError,
    PageHeader,
    RoleChip,
    rowClick,
    SearchBox,
    StatusChip,
    timeAgo,
    useAction,
    useSort,
    useToast,
} from '~/ui/admin/kit';
import { RoleFields, readRoleFields } from '~/ui/admin/RoleFields';
import { PixelAvatar, PixelIcon } from '~/ui/PixelIcon';

const STATUSES = ['all', 'pending', 'active', 'disabled'] as const;

export const Route = createFileRoute('/admin/users/')({
    validateSearch: z.object({ status: z.enum(STATUSES).optional(), q: z.string().optional() }),
    loader: () => listUsers(),
    head: () => ({ meta: [{ title: 'Users · Superboar' }] }),
    component: UsersPage,
});

type Key = 'user' | 'status' | 'created';

function UsersPage() {
    const data = Route.useLoaderData();
    const { viewer } = Route.useRouteContext();
    const { status = 'all', q = '' } = Route.useSearch();
    const navigate = useNavigate({ from: Route.fullPath });
    const [creating, setCreating] = useState(false);
    const { run, pending } = useAction();
    const readOnly = Boolean(viewer.impersonatedBy);

    const counts = useMemo(() => {
        const c = { all: data.users.length, pending: 0, active: 0, disabled: 0 };
        for (const u of data.users) c[u.status]++;
        return c;
    }, [data.users]);

    const filtered = useMemo(() => {
        const needle = q.trim().toLowerCase();
        return data.users.filter(
            (u) =>
                (status === 'all' || u.status === status) && (!needle || u.username.toLowerCase().includes(needle) || u.email.toLowerCase().includes(needle)),
        );
    }, [data.users, status, q]);

    const getKey = useMemo(
        () => (u: UserRow, k: Key) => (k === 'user' ? u.username.toLowerCase() : k === 'status' ? u.status : -new Date(u.createdAt).getTime()),
        [],
    );
    const { sorted, header } = useSort(filtered, 'created', getKey);

    const open = (id: number) => navigate({ to: '/admin/users/$userId', params: { userId: id } });

    return (
        <>
            <PageHeader
                title="Users"
                description="Approve sign-ups, manage access and roles."
                actions={
                    can(viewer, 'users:create') && (
                        <button type="button" className="btn btn-primary" onClick={() => setCreating(true)} disabled={readOnly}>
                            <PixelIcon name="plus" /> Add user
                        </button>
                    )
                }
            />

            <div className="toolbar">
                <div className="tabs" role="tablist" aria-label="Status">
                    {STATUSES.map((s) => (
                        <button
                            key={s}
                            type="button"
                            role="tab"
                            className="tab"
                            aria-selected={status === s}
                            onClick={() => navigate({ search: (p) => ({ ...p, status: s === 'all' ? undefined : s }), replace: true })}
                        >
                            {s[0]?.toUpperCase() + s.slice(1)}
                            {s === 'pending' && counts.pending > 0 ? (
                                <span className="nav-count">{counts.pending}</span>
                            ) : (
                                <span className="subtle">{counts[s]}</span>
                            )}
                        </button>
                    ))}
                </div>
                <div className="toolbar-spacer" />
                <SearchBox
                    value={q}
                    onChange={(v) => navigate({ search: (p) => ({ ...p, q: v || undefined }), replace: true })}
                    placeholder="Search name or email"
                />
            </div>

            <div className="panel">
                {sorted.length === 0 ? (
                    <Empty title={q || status !== 'all' ? 'No matches' : 'No users yet'} />
                ) : (
                    <div className="table-wrap">
                        <table className="table is-stack">
                            <thead>
                                <tr>
                                    <th>{header('user', 'User')}</th>
                                    <th>{header('status', 'Status')}</th>
                                    <th>Roles</th>
                                    <th>{header('created', 'Joined')}</th>
                                    <th className="actions">
                                        <span className="sr-only">Actions</span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {sorted.map((u) => (
                                    <tr key={u.id} className="is-link" onClick={rowClick(() => open(u.id))}>
                                        <td>
                                            <div className="cell-user">
                                                <PixelAvatar name={u.username} />
                                                <div>
                                                    <Link className="row-link" to="/admin/users/$userId" params={{ userId: u.id }}>
                                                        {u.username}
                                                    </Link>
                                                    <span>{u.email}</span>
                                                </div>
                                            </div>
                                        </td>
                                        <td data-label="Status">
                                            <StatusChip status={u.status} />
                                        </td>
                                        <td data-label="Roles">
                                            <div className="tag-list">
                                                {u.roles.length === 0 && <span className="subtle">None</span>}
                                                {u.roles.map((r) => (
                                                    <RoleChip key={`${r.roleId}:${r.gameId}`} role={r.role} gameName={r.gameName} />
                                                ))}
                                            </div>
                                        </td>
                                        <td data-label="Joined" className="subtle">
                                            {timeAgo(u.createdAt)}
                                        </td>
                                        <td className="actions">
                                            {u.status === 'pending' && can(viewer, 'users:update') && (
                                                <button
                                                    type="button"
                                                    className="btn btn-primary"
                                                    disabled={pending || readOnly}
                                                    onClick={() => run(() => setUserStatus({ data: { id: u.id, status: 'active' } }), `${u.username} approved`)}
                                                >
                                                    <PixelIcon name="check" /> Approve
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                {sorted.length > 0 && sorted.length !== data.users.length && (
                    <div className="table-foot">
                        {sorted.length} of {data.users.length} users
                    </div>
                )}
            </div>

            <CreateUserDialog open={creating} onClose={() => setCreating(false)} roles={data.roles} games={data.games} />
        </>
    );
}

function CreateUserDialog({
    open,
    onClose,
    roles,
    games,
}: {
    open: boolean;
    onClose: () => void;
    roles: { id: number; name: string }[];
    games: { id: number; name: string }[];
}) {
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);
    const navigate = useNavigate();
    const toast = useToast();

    async function onSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        setPending(true);
        setError(null);
        try {
            const result = await createUser({
                data: { username: String(form.get('username')), email: String(form.get('email')), ...readRoleFields(form) },
            });
            toast(
                result.emailSent ? 'User added. They got an email to set a password.' : 'User added, but the invite email could not be sent.',
                !result.emailSent,
            );
            onClose();
            await navigate({ to: '/admin/users/$userId', params: { userId: result.id } });
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setPending(false);
        }
    }

    return (
        <Dialog open={open} onClose={onClose} title="Add user">
            <p>They get an email with a link to set their password.</p>
            <form className="form" onSubmit={onSubmit}>
                <div className="form-row">
                    <label className="field">
                        <span>Username</span>
                        <input name="username" required minLength={3} maxLength={32} pattern="[a-zA-Z0-9_]+" autoComplete="off" />
                    </label>
                    <label className="field">
                        <span>Email</span>
                        <input name="email" type="email" required autoComplete="off" />
                    </label>
                </div>
                <RoleFields roles={roles} games={games} />
                <FormError error={error} />
                <div className="form-actions">
                    <button type="button" className="btn" onClick={onClose}>
                        Cancel
                    </button>
                    <button type="submit" className="btn btn-primary" disabled={pending}>
                        {pending ? 'Adding…' : 'Add user'}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}
