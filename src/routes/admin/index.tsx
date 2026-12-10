import { createFileRoute, Link } from '@tanstack/react-router';
import type { CSSProperties } from 'react';
import { getDashboard } from '~/server/fns/dashboard';
import { Empty, PageHeader, timeAgo } from '~/ui/admin/kit';
import { PixelAvatar, PixelIcon } from '~/ui/PixelIcon';

export const Route = createFileRoute('/admin/')({
    loader: () => getDashboard(),
    component: Dashboard,
});

function Dashboard() {
    const { viewer, shell } = Route.useRouteContext();
    const { people, games } = Route.useLoaderData();
    const pending = people?.pending.length ?? 0;

    return (
        <>
            <PageHeader title={`Hi, ${viewer.username}`} description="Here's where things stand." />

            {people && (
                <section className="stat-grid" aria-label="Overview">
                    <Link to="/admin/users" search={{ status: 'pending' }} className={`panel stat${pending ? ' is-alert' : ''}`}>
                        <span className="stat-label">
                            <PixelIcon name="user" /> Waiting for approval
                        </span>
                        <span className="stat-value">{pending}</span>
                        <span className="stat-hint">{pending ? 'Review sign-ups' : 'All clear'}</span>
                    </Link>
                    <Link to="/admin/users" className="panel stat">
                        <span className="stat-label">
                            <PixelIcon name="users" /> Users
                        </span>
                        <span className="stat-value">{people.total}</span>
                        <span className="stat-hint">Accounts</span>
                    </Link>
                    <Link to="/admin/inbox" className="panel stat">
                        <span className="stat-label">
                            <PixelIcon name="bell" /> Inbox
                        </span>
                        <span className="stat-value">{shell.unread}</span>
                        <span className="stat-hint">{shell.unread ? 'Unread' : 'Nothing new'}</span>
                    </Link>
                </section>
            )}

            <section>
                <h2 className="section-title">Games</h2>
                {games.length === 0 ? (
                    <div className="panel">
                        <Empty title="No games yet">
                            <span>Ask an admin to give you a role on a game.</span>
                        </Empty>
                    </div>
                ) : (
                    <div className="game-tiles">
                        {games.map((g) => {
                            const progress = g.movies ? Math.round((g.moviesDone / g.movies) * 100) : 0;
                            return (
                                <Link key={g.id} to="/admin/games/$slug" params={{ slug: g.slug }} className="panel game-tile">
                                    <div className="game-tile-head">
                                        <span className="game-tile-icon">
                                            <PixelIcon name="clapper" />
                                        </span>
                                        <span className="game-tile-name">{g.name}</span>
                                        {g.reviewCards > 0 && <span className="chip chip-warning game-tile-flag">{g.reviewCards} to review</span>}
                                    </div>
                                    <div className="game-tile-meta">
                                        <span>{g.heroes} heroes</span>
                                        <span>{g.movies} movies</span>
                                        <span>{g.cards} cards</span>
                                    </div>
                                    <div className="progress">
                                        <div className="progress-head">
                                            <span>Movies done</span>
                                            <span>
                                                <strong>{progress}%</strong> · {g.moviesDone} of {g.movies}
                                            </span>
                                        </div>
                                        <div
                                            className="meter"
                                            role="progressbar"
                                            aria-label="Movies done"
                                            aria-valuenow={progress}
                                            aria-valuemin={0}
                                            aria-valuemax={100}
                                            style={{ '--value': progress } as CSSProperties}
                                        />
                                    </div>
                                </Link>
                            );
                        })}
                    </div>
                )}
            </section>

            {people && pending > 0 && (
                <section>
                    <h2 className="section-title">Waiting for approval</h2>
                    <div className="panel">
                        {people.pending.map((u) => (
                            <Link key={u.id} to="/admin/users/$userId" params={{ userId: u.id }} className="inbox-item">
                                <PixelAvatar name={u.username} />
                                <span className="inbox-text">
                                    <strong>{u.username}</strong>
                                    <p>{u.email}</p>
                                </span>
                                <span className="inbox-time">{timeAgo(u.createdAt)}</span>
                            </Link>
                        ))}
                    </div>
                </section>
            )}
        </>
    );
}
