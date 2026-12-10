import { createCsrfMiddleware, createStart } from '@tanstack/react-start';

// Session cookies are sent automatically, so every state-changing request must come from our own
// origin. Page loads (GET/HEAD) are exempt: visitors arriving from other sites are cross-site.
// Behind nginx the request URL is http://127.0.0.1, so the Origin/Referer fallback (browsers
// without Sec-Fetch-Site) must compare against the public origin, not the request's.
const csrf = createCsrfMiddleware({
    filter: ({ request }) => request.method !== 'GET' && request.method !== 'HEAD',
    origin: (value) => value === new URL(process.env.APP_URL ?? 'http://localhost').origin,
});

export const startInstance = createStart(() => ({
    requestMiddleware: [csrf],
}));
