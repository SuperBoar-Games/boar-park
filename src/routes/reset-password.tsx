import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { authHead } from '~/ui/admin/AuthCard';
import { NewPasswordPage } from '~/ui/admin/NewPasswordPage';

export const Route = createFileRoute('/reset-password')({
    validateSearch: z.object({ token: z.string().optional() }),
    head: authHead('Reset password'),
    component: () => <NewPasswordPage token={Route.useSearch().token} title="Choose a new password" subtitle="Other devices are signed out when you save." />,
});
