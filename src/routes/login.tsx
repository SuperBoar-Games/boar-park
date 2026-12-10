import { createFileRoute, Link, redirect, useRouter } from '@tanstack/react-router';
import { type FormEvent, useState } from 'react';
import { z } from 'zod';
import { getViewer, login } from '~/server/fns/auth';
import { AuthCard, authHead } from '~/ui/admin/AuthCard';
import { FormError } from '~/ui/admin/kit';

export const Route = createFileRoute('/login')({
    validateSearch: z.object({ redirect: z.string().startsWith('/admin').optional() }),
    beforeLoad: async ({ search }) => {
        if (await getViewer()) throw redirect({ to: search.redirect ?? '/admin' });
    },
    head: authHead('Sign in'),
    component: LoginPage,
});

function LoginPage() {
    const router = useRouter();
    const { redirect: to } = Route.useSearch();
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);

    async function onSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        setPending(true);
        setError(null);
        try {
            const result = await login({ data: { identifier: String(form.get('identifier')), password: String(form.get('password')) } });
            if (!result.ok) return setError(result.error);
            await router.invalidate();
            await router.navigate({ to: to ?? '/admin' });
        } catch {
            setError('Something went wrong. Try again.');
        } finally {
            setPending(false);
        }
    }

    return (
        <AuthCard
            title="Sign in"
            subtitle="Superboar admin"
            links={
                <>
                    <Link to="/forgot-password">Forgot password?</Link>
                    <Link to="/signup">Create an account</Link>
                </>
            }
        >
            <form onSubmit={onSubmit} className="form">
                <label className="field">
                    <span>Username or email</span>
                    <input name="identifier" autoComplete="username" required autoFocus />
                </label>
                <label className="field">
                    <span>Password</span>
                    <input name="password" type="password" autoComplete="current-password" required />
                </label>
                <FormError error={error} />
                <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={pending}>
                    {pending ? 'Signing in…' : 'Sign in'}
                </button>
            </form>
        </AuthCard>
    );
}
