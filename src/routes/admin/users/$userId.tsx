import { createFileRoute, useNavigate, useRouter } from '@tanstack/react-router';
import { type FormEvent, useState } from 'react';
import { assignRole, deleteUser, getUser, removeRole, sendUserPasswordEmail, setUserStatus, startViewAs, updateUser } from '~/server/fns/users';
import { can, isAdmin } from '~/shared/viewer';
import { errorMessage, FormError, PageHeader, RoleChip, StatusChip, timeAgo, useAction, useConfirm, useToast } from '~/ui/admin/kit';
import { RoleFields, readRoleFields } from '~/ui/admin/RoleFields';
import { PixelAvatar, PixelIcon } from '~/ui/PixelIcon';

export const Route = createFileRoute('/admin/users/$userId')({
    params: { parse: (p) => ({ userId: Number(p.userId) }), stringify: (p) => ({ userId: String(p.userId) }) },
    loader: ({ params }) => getUser({ data: { id: params.userId } }),
    head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.user.username ?? 'User'} · Superboar` }] }),
    component: UserPage,
});

function UserPage() {
    const { user, roles, games, lastSeenAt } = Route.useLoaderData();
    const { viewer } = Route.useRouteContext();
    const { run, pending } = useAction();
    const confirm = useConfirm();
    const toast = useToast();
    const router = useRouter();
    const navigate = useNavigate();
    const readOnly = Boolean(viewer.impersonatedBy);
    const canUpdate = can(viewer, 'users:update') && !readOnly;
    const isSelf = user.id === viewer.id;

    async function disable() {
        if (
            await confirm({
                title: 'Disable user',
                body: `${user.username} is signed out everywhere and can't sign in until enabled again.`,
                confirm: 'Disable',
                danger: true,
            })
        ) {
            await run(() => setUserStatus({ data: { id: user.id, status: 'disabled' } }), 'User disabled');
        }
    }

    async function approve() {
        const result = await run(() => setUserStatus({ data: { id: user.id, status: 'active' } }));
        if (result) {
            const sent = result.value.emailSent;
            toast(sent === false ? 'Enabled, but the email could not be sent.' : sent ? 'Approved. They got an email.' : 'Enabled', sent === false);
        }
    }

    async function remove() {
        if (await confirm({ title: 'Delete user', body: `This deletes ${user.username} and their inbox for good.`, confirm: 'Delete', danger: true })) {
            if (await run(() => deleteUser({ data: { id: user.id } }), 'User deleted')) await navigate({ to: '/admin/users' });
        }
    }

    async function viewAs() {
        try {
            await startViewAs({ data: { id: user.id } });
            await router.invalidate();
            await navigate({ to: '/admin' });
        } catch (error) {
            toast(errorMessage(error), true);
        }
    }

    return (
        <>
            <PageHeader
                crumbs={[{ label: 'Users', to: '/admin/users' }]}
                title={
                    <span className="cell-user">
                        <PixelAvatar name={user.username} size={40} />
                        {user.username}
                    </span>
                }
                description={
                    <span className="tag-list">
                        <StatusChip status={user.status} />
                        <span>{user.email}</span>
                    </span>
                }
                actions={
                    <>
                        {canUpdate && user.status !== 'active' && (
                            <button type="button" className="btn btn-primary" onClick={approve} disabled={pending}>
                                <PixelIcon name="check" /> {user.status === 'pending' ? 'Approve' : 'Enable'}
                            </button>
                        )}
                        {canUpdate && user.status === 'active' && !isSelf && (
                            <button type="button" className="btn" onClick={disable} disabled={pending}>
                                <PixelIcon name="lock" /> Disable
                            </button>
                        )}
                        {isAdmin(viewer) && !readOnly && !isSelf && user.status === 'active' && (
                            <button type="button" className="btn" onClick={viewAs}>
                                <PixelIcon name="eye" /> View as
                            </button>
                        )}
                    </>
                }
            />

            <div className="split">
                <div className="stack">
                    <DetailsForm user={user} disabled={!canUpdate} />

                    <section className="panel">
                        <div className="panel-head">
                            <span className="panel-title">Roles</span>
                        </div>
                        <div className="panel-body">
                            {user.roles.length === 0 && <p className="subtle">No roles. The user can sign in but sees no games or admin pages.</p>}
                            {user.roles.map((r) => (
                                <div key={`${r.roleId}:${r.gameId}`} className="role-row">
                                    <RoleChip role={r.role} />
                                    <span className="role-row-main">{r.gameName ?? 'All games'}</span>
                                    {canUpdate && (
                                        <button
                                            type="button"
                                            className="icon-btn is-danger"
                                            aria-label={`Remove ${r.role}`}
                                            disabled={pending}
                                            onClick={() =>
                                                run(() => removeRole({ data: { userId: user.id, roleId: r.roleId, gameId: r.gameId } }), 'Role removed')
                                            }
                                        >
                                            <PixelIcon name="trash" />
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                        {canUpdate && <AddRoleForm userId={user.id} roles={roles} games={games} />}
                    </section>
                </div>

                <div className="stack">
                    <section className="panel">
                        <div className="panel-head">
                            <span className="panel-title">Activity</span>
                        </div>
                        <dl className="kv panel-body">
                            <dt>Joined</dt>
                            <dd>{new Date(user.createdAt).toLocaleDateString()}</dd>
                            <dt>Last active</dt>
                            <dd>{lastSeenAt ? timeAgo(lastSeenAt) : 'Not since the new admin'}</dd>
                            <dt>Password</dt>
                            <dd>{user.hasPassword ? 'Set' : 'Not set yet'}</dd>
                        </dl>
                    </section>

                    {canUpdate && user.status === 'active' && (
                        <section className="panel">
                            <div className="panel-head">
                                <span className="panel-title">Password link</span>
                            </div>
                            <div className="panel-body">
                                <p className="subtle">
                                    {user.hasPassword ? 'Email a link to reset their password.' : 'Email a new link to set their password.'} It works for one
                                    hour.
                                </p>
                                <button
                                    type="button"
                                    className="btn"
                                    disabled={pending}
                                    onClick={() => run(() => sendUserPasswordEmail({ data: { id: user.id } }), 'Email sent')}
                                >
                                    <PixelIcon name="mail" /> Send email
                                </button>
                            </div>
                        </section>
                    )}

                    {can(viewer, 'users:delete') && !readOnly && !isSelf && (
                        <section className="panel">
                            <div className="panel-head">
                                <span className="panel-title">Delete</span>
                            </div>
                            <div className="panel-body">
                                <p className="subtle">Removes the account, its roles and its inbox. This can't be undone.</p>
                                <button type="button" className="btn btn-danger" onClick={remove} disabled={pending}>
                                    <PixelIcon name="trash" /> Delete user
                                </button>
                            </div>
                        </section>
                    )}
                </div>
            </div>
        </>
    );
}

function DetailsForm({ user, disabled }: { user: { id: number; username: string; email: string }; disabled: boolean }) {
    const [error, setError] = useState<string | null>(null);
    const { run, pending } = useAction();

    async function onSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        setError(null);
        try {
            await updateUser({ data: { id: user.id, username: String(form.get('username')), email: String(form.get('email')) } });
            await run(async () => undefined, 'Saved');
        } catch (err) {
            setError(errorMessage(err));
        }
    }

    return (
        <form className="panel" onSubmit={onSubmit} key={`${user.username}:${user.email}`}>
            <div className="panel-head">
                <span className="panel-title">Details</span>
            </div>
            <div className="panel-body form">
                <div className="form-row">
                    <label className="field">
                        <span>Username</span>
                        <input name="username" defaultValue={user.username} required disabled={disabled} />
                    </label>
                    <label className="field">
                        <span>Email</span>
                        <input name="email" type="email" defaultValue={user.email} required disabled={disabled} />
                    </label>
                </div>
                <FormError error={error} />
                {!disabled && (
                    <div className="form-actions">
                        <button type="submit" className="btn btn-primary" disabled={pending}>
                            Save
                        </button>
                    </div>
                )}
            </div>
        </form>
    );
}

function AddRoleForm({ userId, roles, games }: { userId: number; roles: { id: number; name: string }[]; games: { id: number; name: string }[] }) {
    const { run, pending } = useAction();
    const [key, setKey] = useState(0);

    async function onSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        if (await run(() => assignRole({ data: { userId, ...readRoleFields(form) } }), 'Role added')) setKey((k) => k + 1);
    }

    return (
        <form className="panel-body form files" onSubmit={onSubmit} key={key}>
            <RoleFields roles={roles} games={games} />
            <div className="form-actions">
                <button type="submit" className="btn" disabled={pending}>
                    <PixelIcon name="plus" /> Add role
                </button>
            </div>
        </form>
    );
}
