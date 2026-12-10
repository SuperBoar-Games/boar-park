import { createFileRoute } from '@tanstack/react-router';
import { type FormEvent, useState } from 'react';
import { createRole, deleteRole, listRoles, setRolePermissions, updateRole } from '~/server/fns/roles';
import { can } from '~/shared/viewer';
import { Dialog, errorMessage, FormError, humanize, PageHeader, RoleChip, useAction, useConfirm } from '~/ui/admin/kit';
import { PixelIcon } from '~/ui/PixelIcon';

export const Route = createFileRoute('/admin/roles')({
    loader: () => listRoles(),
    head: () => ({ meta: [{ title: 'Roles · Superboar' }] }),
    component: RolesPage,
});

const ACTIONS = ['create', 'read', 'update', 'delete'] as const;
const SECTIONS = [
    { label: 'Game content', resources: ['talkies', 'heroes', 'movies', 'cards', 'tags', 'files', 'games'] },
    { label: 'Administration', resources: ['users', 'roles', 'permissions', 'user_management'] },
];
const RESOURCE_LABEL: Record<string, string> = { user_management: 'user management' };

type Role = { id: number; name: string; description: string | null; permissionIds: number[]; holders: number };

function RolesPage() {
    const data = Route.useLoaderData();
    const { viewer } = Route.useRouteContext();
    const { run, pending } = useAction();
    const confirm = useConfirm();
    const [editing, setEditing] = useState<Role | 'new' | null>(null);
    const readOnly = Boolean(viewer.impersonatedBy);
    const canEdit = can(viewer, 'roles:update') && !readOnly;

    const byName = new Map(data.permissions.map((p) => [p.name, p.id]));
    const known = new Set(SECTIONS.flatMap((s) => s.resources));
    const extra = [...new Set(data.permissions.map((p) => p.name.split(':')[0] ?? ''))].filter((r) => r && !known.has(r));
    const sections = extra.length ? [...SECTIONS, { label: 'Other', resources: extra }] : SECTIONS;
    const columns = data.roles.filter((r) => r.name !== 'admin');

    function toggle(role: Role, permissionId: number) {
        const next = role.permissionIds.includes(permissionId) ? role.permissionIds.filter((id) => id !== permissionId) : [...role.permissionIds, permissionId];
        void run(() => setRolePermissions({ data: { id: role.id, permissionIds: next } }));
    }

    async function remove(role: Role) {
        const body = role.holders
            ? `${role.holders} assignment${role.holders === 1 ? '' : 's'} use this role. Everyone holding it loses it.`
            : 'Nobody holds this role.';
        if (await confirm({ title: `Delete ${role.name}`, body, confirm: 'Delete role', danger: true })) {
            await run(() => deleteRole({ data: { id: role.id } }), 'Role deleted');
        }
    }

    return (
        <>
            <PageHeader
                title="Roles"
                description="What each role can do. Admin can do everything; other roles apply to the game they're given on."
                actions={
                    can(viewer, 'roles:create') && (
                        <button type="button" className="btn btn-primary" onClick={() => setEditing('new')} disabled={readOnly}>
                            <PixelIcon name="plus" /> New role
                        </button>
                    )
                }
            />

            <section className="panel">
                <div className="table-wrap">
                    <table className="table is-stack">
                        <thead>
                            <tr>
                                <th>Role</th>
                                <th>Description</th>
                                <th className="num">Assigned</th>
                                <th className="actions">
                                    <span className="sr-only">Actions</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {data.roles.map((r) => (
                                <tr key={r.id}>
                                    <td>
                                        <RoleChip role={r.name} />
                                    </td>
                                    <td data-label="Description" className="muted">
                                        {r.description || '—'}
                                    </td>
                                    <td data-label="Assigned" className="num">
                                        {r.holders}
                                    </td>
                                    <td className="actions">
                                        {r.name !== 'admin' && canEdit && (
                                            <button type="button" className="icon-btn" aria-label={`Edit ${r.name}`} onClick={() => setEditing(r)}>
                                                <PixelIcon name="pencil" />
                                            </button>
                                        )}
                                        {r.name !== 'admin' && can(viewer, 'roles:delete') && !readOnly && (
                                            <button type="button" className="icon-btn is-danger" aria-label={`Delete ${r.name}`} onClick={() => remove(r)}>
                                                <PixelIcon name="trash" />
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>

            <section className="panel">
                <div className="panel-head">
                    <span className="panel-title">Permissions</span>
                    <span className="subtle">C create · R read · U update · D delete</span>
                </div>
                <div className="table-wrap">
                    <table className="table matrix">
                        <thead>
                            <tr>
                                <th>Area</th>
                                {columns.map((r) => (
                                    <th key={r.id} className="role-col">
                                        {humanize(r.name)}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        {sections.map((section) => (
                            <tbody key={section.label}>
                                <tr>
                                    <th colSpan={columns.length + 1}>{section.label}</th>
                                </tr>
                                {section.resources
                                    .filter((res) => ACTIONS.some((a) => byName.has(`${res}:${a}`)))
                                    .map((res) => (
                                        <tr key={res}>
                                            <td className="res">{RESOURCE_LABEL[res] ?? res}</td>
                                            {columns.map((role) => (
                                                <td key={role.id} className="cell">
                                                    <span className="perm-boxes">
                                                        {ACTIONS.map((a) => {
                                                            const id = byName.get(`${res}:${a}`);
                                                            if (id === undefined) return <span key={a} className="perm-box is-none" />;
                                                            const on = role.permissionIds.includes(id);
                                                            return (
                                                                <button
                                                                    key={a}
                                                                    type="button"
                                                                    className="perm-box"
                                                                    aria-pressed={on}
                                                                    aria-label={`${role.name}: ${a} ${res}`}
                                                                    title={`${a} ${res}`}
                                                                    disabled={!canEdit || pending}
                                                                    onClick={() => toggle(role, id)}
                                                                >
                                                                    {a[0]?.toUpperCase()}
                                                                </button>
                                                            );
                                                        })}
                                                    </span>
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                            </tbody>
                        ))}
                    </table>
                </div>
            </section>

            <RoleDialog role={editing} onClose={() => setEditing(null)} />
        </>
    );
}

function RoleDialog({ role, onClose }: { role: Role | 'new' | null; onClose: () => void }) {
    const [error, setError] = useState<string | null>(null);
    const { run } = useAction();
    const isNew = role === 'new';

    async function onSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const data = { name: String(form.get('name')), description: String(form.get('description')) };
        setError(null);
        try {
            if (role === 'new') await createRole({ data });
            else if (role) await updateRole({ data: { ...data, id: role.id } });
            await run(async () => undefined, isNew ? 'Role created' : 'Role saved');
            onClose();
        } catch (err) {
            setError(errorMessage(err));
        }
    }

    const current = role && role !== 'new' ? role : null;
    return (
        <Dialog open={role !== null} onClose={onClose} title={isNew ? 'New role' : 'Edit role'}>
            {isNew && <p>Set its permissions in the table after creating it.</p>}
            <form className="form" onSubmit={onSubmit} key={current?.id ?? 'new'}>
                <label className="field">
                    <span>Name</span>
                    <input name="name" defaultValue={current?.name} required pattern="[a-z_]{2,50}" autoComplete="off" />
                    <span className="field-hint">Lowercase letters and underscores, like level_designer.</span>
                </label>
                <label className="field">
                    <span>Description</span>
                    <textarea name="description" defaultValue={current?.description ?? ''} maxLength={500} />
                </label>
                <FormError error={error} />
                <div className="form-actions">
                    <button type="button" className="btn" onClick={onClose}>
                        Cancel
                    </button>
                    <button type="submit" className="btn btn-primary">
                        {isNew ? 'Create role' : 'Save'}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}
