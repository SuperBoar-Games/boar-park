import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { z } from 'zod';
import { deleteCardFile, uploadCardFile } from '~/server/fns/files';
import { deleteCard, getMovie, setCardReview, setCardTags, setMovieFlags } from '~/server/fns/talkies';
import { CardDialog, type CardFields, DownloadMenu } from '~/ui/admin/CardDialog';
import { Empty, formatBytes, PageHeader, useAction, useConfirm, useToast } from '~/ui/admin/kit';
import { PixelIcon } from '~/ui/PixelIcon';

export const Route = createFileRoute('/admin/games/$slug/movies/$movieId')({
    params: { parse: (p) => ({ slug: p.slug, movieId: Number(p.movieId) }), stringify: (p) => ({ slug: p.slug, movieId: String(p.movieId) }) },
    validateSearch: z.object({ view: z.enum(['text', 'images']).optional() }),
    loader: ({ params }) => getMovie({ data: { id: params.movieId } }),
    head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.movie.title ?? 'Movie'} · Superboar` }] }),
    component: MoviePage,
});

type Data = Awaited<ReturnType<typeof getMovie>>;
type Card = Data['cards'][number];

const SLOTS = [
    { type: 1, label: 'Design', accept: undefined },
    { type: 2, label: 'Image', accept: 'image/png,image/jpeg,image/webp' },
    { type: 3, label: 'Print', accept: undefined },
] as const;

function MoviePage() {
    const data = Route.useLoaderData();
    const { viewer } = Route.useRouteContext();
    const { view = 'text' } = Route.useSearch();
    const navigate = useNavigate({ from: Route.fullPath });
    const { run, pending } = useAction();
    const [editing, setEditing] = useState<CardFields | 'new' | null>(null);
    const [zoom, setZoom] = useState<string | null>(null);
    const readOnly = Boolean(viewer.impersonatedBy);
    const { movie } = data;
    const reviewCount = data.cards.filter((c) => c.needReview).length;

    return (
        <>
            <PageHeader
                crumbs={[
                    { label: data.game.name, to: '/admin/games/$slug', params: { slug: data.game.slug } },
                    { label: data.hero.name, to: '/admin/games/$slug/heroes/$heroId', params: { slug: data.game.slug, heroId: data.hero.id } },
                ]}
                title={movie.title}
                description={
                    <span className="tag-list">
                        <span>{data.cards.length} cards</span>
                        {reviewCount > 0 && <span className="chip chip-warning">{reviewCount} to review</span>}
                    </span>
                }
                actions={
                    <>
                        <DownloadMenu href={`/api/download/movie/${movie.id}`} />
                        {data.can.cards.create && (
                            <button type="button" className="btn btn-primary" onClick={() => setEditing('new')} disabled={readOnly || movie.locked}>
                                <PixelIcon name="plus" /> New card
                            </button>
                        )}
                    </>
                }
            />

            <section className="panel lockbar" aria-label="Locks">
                <LockItem
                    locked={movie.locked}
                    label="Cards"
                    on="Locked. Cards can't be added, edited or deleted."
                    off="Open for editing."
                    canToggle={data.can.movie.update && !readOnly}
                    busy={pending}
                    onToggle={() =>
                        run(() => setMovieFlags({ data: { id: movie.id, locked: !movie.locked } }), movie.locked ? 'Cards unlocked' : 'Cards locked')
                    }
                />
                <LockItem
                    locked={movie.filesLocked}
                    label="Files"
                    on="Locked. Files can't be uploaded or deleted."
                    off="Open for uploads."
                    canToggle={data.can.movie.update && !readOnly}
                    busy={pending}
                    onToggle={() =>
                        run(
                            () => setMovieFlags({ data: { id: movie.id, filesLocked: !movie.filesLocked } }),
                            movie.filesLocked ? 'Files unlocked' : 'Files locked',
                        )
                    }
                />
            </section>

            <div className="toolbar">
                <div className="tabs" role="tablist" aria-label="View">
                    {(['text', 'images'] as const).map((v) => (
                        <button
                            key={v}
                            type="button"
                            role="tab"
                            className="tab"
                            aria-selected={view === v}
                            onClick={() => navigate({ search: { view: v === 'text' ? undefined : v }, replace: true })}
                        >
                            {v === 'text' ? 'Text' : 'Images'}
                        </button>
                    ))}
                </div>
            </div>

            {data.cards.length === 0 ? (
                <div className="panel">
                    <Empty title="No cards yet">{movie.locked && <span>Unlock the movie to add cards.</span>}</Empty>
                </div>
            ) : (
                <div className="card-grid">
                    {data.cards.map((c) => (
                        <CardTile key={c.id} card={c} data={data} view={view} readOnly={readOnly} onEdit={() => setEditing(c)} onZoom={setZoom} />
                    ))}
                </div>
            )}

            <CardDialog open={editing !== null} onClose={() => setEditing(null)} card={editing && editing !== 'new' ? editing : undefined} movieId={movie.id} />

            {/* biome-ignore lint/a11y/useKeyWithClickEvents: click anywhere to dismiss; a native modal dialog already closes on Escape */}
            <dialog
                className="lightbox"
                ref={(el) => {
                    if (el && zoom && !el.open) el.showModal();
                }}
                onClose={() => setZoom(null)}
                onClick={() => setZoom(null)}
            >
                {zoom && <img src={zoom} alt="" />}
            </dialog>
        </>
    );
}

function LockItem({
    locked,
    label,
    on,
    off,
    canToggle,
    busy,
    onToggle,
}: {
    locked: boolean;
    label: string;
    on: string;
    off: string;
    canToggle: boolean;
    busy: boolean;
    onToggle: () => void;
}) {
    return (
        <div className={`lock-item${locked ? ' is-locked' : ''}`}>
            <PixelIcon name={locked ? 'lock' : 'unlock'} />
            <div className="lock-text">
                <strong>{label}</strong>
                <span>{locked ? on : off}</span>
            </div>
            {canToggle && (
                <button type="button" className="btn" onClick={onToggle} disabled={busy}>
                    {locked ? 'Unlock' : 'Lock'}
                </button>
            )}
        </div>
    );
}

function CardTile({
    card,
    data,
    view,
    readOnly,
    onEdit,
    onZoom,
}: {
    card: Card;
    data: Data;
    view: 'text' | 'images';
    readOnly: boolean;
    onEdit: () => void;
    onZoom: (url: string) => void;
}) {
    const { run, pending } = useAction();
    const confirm = useConfirm();
    const locked = data.movie.locked;
    const canEdit = data.can.cards.update && !readOnly && !locked;
    const image = card.files.find((f) => f.fileType === 2);

    async function remove() {
        if (await confirm({ title: `Delete ${card.name}`, body: 'The card and its files are deleted.', confirm: 'Delete card', danger: true })) {
            await run(() => deleteCard({ data: { id: card.id } }), 'Card deleted');
        }
    }

    return (
        <article className={`panel tcard${card.needReview ? ' is-review' : ''}`}>
            <header className="tcard-head">
                <span className="tcard-type" data-type={card.type} title={card.type}>
                    {card.type === 'HERO' ? 'H' : card.type === 'VILLAIN' ? 'V' : card.type}
                </span>
                <strong className="tcard-title">{card.name}</strong>
                <div className="tcard-actions">
                    {canEdit && (
                        <>
                            <button
                                type="button"
                                className={`icon-btn${card.needReview ? ' is-on' : ''}`}
                                aria-label={card.needReview ? 'Clear review flag' : 'Flag for review'}
                                title={card.needReview ? 'Clear review flag' : 'Flag for review'}
                                disabled={pending}
                                onClick={() => run(() => setCardReview({ data: { id: card.id, needReview: !card.needReview } }))}
                            >
                                <PixelIcon name="warning" />
                            </button>
                            <button type="button" className="icon-btn" aria-label="Edit" title="Edit" onClick={onEdit}>
                                <PixelIcon name="pencil" />
                            </button>
                        </>
                    )}
                    {data.can.cards.delete && !readOnly && !locked && (
                        <button type="button" className="icon-btn is-danger" aria-label="Delete" title="Delete" onClick={remove}>
                            <PixelIcon name="trash" />
                        </button>
                    )}
                </div>
                {card.callSign && <p className="tcard-sign">{card.callSign}</p>}
            </header>

            {view === 'images' ? (
                image ? (
                    <button type="button" className="tcard-image" onClick={() => onZoom(image.url)} aria-label={`Enlarge ${card.name}`}>
                        <img src={image.url} alt={card.name} loading="lazy" />
                    </button>
                ) : (
                    <div className="tcard-noimage">No image yet</div>
                )
            ) : (
                <div className="tcard-body">
                    <ol>
                        <li>{card.abilityText}</li>
                        {card.abilityText2 && <li>{card.abilityText2}</li>}
                    </ol>
                    <TagEditor card={card} allTags={data.allTags} editable={canEdit} />
                </div>
            )}

            {(data.can.files.create || data.can.files.delete || card.files.length > 0) && <FileSlots card={card} data={data} readOnly={readOnly} />}
        </article>
    );
}

function TagEditor({ card, allTags, editable }: { card: Card; allTags: { id: number; name: string }[]; editable: boolean }) {
    const { run } = useAction();
    const [adding, setAdding] = useState(false);
    const [query, setQuery] = useState('');
    const ref = useRef<HTMLDivElement>(null);
    const current = new Set(card.tags.map((t) => t.id));
    const matches = useMemo(
        () => allTags.filter((t) => !current.has(t.id) && t.name.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 8),
        [allTags, query, current],
    );

    useEffect(() => {
        if (!adding) return;
        const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setAdding(false);
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, [adding]);

    const save = (ids: number[]) => run(() => setCardTags({ data: { id: card.id, tagIds: ids } }));

    return (
        <div className="tag-list">
            {card.tags.map((t) => (
                <span key={t.id} className="chip chip-muted">
                    {t.name}
                    {editable && (
                        <button
                            type="button"
                            className="chip-x"
                            aria-label={`Remove ${t.name}`}
                            onClick={() => save(card.tags.filter((x) => x.id !== t.id).map((x) => x.id))}
                        >
                            ×
                        </button>
                    )}
                </span>
            ))}
            {editable && (
                <div className="tag-picker" ref={ref}>
                    {adding ? (
                        <>
                            <input
                                className="input"
                                autoFocus
                                value={query}
                                placeholder="Find a tag"
                                aria-label="Find a tag"
                                onChange={(e) => setQuery(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Escape') setAdding(false);
                                    if (e.key === 'Enter' && matches[0]) {
                                        e.preventDefault();
                                        void save([...current, matches[0].id]);
                                        setQuery('');
                                        setAdding(false);
                                    }
                                }}
                            />
                            {matches.length > 0 && (
                                <div className="tag-picker-list">
                                    {matches.map((t) => (
                                        <button
                                            key={t.id}
                                            type="button"
                                            onClick={() => {
                                                void save([...current, t.id]);
                                                setQuery('');
                                                setAdding(false);
                                            }}
                                        >
                                            {t.name}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </>
                    ) : (
                        <button type="button" className="chip chip-accent chip-x" onClick={() => setAdding(true)}>
                            + Tag
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}

function FileSlots({ card, data, readOnly }: { card: Card; data: Data; readOnly: boolean }) {
    const { run, pending } = useAction();
    const confirm = useConfirm();
    const toast = useToast();
    const inputs = useRef<Record<number, HTMLInputElement | null>>({});
    const locked = data.movie.filesLocked;
    const canUpload = data.can.files.create && !readOnly && !locked;
    const canDelete = data.can.files.delete && !readOnly && !locked;

    async function upload(type: number, file: File | undefined) {
        if (!file) return;
        if (file.size > 100 * 1024 * 1024) return toast('Files can be up to 100 MB.', true);
        const form = new FormData();
        form.set('cardId', String(card.id));
        form.set('fileType', String(type));
        form.set('file', file);
        await run(() => uploadCardFile({ data: form }), 'File uploaded');
    }

    async function remove(type: number, label: string) {
        if (
            await confirm({
                title: `Delete ${label.toLowerCase()} file`,
                body: `The ${label.toLowerCase()} file of ${card.name} is deleted.`,
                confirm: 'Delete file',
                danger: true,
            })
        ) {
            await run(() => deleteCardFile({ data: { cardId: card.id, fileType: type } }), 'File deleted');
        }
    }

    return (
        <details className="files">
            <summary>
                Files {card.files.length}/3 {locked && '· locked'}
            </summary>
            {SLOTS.map((slot) => {
                const file = card.files.find((f) => f.fileType === slot.type);
                return (
                    <div key={slot.type} className="file-slot">
                        <span className="file-slot-kind">{slot.label}</span>
                        <span className="file-slot-name" title={file ? `${file.originalName} · ${file.uploadedBy}` : undefined}>
                            {file ? (
                                <a href={file.url} target="_blank" rel="noreferrer">
                                    {file.originalName}
                                </a>
                            ) : (
                                <span className="subtle">Empty</span>
                            )}
                        </span>
                        {file && <span className="subtle">{formatBytes(file.sizeBytes)}</span>}
                        {canUpload && (
                            <>
                                <input
                                    ref={(el) => {
                                        inputs.current[slot.type] = el;
                                    }}
                                    type="file"
                                    hidden
                                    accept={slot.accept}
                                    onChange={(e) => {
                                        void upload(slot.type, e.target.files?.[0]);
                                        e.target.value = '';
                                    }}
                                />
                                <button
                                    type="button"
                                    className="icon-btn"
                                    aria-label={file ? `Replace ${slot.label}` : `Upload ${slot.label}`}
                                    title={file ? 'Replace' : 'Upload'}
                                    disabled={pending}
                                    onClick={() => inputs.current[slot.type]?.click()}
                                >
                                    <PixelIcon name="upload" />
                                </button>
                            </>
                        )}
                        {file && canDelete && (
                            <button
                                type="button"
                                className="icon-btn is-danger"
                                aria-label={`Delete ${slot.label}`}
                                title="Delete"
                                onClick={() => remove(slot.type, slot.label)}
                            >
                                <PixelIcon name="trash" />
                            </button>
                        )}
                    </div>
                );
            })}
        </details>
    );
}
