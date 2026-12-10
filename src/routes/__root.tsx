import { createRootRoute, HeadContent, Scripts } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import baseCss from '~/ui/styles/base.css?url';
import themeCss from '~/ui/styles/theme.css?url';
import { themeBootScript } from '~/ui/ThemeToggle';

const SITE_TITLE = 'Superboar Games';
const SITE_DESCRIPTION = 'Three friends making playful, social games.';

export const Route = createRootRoute({
    head: () => ({
        meta: [
            { charSet: 'utf-8' },
            { name: 'viewport', content: 'width=device-width, initial-scale=1' },
            { title: SITE_TITLE },
            { name: 'description', content: SITE_DESCRIPTION },
            { name: 'theme-color', content: '#f3f6ff', media: '(prefers-color-scheme: light)' },
            { name: 'theme-color', content: '#0b1124', media: '(prefers-color-scheme: dark)' },
            { property: 'og:type', content: 'website' },
            { property: 'og:site_name', content: SITE_TITLE },
            { property: 'og:title', content: SITE_TITLE },
            { property: 'og:description', content: SITE_DESCRIPTION },
            { name: 'twitter:card', content: 'summary' },
        ],
        links: [
            { rel: 'icon', type: 'image/svg+xml', href: '/icons/favicon.svg' },
            { rel: 'icon', type: 'image/png', sizes: '192x192', href: '/icons/icon-192.png' },
            { rel: 'apple-touch-icon', href: '/icons/apple-touch-icon.png' },
            { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
            { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossOrigin: 'anonymous' },
            {
                rel: 'stylesheet',
                href: 'https://fonts.googleapis.com/css2?family=Bungee&family=Roboto+Condensed:wght@700&family=Instrument+Sans:wght@400;500;600&display=swap',
            },
            { rel: 'stylesheet', href: themeCss },
            { rel: 'stylesheet', href: baseCss },
        ],
    }),
    shellComponent: RootDocument,
});

function RootDocument({ children }: { children: ReactNode }) {
    return (
        // The boot script sets data-theme before hydration, so the attribute legitimately differs from the server HTML.
        <html lang="en" suppressHydrationWarning>
            <head>
                <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
                <HeadContent />
            </head>
            <body>
                {children}
                <Scripts />
            </body>
        </html>
    );
}
