import { createFileRoute, Link } from '@tanstack/react-router';
import { type FormEvent, useState } from 'react';
import { requestPasswordReset } from '~/server/fns/auth';
import { AuthCard, authHead } from '~/ui/admin/AuthCard';
import { errorMessage, FormError } from '~/ui/admin/kit';

export const Route = createFileRoute('/forgot-password')({
    head: authHead('Forgot password'),
    component: ForgotPage,
});

function ForgotPage() {
    const [sent, setSent] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);

    async function onSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        setPending(true);
        setError(null);
        try {
            await requestPasswordReset({ data: { email: String(new FormData(e.currentTarget).get('email')) } });
            setSent(true);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setPending(false);
        }
    }

    if (sent) {
        return (
            <AuthCard title="Check your email" subtitle="If an active account uses that address, a reset link is on its way. It works for one hour.">
                <Link to="/login" className="btn btn-primary btn-lg btn-block">
                    Back to sign in
                </Link>
            </AuthCard>
        );
    }

    return (
        <AuthCard title="Forgot password" subtitle="We'll email you a link to choose a new one." links={<Link to="/login">Back to sign in</Link>}>
            <form onSubmit={onSubmit} className="form">
                <label className="field">
                    <span>Email</span>
                    <input name="email" type="email" autoComplete="email" required autoFocus />
                </label>
                <FormError error={error} />
                <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={pending}>
                    {pending ? 'Sending…' : 'Send link'}
                </button>
            </form>
        </AuthCard>
    );
}
