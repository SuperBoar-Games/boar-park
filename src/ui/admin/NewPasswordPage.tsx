import { Link, useNavigate } from '@tanstack/react-router';
import { type FormEvent, useState } from 'react';
import { setPasswordWithToken } from '~/server/fns/auth';
import { AuthCard } from './AuthCard';
import { errorMessage, FormError } from './kit';

// Shared by the reset link and the invite link; both consume a one-hour token.
export function NewPasswordPage({ token, title, subtitle }: { token: string | undefined; title: string; subtitle: string }) {
    const navigate = useNavigate();
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);
    const [done, setDone] = useState(false);

    if (!token) {
        return (
            <AuthCard title="Link not valid" subtitle="This link is incomplete. Ask for a new one.">
                <Link to="/forgot-password" className="btn btn-primary btn-lg btn-block">
                    Get a new link
                </Link>
            </AuthCard>
        );
    }

    async function onSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const password = String(form.get('password'));
        if (password !== String(form.get('confirm'))) return setError('The passwords do not match.');
        setPending(true);
        setError(null);
        try {
            const result = await setPasswordWithToken({ data: { token: token ?? '', password } });
            if (!result.ok) return setError(result.error);
            setDone(true);
            setTimeout(() => navigate({ to: '/login' }), 1500);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setPending(false);
        }
    }

    if (done) {
        return (
            <AuthCard title="Password saved" subtitle="Taking you to sign in…">
                <Link to="/login" className="btn btn-primary btn-lg btn-block">
                    Sign in
                </Link>
            </AuthCard>
        );
    }

    return (
        <AuthCard title={title} subtitle={subtitle} links={<Link to="/forgot-password">Link expired? Get a new one</Link>}>
            <form onSubmit={onSubmit} className="form">
                <label className="field">
                    <span>New password</span>
                    <input name="password" type="password" autoComplete="new-password" required minLength={8} autoFocus />
                    <span className="field-hint">At least 8 characters.</span>
                </label>
                <label className="field">
                    <span>Repeat password</span>
                    <input name="confirm" type="password" autoComplete="new-password" required />
                </label>
                <FormError error={error} />
                <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={pending}>
                    {pending ? 'Saving…' : 'Save password'}
                </button>
            </form>
        </AuthCard>
    );
}
