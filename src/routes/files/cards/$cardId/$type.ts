import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/files/cards/$cardId/$type')({
    server: {
        handlers: {
            GET: async ({ params }) => (await import('~/server/http')).serveCardFile(Number(params.cardId), Number(params.type)),
        },
    },
});
