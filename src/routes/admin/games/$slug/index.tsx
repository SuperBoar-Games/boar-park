import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { type FormEvent, useMemo, useState } from 'react';
import { z } from 'zod';
import { createTag, deleteTag, getGameOverview, renameTag } from '~/server/fns/talkies';
import { HeroDialog } from '~/ui/admin/HeroDialog';
import { Dialog, Empty, errorMessage, FormError, PageHeader, rowClick, SearchBox, useAction, useConfirm, useSort } from '~/ui/admin/kit';
import { PixelIcon } from '~/ui/PixelIcon';

export const Route = createFileRoute('/admin/games/$slug/')({
    validateSearch: z.object({ tab: z.enum(['heroes', 'tags']).optional(), q: z.string().optional(), industry: z.string().optional() }),
    loader: ({ params }) => getGameOverview({ data: { slug: params.slug } }),
    head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.game.name ?? 'Game'} · Superboar` }] }),
    component: GamePage,
});

type Data = Awaited<ReturnType<typeof getGameOverview>>;

function GamePage() {
    const data = Route.useLoaderData();
    const { viewer } = Route.useRouteContext();
    const { tab = 'heroes' } = Route.useSearch();
    const navigate = useNavigate({ from: Route.fullPath });
    const [adding, setAdding] = useState(false);
    const readOnly = Boolean(viewer.impersonatedBy);

    const totals = useMemo(() => {
        const h = data.heroes;
        return {
            industries: new Set(h.map((x) => x.industry)).size,
            movies: h.reduce((s, x) => s + x.movies, 0),
            pending: h.reduce((s, x) => s + x.pendingMovies, 0),
            cards: h.reduce((s, x) => s + x.cards, 0),
            review: h.reduce((s, x) => s + x.reviewCards, 0),
        };
    }, [data.heroes]);

    return (
        <>
            <PageHeader
                crumbs={[{ label: 'Dashboard', to: '/admin' }]}
                title={data.game.name}
                description="Heroes, their movies and cards."
                actions={
                    tab === 'heroes' &&
                    data.can.heroes.create && (
                        <button type="button" className="btn btn-primary" onClick={() => setAdding(true)} disabled={readOnly}>
                            <PixelIcon name="plus" /> New hero
                        </button>
                    )
                }
            />

            <section className="stat-grid" aria-label="Summary">
                <div className="panel stat">
                    <span className="stat-label">
                        <PixelIcon name="user" /> Heroes
                    </span>
                    <span className="stat-value">{data.heroes.length}</span>
                    <span className="stat-hint">
                        {totals.industries} {totals.industries === 1 ? 'industry' : 'industries'}
                    </span>
                </div>
                <div className={`panel stat${totals.pending ? ' is-alert' : ''}`}>
                    <span className="stat-label">
                        <PixelIcon name="clapper" /> Movies in progress
                    </span>
                    <span className="stat-value">{totals.pending}</span>
                    <span className="stat-hint">of {totals.movies} movies</span>
                </div>
                <div className="panel stat">
                    <span className="stat-label">
                        <PixelIcon name="file" /> Cards
                    </span>
                    <span className="stat-value">{totals.cards}</span>
                    <span className="stat-hint">{totals.review ? `${totals.review} need review` : 'None need review'}</span>
                </div>
            </section>

            <div className="tabs" role="tablist" aria-label="Sections">
                {(['heroes', 'tags'] as const).map((t) => (
                    <button
                        key={t}
                        type="button"
                        role="tab"
                        className="tab"
                        aria-selected={tab === t}
                        onClick={() => navigate({ search: { tab: t === 'heroes' ? undefined : t }, replace: true })}
                    >
                        {t === 'heroes' ? `Heroes` : 'Tags'}
                        <span className="subtle">{t === 'heroes' ? data.heroes.length : data.tags.length}</span>
                    </button>
                ))}
            </div>

            {tab === 'heroes' ? <HeroesTable data={data} /> : <TagsTable data={data} readOnly={readOnly} />}

            <HeroDialog
                open={adding}
                onClose={() => setAdding(false)}
                gameId={data.game.id}
                gameSlug={data.game.slug}
                industries={[...new Set(data.heroes.map((h) => h.industry))].sort()}
            />
        </>
    );
}

type HeroKey = 'name' | 'industry' | 'movies' | 'pending' | 'cards';

function HeroesTable({ data }: { data: Data }) {
    const { q = '', industry = '' } = Route.useSearch();
    const navigate = useNavigate({ from: Route.fullPath });
    const industries = useMemo(() => [...new Set(data.heroes.map((h) => h.industry))].sort(), [data.heroes]);

    const filtered = useMemo(() => {
        const needle = q.trim().toLowerCase();
        return data.heroes.filter((h) => (!industry || h.industry === industry) && (!needle || h.name.toLowerCase().includes(needle)));
    }, [data.heroes, q, industry]);
    const getKey = useMemo(
        () => (h: Data['heroes'][number], k: HeroKey) =>
            k === 'name' ? h.name : k === 'industry' ? h.industry : k === 'movies' ? h.movies : k === 'pending' ? h.pendingMovies : h.cards,
        [],
    );
    const { sorted, header } = useSort(filtered, 'name', getKey);

    return (
        <>
            <div className="toolbar">
                <SearchBox value={q} onChange={(v) => navigate({ search: (p) => ({ ...p, q: v || undefined }), replace: true })} placeholder="Search heroes" />
                <select
                    className="select"
                    value={industry}
                    aria-label="Industry"
                    onChange={(e) => navigate({ search: (p) => ({ ...p, industry: e.target.value || undefined }), replace: true })}
                >
                    <option value="">All industries</option>
                    {industries.map((i) => (
                        <option key={i}>{i}</option>
                    ))}
                </select>
            </div>
            <div className="panel">
                {sorted.length === 0 ? (
                    <Empty title={data.heroes.length ? 'No matches' : 'No heroes yet'} />
                ) : (
                    <div className="table-wrap">
                        <table className="table is-stack">
                            <thead>
                                <tr>
                                    <th>{header('name', 'Hero')}</th>
                                    <th>{header('industry', 'Industry')}</th>
                                    <th className="num">{header('movies', 'Movies')}</th>
                                    <th className="num">{header('pending', 'In progress')}</th>
                                    <th className="num">{header('cards', 'Cards')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {sorted.map((h) => (
                                    <tr
                                        key={h.id}
                                        className="is-link"
                                        onClick={rowClick(() =>
                                            navigate({ to: '/admin/games/$slug/heroes/$heroId', params: { slug: data.game.slug, heroId: h.id } }),
                                        )}
                                    >
                                        <td>
                                            <Link className="row-link" to="/admin/games/$slug/heroes/$heroId" params={{ slug: data.game.slug, heroId: h.id }}>
                                                {h.name}
                                            </Link>
                                        </td>
                                        <td data-label="Industry" className="muted">
                                            {h.industry}
                                        </td>
                                        <td data-label="Movies" className="num">
                                            {h.movies}
                                        </td>
                                        <td data-label="In progress" className="num">
                                            {h.pendingMovies ? <span className="chip chip-warning">{h.pendingMovies}</span> : <span className="subtle">0</span>}
                                        </td>
                                        <td data-label="Cards" className="num">
                                            {h.cards}
                                            {h.reviewCards > 0 && <span className="chip chip-warning cell-flag">{h.reviewCards} review</span>}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                {sorted.length > 0 && sorted.length !== data.heroes.length && (
                    <div className="table-foot">
                        {sorted.length} of {data.heroes.length} heroes
                    </div>
                )}
            </div>
        </>
    );
}

function TagsTable({ data, readOnly }: { data: Data; readOnly: boolean }) {
    const [q, setQ] = useState('');
    const [editing, setEditing] = useState<{ id: number; name: string } | 'new' | null>(null);
    const { run } = useAction();
    const confirm = useConfirm();
    const filtered = data.tags.filter((t) => t.name.toLowerCase().includes(q.trim().toLowerCase()));
    const getKey = useMemo(() => (t: Data['tags'][number], k: 'name' | 'cards') => (k === 'name' ? t.name : t.cards), []);
    const { sorted, header } = useSort(filtered, 'name', getKey);

    async function remove(tag: { id: number; name: string; cards: number }) {
        const body = tag.cards ? `It is removed from ${tag.cards} card${tag.cards === 1 ? '' : 's'}.` : 'No cards use it.';
        if (await confirm({ title: `Delete "${tag.name}"`, body, confirm: 'Delete tag', danger: true })) {
            await run(() => deleteTag({ data: { gameId: data.game.id, id: tag.id } }), 'Tag deleted');
        }
    }

    return (
        <>
            <div className="toolbar">
                <SearchBox value={q} onChange={setQ} placeholder="Search tags" />
                <div className="toolbar-spacer" />
                {data.can.tags.create && (
                    <button type="button" className="btn" onClick={() => setEditing('new')} disabled={readOnly}>
                        <PixelIcon name="plus" /> New tag
                    </button>
                )}
            </div>
            <div className="panel">
                {sorted.length === 0 ? (
                    <Empty title={data.tags.length ? 'No matches' : 'No tags yet'} />
                ) : (
                    <div className="table-wrap">
                        <table className="table">
                            <thead>
                                <tr>
                                    <th>{header('name', 'Tag')}</th>
                                    <th className="num">{header('cards', 'Cards')}</th>
                                    <th className="actions">
                                        <span className="sr-only">Actions</span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {sorted.map((t) => (
                                    <tr key={t.id}>
                                        <td>
                                            <span className="chip chip-muted">{t.name}</span>
                                        </td>
                                        <td className="num">{t.cards}</td>
                                        <td className="actions">
                                            {data.can.tags.update && !readOnly && (
                                                <button type="button" className="icon-btn" aria-label={`Rename ${t.name}`} onClick={() => setEditing(t)}>
                                                    <PixelIcon name="pencil" />
                                                </button>
                                            )}
                                            {data.can.tags.delete && !readOnly && (
                                                <button type="button" className="icon-btn is-danger" aria-label={`Delete ${t.name}`} onClick={() => remove(t)}>
                                                    <PixelIcon name="trash" />
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
            <TagDialog gameId={data.game.id} tag={editing} onClose={() => setEditing(null)} />
        </>
    );
}

function TagDialog({ gameId, tag, onClose }: { gameId: number; tag: { id: number; name: string } | 'new' | null; onClose: () => void }) {
    const [error, setError] = useState<string | null>(null);
    const { run } = useAction();
    const current = tag && tag !== 'new' ? tag : null;

    async function onSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const name = String(new FormData(e.currentTarget).get('name'));
        setError(null);
        try {
            if (current) await renameTag({ data: { gameId, id: current.id, name } });
            else await createTag({ data: { gameId, name } });
            await run(async () => undefined, current ? 'Tag renamed' : 'Tag added');
            onClose();
        } catch (err) {
            setError(errorMessage(err));
        }
    }

    return (
        <Dialog open={tag !== null} onClose={onClose} title={current ? 'Rename tag' : 'New tag'}>
            {current && <p>Tags are shared, so the new name shows on every card that has it.</p>}
            <form className="form" onSubmit={onSubmit} key={current?.id ?? 'new'}>
                <label className="field">
                    <span>Name</span>
                    <input name="name" defaultValue={current?.name} required maxLength={255} autoComplete="off" />
                </label>
                <FormError error={error} />
                <div className="form-actions">
                    <button type="button" className="btn" onClick={onClose}>
                        Cancel
                    </button>
                    <button type="submit" className="btn btn-primary">
                        {current ? 'Save' : 'Add tag'}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}
