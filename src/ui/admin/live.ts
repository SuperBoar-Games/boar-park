import { useRouter } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { deletePushSubscription, savePushSubscription } from '~/server/fns/account';

// Reloads page data when the server reports a change this user can see. EventSource reconnects
// on its own (the server sets retry: 5000).
export function useLiveUpdates() {
    const router = useRouter();
    useEffect(() => {
        const source = new EventSource('/api/events');
        let timer: ReturnType<typeof setTimeout> | undefined;
        source.addEventListener('change', () => {
            clearTimeout(timer);
            // Bursts (bulk edits) collapse into one reload
            timer = setTimeout(() => router.invalidate(), 300);
        });
        return () => {
            clearTimeout(timer);
            source.close();
        };
    }, [router]);
}

type PushState = 'unsupported' | 'off' | 'on' | 'blocked' | 'busy';

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
    const b64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(b64);
    const out = new Uint8Array(new ArrayBuffer(raw.length));
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
}

async function registration() {
    return navigator.serviceWorker.register('/sw.js', { scope: '/' });
}

async function send(sub: PushSubscription) {
    const json = sub.toJSON();
    await savePushSubscription({
        data: { endpoint: sub.endpoint, keys: { p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '' } },
    });
}

export function usePush(vapidKey: string | null) {
    const [state, setState] = useState<PushState>('busy');

    useEffect(() => {
        if (!vapidKey || !('serviceWorker' in navigator) || !('PushManager' in window)) {
            setState('unsupported');
            return;
        }
        if (Notification.permission === 'denied') {
            setState('blocked');
            return;
        }
        (async () => {
            const reg = await registration();
            const sub = await reg.pushManager.getSubscription();
            if (sub && Notification.permission === 'granted') {
                // Re-send so the server ties this device to whoever is signed in now
                await send(sub).catch(() => undefined);
                setState('on');
            } else setState('off');
        })().catch(() => setState('off'));
    }, [vapidKey]);

    async function enable() {
        if (!vapidKey) return;
        setState('busy');
        try {
            if ((await Notification.requestPermission()) !== 'granted') return setState('blocked');
            const reg = await registration();
            const existing = await reg.pushManager.getSubscription();
            if (existing) await existing.unsubscribe();
            const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidKey) });
            await send(sub);
            setState('on');
        } catch {
            setState('off');
        }
    }

    async function disable() {
        setState('busy');
        try {
            const reg = await registration();
            const sub = await reg.pushManager.getSubscription();
            if (sub) {
                await deletePushSubscription({ data: { endpoint: sub.endpoint } });
                await sub.unsubscribe();
            }
        } finally {
            setState('off');
        }
    }

    return { state, enable, disable };
}
