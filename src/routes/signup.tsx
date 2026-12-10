import { createFileRoute, Link } from '@tanstack/react-router';
import { type FormEvent, useState } from 'react';
import { signup } from '~/server/fns/auth';
import { AuthCard, authHead } from '~/ui/admin/AuthCard';
import { errorMessage, FormError } from '~/ui/admin/kit';

export const Route = createFileRoute('/signup')({
    head: authHead('Create an account'),
    component: SignupPage,
});

function SignupPage() {
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);
    const [done, setDone] = useState(false);

    async function onSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const password = String(form.get('password'));
        if (password !== String(form.get('confirm'))) return setError('The passwords do not match.');
        setPending(true);
        setError(null);
        try {
            const result = await signup({ data: { username: String(form.get('username')), email: String(form.get('email')), password } });
            if (!result.ok) return setError(result.error);
            setDone(true);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setPending(false);
        }
    }

    if (done) {
        return (
            <AuthCard title="Almost there" subtitle="Your account is waiting for approval. You'll get an email when an admin approves it.">
                <Link to="/login" className="btn btn-primary btn-lg btn-block">
                    Back to sign in
                </Link>
            </AuthCard>
        );
    }

    return (
        <AuthCard title="Create an account" subtitle="An admin approves new accounts." links={<Link to="/login">Already have an account? Sign in</Link>}>
            <form onSubmit={onSubmit} className="form">
                <label className="field">
                    <span>Username</span>
                    <input name="username" autoComplete="username" required minLength={3} maxLength={32} pattern="[a-zA-Z0-9_]+" />
                    <span className="field-hint">3–32 letters, numbers or underscores.</span>
                </label>
                <label className="field">
                    <span>Email</span>
                    <input name="email" type="email" autoComplete="email" required />
                </label>
                <label className="field">
                    <span>Password</span>
                    <input name="password" type="password" autoComplete="new-password" required minLength={8} />
                </label>
                <label className="field">
                    <span>Repeat password</span>
                    <input name="confirm" type="password" autoComplete="new-password" required />
                </label>
                <FormError error={error} />
                <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={pending}>
                    {pending ? 'Creating…' : 'Create account'}
                </button>
            </form>
        </AuthCard>
    );
}
