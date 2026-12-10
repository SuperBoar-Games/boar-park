import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { type FormEvent, useMemo, useState } from 'react';
import { z } from 'zod';
import { createMovie, deleteCard, deleteHero, deleteMovie, getHero, setCardReview, setMovieFlags, updateMovie } from '~/server/fns/talkies';
import { CARD_TYPES } from '~/shared/validation';
import { CardDialog, type CardFields, DownloadMenu } from '~/ui/admin/CardDialog';
import { HeroDialog } from '~/ui/admin/HeroDialog';
import { Dialog, Empty, errorMessage, FormError, PageHeader, rowClick, SearchBox, useAction, useConfirm, useSort } from '~/ui/admin/kit';
import { PixelIcon } from '~/ui/PixelIcon';

export const Route = createFileRoute('/admin/games/$slug/heroes/$heroId')({
    params: { parse: (p) => ({ slug: p.slug, heroId: Number(p.heroId) }), stringify: (p) => ({ slug: p.slug, heroId: String(p.heroId) }) },
    validateSearch: z.object({
        view: z.enum(['movies', 'cards']).optional(),
        q: z.string().optional(),
        movie: z.number().optional(),
        type: z.enum(CARD_TYPES).optional(),
        review: z.boolean().optional(),
    }),
    loader: ({ params }) => getHero({ data: { id: params.heroId } }),
    head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.hero.name ?? 'Hero'} · Superboar` }] }),
    component: HeroPage,
});

type Data = Awaited<ReturnType<typeof getHero>>;
type Movie = Data['movies'][number];

function csvCell(v: string | null) {
    const s = v ?? '';
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function HeroPage() {
    const data = Route.useLoaderData();
    const { viewer } = Route.useRouteContext();
    const { view = 'movies' } = Route.useSearch();
    const navigate = useNavigate({ from: Route.fullPath });
    const confirm = useConfirm();
    const { run } = useAction();
    const [editingHero, setEditingHero] = useState(false);
    const readOnly = Boolean(viewer.impersonatedBy);

    async function removeHero() {
        const body = `Its ${data.movies.length} movies, ${data.cards.length} cards and their files are deleted too.`;
        if (await confirm({ title: `Delete ${data.hero.name}`, body, confirm: 'Delete hero', danger: true })) {
            if (await run(() => deleteHero({ data: { id: data.hero.id } }), 'Hero deleted')) {
                await navigate({ to: '/admin/games/$slug', params: { slug: data.game.slug } });
            }
        }
    }

    function exportCsv() {
        const titles = new Map(data.movies.map((m) => [m.id, m.title]));
        const rows = [['movie', 'card_name', 'card_type', 'call_sign', 'ability_text', 'ability_text2']];
        for (const c of data.cards) {
            rows.push([titles.get(c.movieId ?? 0) ?? '', c.name, c.type, c.callSign ?? '', c.abilityText, c.abilityText2 ?? '']);
        }
        const blob = new Blob([rows.map((r) => r.map(csvCell).join(',')).join('\n')], { type: 'text/csv' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${data.hero.name.replace(/[^a-z0-9]+/gi, '_')}_${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(a.href);
    }

    return (
        <>
            <PageHeader
                crumbs={[{ label: data.game.name, to: '/admin/games/$slug', params: { slug: data.game.slug } }]}
                title={data.hero.name}
                description={<span className="chip chip-muted">{data.hero.industry}</span>}
                actions={
                    <>
                        <DownloadMenu
                            href={`/api/download/hero/${data.hero.id}`}
                            extra={
                                <button type="button" className="btn btn-block" onClick={exportCsv}>
                                    Card list (CSV)
                                </button>
                            }
                        />
                        {data.can.hero.update && !readOnly && (
                            <button type="button" className="btn" onClick={() => setEditingHero(true)}>
                                <PixelIcon name="pencil" /> Edit
                            </button>
                        )}
                        {data.can.hero.delete && !readOnly && (
                            <button type="button" className="icon-btn is-danger" onClick={removeHero} aria-label="Delete hero" title="Delete hero">
                                <PixelIcon name="trash" />
                            </button>
                        )}
                    </>
                }
            />

            <div className="tabs" role="tablist" aria-label="View">
                {(['movies', 'cards'] as const).map((v) => (
                    <button
                        key={v}
                        type="button"
                        role="tab"
                        className="tab"
                        aria-selected={view === v}
                        onClick={() => navigate({ search: { view: v === 'movies' ? undefined : v }, replace: true })}
                    >
                        {v === 'movies' ? 'Movies' : 'Cards'}
                        <span className="subtle">{v === 'movies' ? data.movies.length : data.cards.length}</span>
                    </button>
                ))}
            </div>

            {view === 'movies' ? <MoviesView data={data} readOnly={readOnly} /> : <CardsView data={data} readOnly={readOnly} />}

            <HeroDialog
                open={editingHero}
                onClose={() => setEditingHero(false)}
                hero={data.hero}
                gameId={data.game.id}
                gameSlug={data.game.slug}
                industries={[data.hero.industry]}
            />
        </>
    );
}

type MovieKey = 'title' | 'cards' | 'review' | 'status';

function MoviesView({ data, readOnly }: { data: Data; readOnly: boolean }) {
    const navigate = useNavigate({ from: Route.fullPath });
    const { run, pending } = useAction();
    const confirm = useConfirm();
    const [q, setQ] = useState('');
    const [editing, setEditing] = useState<Movie | 'new' | null>(null);
    const filtered = data.movies.filter((m) => m.title.toLowerCase().includes(q.trim().toLowerCase()));
    const getKey = useMemo(
        () => (m: Movie, k: MovieKey) => (k === 'title' ? m.title : k === 'cards' ? m.cards : k === 'review' ? m.reviewCards : m.done ? 1 : 0),
        [],
    );
    const { sorted, header } = useSort(filtered, 'title', getKey);
    const can = data.can.movies;

    async function remove(m: Movie) {
        if (
            await confirm({ title: `Delete ${m.title}`, body: `Its ${m.cards} cards and their files are deleted too.`, confirm: 'Delete movie', danger: true })
        ) {
            await run(() => deleteMovie({ data: { id: m.id } }), 'Movie deleted');
        }
    }

    return (
        <>
            <div className="toolbar">
                <SearchBox value={q} onChange={setQ} placeholder="Search movies" />
                <div className="toolbar-spacer" />
                {can.create && (
                    <button type="button" className="btn btn-primary" onClick={() => setEditing('new')} disabled={readOnly}>
                        <PixelIcon name="plus" /> New movie
                    </button>
                )}
            </div>
            <div className="panel">
                {sorted.length === 0 ? (
                    <Empty title={data.movies.length ? 'No matches' : 'No movies yet'} />
                ) : (
                    <div className="table-wrap">
                        <table className="table is-stack">
                            <thead>
                                <tr>
                                    <th>{header('title', 'Movie')}</th>
                                    <th className="num">{header('cards', 'Cards')}</th>
                                    <th className="num">{header('review', 'To review')}</th>
                                    <th>{header('status', 'Status')}</th>
                                    <th className="actions">
                                        <span className="sr-only">Actions</span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {sorted.map((m) => (
                                    <tr
                                        key={m.id}
                                        className="is-link"
                                        onClick={rowClick(() =>
                                            navigate({ to: '/admin/games/$slug/movies/$movieId', params: { slug: data.game.slug, movieId: m.id } }),
                                        )}
                                    >
                                        <td>
                                            <Link className="row-link" to="/admin/games/$slug/movies/$movieId" params={{ slug: data.game.slug, movieId: m.id }}>
                                                {m.title}
                                            </Link>
                                            <span className="cell-icons cell-flag">
                                                {m.locked && <PixelIcon name="lock" label="Locked" />}
                                                {m.needReview && <PixelIcon name="warning" label="Flagged for review" />}
                                            </span>
                                        </td>
                                        <td data-label="Cards" className="num">
                                            {m.cards}
                                        </td>
                                        <td data-label="To review" className="num">
                                            {m.reviewCards ? <span className="chip chip-warning">{m.reviewCards}</span> : <span className="subtle">0</span>}
                                        </td>
                                        <td data-label="Status">
                                            {m.done ? <span className="chip chip-success">Done</span> : <span className="chip chip-muted">In progress</span>}
                                        </td>
                                        <td className="actions">
                                            {can.update && !readOnly && (
                                                <>
                                                    <button
                                                        type="button"
                                                        className={`icon-btn${m.needReview ? ' is-on' : ''}`}
                                                        aria-label={m.needReview ? 'Clear review flag' : 'Flag for review'}
                                                        title={m.needReview ? 'Clear review flag' : 'Flag for review'}
                                                        disabled={pending || m.locked}
                                                        onClick={() => run(() => setMovieFlags({ data: { id: m.id, needReview: !m.needReview } }))}
                                                    >
                                                        <PixelIcon name="warning" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="icon-btn"
                                                        aria-label="Rename"
                                                        title="Rename"
                                                        disabled={m.locked}
                                                        onClick={() => setEditing(m)}
                                                    >
                                                        <PixelIcon name="pencil" />
                                                    </button>
                                                </>
                                            )}
                                            {data.can.movies.delete && !readOnly && (
                                                <button
                                                    type="button"
                                                    className="icon-btn is-danger"
                                                    aria-label="Delete"
                                                    title="Delete"
                                                    disabled={m.locked}
                                                    onClick={() => remove(m)}
                                                >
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
            <MovieDialog heroId={data.hero.id} movie={editing} onClose={() => setEditing(null)} />
        </>
    );
}

function MovieDialog({ heroId, movie, onClose }: { heroId: number; movie: Movie | 'new' | null; onClose: () => void }) {
    const [error, setError] = useState<string | null>(null);
    const { run } = useAction();
    const current = movie && movie !== 'new' ? movie : null;

    async function onSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const title = String(new FormData(e.currentTarget).get('title'));
        setError(null);
        try {
            if (current) await updateMovie({ data: { id: current.id, title } });
            else await createMovie({ data: { heroId, title } });
            await run(async () => undefined, current ? 'Movie renamed' : 'Movie added');
            onClose();
        } catch (err) {
            setError(errorMessage(err));
        }
    }

    return (
        <Dialog open={movie !== null} onClose={onClose} title={current ? 'Rename movie' : 'New movie'}>
            <form className="form" onSubmit={onSubmit} key={current?.id ?? 'new'}>
                <label className="field">
                    <span>Title</span>
                    <input name="title" defaultValue={current?.title} required maxLength={255} autoComplete="off" />
                </label>
                <FormError error={error} />
                <div className="form-actions">
                    <button type="button" className="btn" onClick={onClose}>
                        Cancel
                    </button>
                    <button type="submit" className="btn btn-primary">
                        {current ? 'Save' : 'Add movie'}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}

type CardKey = 'movie' | 'name' | 'type' | 'callSign';

function CardsView({ data, readOnly }: { data: Data; readOnly: boolean }) {
    const search = Route.useSearch();
    const navigate = useNavigate({ from: Route.fullPath });
    const { run, pending } = useAction();
    const confirm = useConfirm();
    const [editing, setEditing] = useState<CardFields | 'new' | null>(null);
    const movies = useMemo(() => new Map(data.movies.map((m) => [m.id, m])), [data.movies]);
    const set = (patch: Partial<typeof search>) => navigate({ search: (p) => ({ ...p, ...patch }), replace: true });

    const filtered = useMemo(() => {
        const needle = (search.q ?? '').trim().toLowerCase();
        return data.cards.filter(
            (c) =>
                (!search.movie || c.movieId === search.movie) &&
                (!search.type || c.type === search.type) &&
                (!search.review || c.needReview) &&
                (!needle || [c.name, c.callSign, c.abilityText, c.abilityText2].some((s) => s?.toLowerCase().includes(needle))),
        );
    }, [data.cards, search]);
    const getKey = useMemo(
        () => (c: Data['cards'][number], k: CardKey) =>
            k === 'movie' ? (movies.get(c.movieId ?? 0)?.title ?? '') : k === 'name' ? c.name : k === 'type' ? c.type : (c.callSign ?? ''),
        [movies],
    );
    const { sorted, header } = useSort(filtered, 'movie', getKey);
    const can = data.can.cards;

    async function remove(c: { id: number; name: string }) {
        if (await confirm({ title: `Delete ${c.name}`, body: 'The card and its files are deleted.', confirm: 'Delete card', danger: true })) {
            await run(() => deleteCard({ data: { id: c.id } }), 'Card deleted');
        }
    }

    return (
        <>
            <div className="toolbar">
                <SearchBox value={search.q ?? ''} onChange={(v) => set({ q: v || undefined })} placeholder="Search cards and abilities" />
                <select
                    className="select"
                    aria-label="Movie"
                    value={search.movie ?? ''}
                    onChange={(e) => set({ movie: e.target.value ? Number(e.target.value) : undefined })}
                >
                    <option value="">All movies</option>
                    {data.movies.map((m) => (
                        <option key={m.id} value={m.id}>
                            {m.title}
                        </option>
                    ))}
                </select>
                <select
                    className="select"
                    aria-label="Type"
                    value={search.type ?? ''}
                    onChange={(e) => set({ type: (e.target.value || undefined) as (typeof CARD_TYPES)[number] | undefined })}
                >
                    <option value="">All types</option>
                    {CARD_TYPES.map((t) => (
                        <option key={t}>{t}</option>
                    ))}
                </select>
                <label className="check">
                    <input type="checkbox" checked={Boolean(search.review)} onChange={(e) => set({ review: e.target.checked || undefined })} />
                    Needs review
                </label>
                <div className="toolbar-spacer" />
                {can.create && (
                    <button type="button" className="btn btn-primary" onClick={() => setEditing('new')} disabled={readOnly || data.movies.length === 0}>
                        <PixelIcon name="plus" /> New card
                    </button>
                )}
            </div>
            <div className="panel">
                {sorted.length === 0 ? (
                    <Empty title={data.cards.length ? 'No matches' : 'No cards yet'} />
                ) : (
                    <div className="table-wrap">
                        <table className="table is-stack">
                            <thead>
                                <tr>
                                    <th>{header('movie', 'Movie')}</th>
                                    <th>{header('name', 'Card')}</th>
                                    <th>{header('type', 'Type')}</th>
                                    <th>{header('callSign', 'Call sign')}</th>
                                    <th>Ability 1</th>
                                    <th className="actions">
                                        <span className="sr-only">Actions</span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {sorted.map((c) => {
                                    const movie = movies.get(c.movieId ?? 0);
                                    const locked = Boolean(movie?.locked);
                                    return (
                                        <tr key={c.id}>
                                            <td data-label="Movie" className="muted nowrap">
                                                {movie?.title ?? '—'}
                                                {locked && (
                                                    <span className="cell-icons cell-flag">
                                                        <PixelIcon name="lock" label="Locked" />
                                                    </span>
                                                )}
                                            </td>
                                            <td>
                                                <strong>{c.name}</strong>
                                            </td>
                                            <td data-label="Type">
                                                <span className="chip chip-accent">{c.type}</span>
                                            </td>
                                            <td data-label="Call sign" className="clip">
                                                {c.callSign || <span className="subtle">—</span>}
                                            </td>
                                            <td data-label="Ability 1" className="clip" title={c.abilityText}>
                                                {c.abilityText}
                                            </td>
                                            <td className="actions">
                                                {can.update && !readOnly && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            className={`icon-btn${c.needReview ? ' is-on' : ''}`}
                                                            aria-label={c.needReview ? 'Clear review flag' : 'Flag for review'}
                                                            title={c.needReview ? 'Clear review flag' : 'Flag for review'}
                                                            disabled={pending || locked}
                                                            onClick={() => run(() => setCardReview({ data: { id: c.id, needReview: !c.needReview } }))}
                                                        >
                                                            <PixelIcon name="warning" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="icon-btn"
                                                            aria-label="Edit"
                                                            title="Edit"
                                                            disabled={locked}
                                                            onClick={() => setEditing(c)}
                                                        >
                                                            <PixelIcon name="pencil" />
                                                        </button>
                                                    </>
                                                )}
                                                {can.delete && !readOnly && (
                                                    <button
                                                        type="button"
                                                        className="icon-btn is-danger"
                                                        aria-label="Delete"
                                                        title="Delete"
                                                        disabled={locked}
                                                        onClick={() => remove(c)}
                                                    >
                                                        <PixelIcon name="trash" />
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
                {sorted.length > 0 && sorted.length !== data.cards.length && (
                    <div className="table-foot">
                        {sorted.length} of {data.cards.length} cards
                    </div>
                )}
            </div>
            <CardDialog
                open={editing !== null}
                onClose={() => setEditing(null)}
                card={editing && editing !== 'new' ? editing : undefined}
                movies={data.movies.map((m) => ({ id: m.id, title: m.title, locked: m.locked }))}
            />
        </>
    );
}
