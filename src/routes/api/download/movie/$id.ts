import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/api/download/movie/$id')({
    server: {
        handlers: {
            GET: async ({ params, request }) => (await import('~/server/http')).downloadMovie(Number(params.id), new URL(request.url)),
        },
    },
});
