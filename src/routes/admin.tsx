import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';
import { getShell } from '~/server/fns/account';
import { AdminShell } from '~/ui/admin/AdminShell';
import adminCss from '~/ui/styles/admin.css?url';

export const Route = createFileRoute('/admin')({
    beforeLoad: async ({ location }) => {
        const shell = await getShell().catch(() => null);
        if (!shell) throw redirect({ to: '/login', search: { redirect: location.href } });
        return { shell, viewer: shell.viewer };
    },
    head: () => ({
        meta: [{ title: 'Admin · Superboar' }, { name: 'robots', content: 'noindex' }],
        links: [
            { rel: 'stylesheet', href: adminCss },
            { rel: 'manifest', href: '/manifest.json' },
        ],
    }),
    component: AdminLayout,
});

function AdminLayout() {
    const { shell } = Route.useRouteContext();
    return (
        <AdminShell shell={shell}>
            <Outlet />
        </AdminShell>
    );
}
