import { eq, inArray } from 'drizzle-orm';
import webpush from 'web-push';
import { db } from './db/client';
import { notifications, pushSubscriptions } from './db/schema';
import { env } from './env';
import { publish } from './events';

const pushEnabled = Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
if (pushEnabled) {
    webpush.setVapidDetails(env.VAPID_SUBJECT ?? 'mailto:hello@superboar.com', env.VAPID_PUBLIC_KEY ?? '', env.VAPID_PRIVATE_KEY ?? '');
}

export const vapidPublicKey = pushEnabled ? (env.VAPID_PUBLIC_KEY ?? null) : null;

type Message = { title: string; body: string; url?: string };

// Saves an inbox entry for each user, updates their open tabs, and sends web push to their devices.
export async function notify(userIds: number[], message: Message): Promise<void> {
    if (userIds.length === 0) return;
    const url = message.url ?? '/admin';
    await db.insert(notifications).values(userIds.map((userId) => ({ userId, title: message.title, body: message.body, url })));
    for (const userId of userIds) publish({ type: 'inbox', userId });

    if (!pushEnabled) return;
    const subs = await db.select().from(pushSubscriptions).where(inArray(pushSubscriptions.userId, userIds));
    const payload = JSON.stringify({ title: message.title, body: message.body, url });
    await Promise.all(
        subs.map(async (s) => {
            try {
                await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload);
            } catch (error) {
                const status = (error as { statusCode?: number }).statusCode;
                // 404/410: the browser dropped this subscription for good
                if (status === 404 || status === 410) await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id));
                else console.error('[push] send failed:', status ?? error);
            }
        }),
    );
}
