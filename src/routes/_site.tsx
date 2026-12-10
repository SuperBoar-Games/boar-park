import { createFileRoute, Link, Outlet } from '@tanstack/react-router';
import { BoarMark, Wordmark } from '~/ui/BoarMark';
import siteCss from '~/ui/styles/site.css?url';
import { ThemeToggle } from '~/ui/ThemeToggle';

const CONTACT_EMAIL = 'hello@superboar.com';

export const Route = createFileRoute('/_site')({
    head: () => ({ links: [{ rel: 'stylesheet', href: siteCss }] }),
    component: SiteLayout,
});

function SiteLayout() {
    return (
        <>
            <header className="site-header">
                <div className="wrap site-header-inner">
                    <Link to="/" className="site-brand" aria-label="Superboar Games home">
                        <BoarMark className="site-brand-mark" />
                        <Wordmark />
                    </Link>
                    <nav className="site-nav" aria-label="Main">
                        <a href="/#games">Games</a>
                        <a href="/#about">About</a>
                    </nav>
                    <ThemeToggle />
                </div>
            </header>
            <main>
                <Outlet />
            </main>
            <footer className="site-footer">
                <div className="wrap site-footer-inner">
                    <span>© {new Date().getFullYear()} Superboar Games</span>
                    <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
                </div>
            </footer>
        </>
    );
}
