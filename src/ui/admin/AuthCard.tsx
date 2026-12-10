import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { BoarMark, Wordmark } from '~/ui/BoarMark';
import adminCss from '~/ui/styles/admin.css?url';

export const authHead = (title: string) => () => ({
    meta: [{ title: `${title} · Superboar` }, { name: 'robots', content: 'noindex' }],
    links: [{ rel: 'stylesheet', href: adminCss }],
});

export function AuthCard({ title, subtitle, children, links }: { title: string; subtitle?: string; children: ReactNode; links?: ReactNode }) {
    return (
        <main className="auth-page">
            <div className="panel auth-card">
                <Link to="/" className="auth-brand">
                    <BoarMark className="auth-mark" />
                    <Wordmark />
                </Link>
                <h1 className="auth-title">{title}</h1>
                {subtitle && <p className="auth-sub">{subtitle}</p>}
                {children}
                {links && <div className="auth-links">{links}</div>}
            </div>
        </main>
    );
}
