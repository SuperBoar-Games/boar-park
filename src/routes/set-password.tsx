import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { authHead } from '~/ui/admin/AuthCard';
import { NewPasswordPage } from '~/ui/admin/NewPasswordPage';

export const Route = createFileRoute('/set-password')({
    validateSearch: z.object({ token: z.string().optional() }),
    head: authHead('Set your password'),
    component: () => <NewPasswordPage token={Route.useSearch().token} title="Welcome to Superboar" subtitle="Set a password for your new account." />,
});
