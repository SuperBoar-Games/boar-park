import { createFileRoute } from '@tanstack/react-router';
import { clearReadInbox, listInbox, markInboxRead } from '~/server/fns/account';
import { Empty, PageHeader, timeAgo, useAction } from '~/ui/admin/kit';
import { usePush } from '~/ui/admin/live';

export const Route = createFileRoute('/admin/inbox')({
    loader: () => listInbox(),
    head: () => ({ meta: [{ title: 'Inbox · Superboar' }] }),
    component: Inbox,
});

const PUSH_TEXT = {
    unsupported: 'This browser or server does not support push notifications.',
    blocked: 'Notifications are blocked for this site in your browser settings.',
    off: 'Get a notification on this device when something needs you.',
    on: 'This device gets push notifications.',
    busy: 'Checking this device…',
} as const;

function Inbox() {
    const items = Route.useLoaderData();
    const { shell, viewer } = Route.useRouteContext();
    const { run, pending } = useAction();
    const push = usePush(shell.vapidPublicKey);
    const unread = items.filter((i) => !i.isRead).length;
    const readOnly = Boolean(viewer.impersonatedBy);

    return (
        <>
            <PageHeader
                title="Inbox"
                description={unread ? `${unread} unread` : 'You are all caught up.'}
                actions={
                    <>
                        {unread > 0 && (
                            <button type="button" className="btn" disabled={pending || readOnly} onClick={() => run(() => markInboxRead({ data: {} }))}>
                                Mark all read
                            </button>
                        )}
                        {items.length > unread && (
                            <button type="button" className="btn" disabled={pending || readOnly} onClick={() => run(() => clearReadInbox(), 'Cleared')}>
                                Clear read
                            </button>
                        )}
                    </>
                }
            />

            <div className="panel">
                <div className="panel-head">
                    <span className="subtle">{PUSH_TEXT[push.state]}</span>
                    {push.state === 'off' && (
                        <button type="button" className="btn btn-primary" onClick={push.enable} disabled={readOnly}>
                            Enable on this device
                        </button>
                    )}
                    {push.state === 'on' && (
                        <button type="button" className="btn" onClick={push.disable}>
                            Turn off
                        </button>
                    )}
                </div>
                {items.length === 0 ? (
                    <Empty title="Nothing here">
                        <span>Sign-ups and other updates will show up here.</span>
                    </Empty>
                ) : (
                    items.map((n) => {
                        const content = (
                            <>
                                <span className="inbox-dot" aria-hidden="true" />
                                {!n.isRead && <span className="sr-only">Unread: </span>}
                                <span className="inbox-text">
                                    <strong>{n.title}</strong>
                                    <p>{n.body}</p>
                                </span>
                                <span className="inbox-time">{timeAgo(n.createdAt)}</span>
                            </>
                        );
                        const cls = n.isRead ? 'inbox-item is-read' : 'inbox-item';
                        return n.url?.startsWith('/') ? (
                            <a
                                key={n.id}
                                href={n.url}
                                className={cls}
                                onClick={() => {
                                    if (!n.isRead && !readOnly) void markInboxRead({ data: { ids: [n.id] } });
                                }}
                            >
                                {content}
                            </a>
                        ) : (
                            <div key={n.id} className={cls}>
                                {content}
                            </div>
                        );
                    })
                )}
            </div>
        </>
    );
}
