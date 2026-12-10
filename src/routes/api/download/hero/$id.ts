import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/api/download/hero/$id')({
    server: {
        handlers: {
            GET: async ({ params, request }) => (await import('~/server/http')).downloadHero(Number(params.id), new URL(request.url)),
        },
    },
});
