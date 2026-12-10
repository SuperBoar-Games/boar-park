import { createFileRoute, useRouter } from '@tanstack/react-router';
import { type FormEvent, useState } from 'react';
import { getProfile, signOutEverywhere, updateProfile } from '~/server/fns/account';
import { errorMessage, FormError, PageHeader, RoleChip, StatusChip, timeAgo } from '~/ui/admin/kit';
import { PixelAvatar } from '~/ui/PixelIcon';

export const Route = createFileRoute('/admin/profile')({
    loader: () => getProfile(),
    head: () => ({ meta: [{ title: 'Profile · Superboar' }] }),
    component: Profile,
});

function deviceName(ua: string | null): string {
    if (!ua) return 'Unknown device';
    const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
    const os = /iPhone|iPad/.test(ua)
        ? 'iOS'
        : /Android/.test(ua)
          ? 'Android'
          : /Mac OS/.test(ua)
            ? 'macOS'
            : /Windows/.test(ua)
              ? 'Windows'
              : /Linux/.test(ua)
                ? 'Linux'
                : '';
    return os ? `${browser} on ${os}` : browser;
}

function Profile() {
    const { viewer } = Route.useRouteContext();
    const profile = Route.useLoaderData();
    const router = useRouter();
    const [error, setError] = useState<string | null>(null);
    const [ok, setOk] = useState<string | null>(null);
    const [pending, setPending] = useState(false);
    const readOnly = Boolean(viewer.impersonatedBy);

    async function onSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const newPassword = String(form.get('newPassword'));
        if (newPassword !== String(form.get('confirm'))) return setError('The new passwords do not match.');
        setPending(true);
        setError(null);
        setOk(null);
        try {
            const result = await updateProfile({
                data: {
                    username: String(form.get('username')),
                    email: String(form.get('email')),
                    newPassword,
                    currentPassword: String(form.get('currentPassword')),
                },
            });
            if (!result.ok) return setError(result.error);
            setOk(result.message);
            (e.target as HTMLFormElement).reset();
            await router.invalidate();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setPending(false);
        }
    }

    async function everywhere() {
        await signOutEverywhere();
        await router.navigate({ to: '/login' });
    }

    return (
        <>
            <PageHeader title="Profile" description="Your account details." />
            <div className="split">
                <form className="panel form panel-body" onSubmit={onSubmit} key={`${viewer.username}:${viewer.email}`}>
                    <div className="form-row">
                        <label className="field">
                            <span>Username</span>
                            <input name="username" defaultValue={viewer.username} autoComplete="username" required />
                        </label>
                        <label className="field">
                            <span>Email</span>
                            <input name="email" type="email" defaultValue={viewer.email} autoComplete="email" required />
                        </label>
                    </div>
                    <div className="form-row">
                        <label className="field">
                            <span>New password</span>
                            <input name="newPassword" type="password" autoComplete="new-password" minLength={8} />
                            <span className="field-hint">Leave empty to keep your password.</span>
                        </label>
                        <label className="field">
                            <span>Repeat new password</span>
                            <input name="confirm" type="password" autoComplete="new-password" />
                        </label>
                    </div>
                    <label className="field">
                        <span>Current password</span>
                        <input name="currentPassword" type="password" autoComplete="current-password" required />
                        <span className="field-hint">Needed to save any change.</span>
                    </label>
                    <FormError error={error} />
                    {ok && <p className="form-ok">{ok}</p>}
                    <div className="form-actions">
                        <button type="submit" className="btn btn-primary" disabled={pending || readOnly}>
                            {pending ? 'Saving…' : 'Save changes'}
                        </button>
                    </div>
                </form>

                <div className="stack">
                    <section className="panel">
                        <div className="panel-head">
                            <span className="panel-title">Account</span>
                            <StatusChip status={profile.status} />
                        </div>
                        <div className="panel-body cell-user">
                            <PixelAvatar name={viewer.username} size={48} />
                            <div>
                                <strong>{viewer.username}</strong>
                                <span>Member since {new Date(profile.createdAt).toLocaleDateString()}</span>
                            </div>
                        </div>
                        <div className="panel-body">
                            <div className="tag-list">
                                {viewer.roles.length === 0 && <span className="subtle">No role yet.</span>}
                                {viewer.roles.map((r) => (
                                    <RoleChip key={`${r.role}:${r.gameId}`} role={r.role} gameName={r.gameName} />
                                ))}
                            </div>
                            <p className="subtle">Roles are managed by an admin.</p>
                        </div>
                    </section>

                    <section className="panel">
                        <div className="panel-head">
                            <span className="panel-title">Signed-in devices</span>
                        </div>
                        {profile.sessions.map((s) => (
                            <div key={`${s.createdAt}`} className="device-row">
                                <span>{deviceName(s.userAgent)}</span>
                                <span className="subtle">{timeAgo(s.lastSeenAt)}</span>
                            </div>
                        ))}
                        <div className="panel-body">
                            <button type="button" className="btn" onClick={everywhere} disabled={readOnly}>
                                Sign out everywhere
                            </button>
                        </div>
                    </section>
                </div>
            </div>
        </>
    );
}
