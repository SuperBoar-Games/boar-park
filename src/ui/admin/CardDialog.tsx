import { type FormEvent, type ReactNode, useState } from 'react';
import { createCard, updateCard } from '~/server/fns/talkies';
import { CARD_TYPES, type CardType } from '~/shared/validation';
import { PixelIcon } from '~/ui/PixelIcon';
import { Dialog, errorMessage, FormError, useAction } from './kit';

export type CardFields = {
    id: number;
    name: string;
    type: CardType;
    callSign: string | null;
    abilityText: string;
    abilityText2: string | null;
    movieId?: number | null;
};

// Edit an existing card, or create one in `movieId` (or in a movie picked from `movies`).
export function CardDialog({
    open,
    onClose,
    card,
    movieId,
    movies,
}: {
    open: boolean;
    onClose: () => void;
    card?: CardFields;
    movieId?: number;
    movies?: { id: number; title: string; locked: boolean }[];
}) {
    const [error, setError] = useState<string | null>(null);
    const { run } = useAction();

    async function onSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const fields = {
            name: String(form.get('name')),
            type: String(form.get('type')) as CardType,
            callSign: String(form.get('callSign')),
            abilityText: String(form.get('abilityText')),
            abilityText2: String(form.get('abilityText2')),
        };
        setError(null);
        try {
            if (card) await updateCard({ data: { ...fields, id: card.id } });
            else await createCard({ data: { ...fields, movieId: movieId ?? Number(form.get('movieId')) } });
            await run(async () => undefined, card ? 'Card saved' : 'Card added');
            onClose();
        } catch (err) {
            setError(errorMessage(err));
        }
    }

    return (
        <Dialog open={open} onClose={onClose} title={card ? 'Edit card' : 'New card'} wide>
            <form className="form" onSubmit={onSubmit} key={card?.id ?? 'new'}>
                {!card && movieId === undefined && movies && (
                    <label className="field">
                        <span>Movie</span>
                        <select name="movieId" required defaultValue="">
                            <option value="" disabled>
                                Choose…
                            </option>
                            {movies.map((m) => (
                                <option key={m.id} value={m.id} disabled={m.locked}>
                                    {m.title}
                                    {m.locked ? ' (locked)' : ''}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
                <div className="form-row">
                    <label className="field">
                        <span>Name</span>
                        <input name="name" defaultValue={card?.name} required maxLength={255} autoComplete="off" />
                    </label>
                    <label className="field">
                        <span>Type</span>
                        <select name="type" defaultValue={card?.type ?? 'HERO'}>
                            {CARD_TYPES.map((t) => (
                                <option key={t}>{t}</option>
                            ))}
                        </select>
                    </label>
                </div>
                <label className="field">
                    <span>Call sign</span>
                    <input name="callSign" defaultValue={card?.callSign ?? ''} maxLength={2000} autoComplete="off" />
                    <span className="field-hint">Optional.</span>
                </label>
                <label className="field">
                    <span>Ability 1</span>
                    <textarea name="abilityText" defaultValue={card?.abilityText} required maxLength={5000} />
                </label>
                <label className="field">
                    <span>Ability 2</span>
                    <textarea name="abilityText2" defaultValue={card?.abilityText2 ?? ''} maxLength={5000} />
                    <span className="field-hint">Optional.</span>
                </label>
                <FormError error={error} />
                <div className="form-actions">
                    <button type="button" className="btn" onClick={onClose}>
                        Cancel
                    </button>
                    <button type="submit" className="btn btn-primary">
                        {card ? 'Save' : 'Add card'}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}

export function DownloadMenu({ href, extra }: { href: string; extra?: ReactNode }) {
    const [open, setOpen] = useState(false);
    const [types, setTypes] = useState<number[]>([1, 2, 3]);
    const toggle = (t: number) => setTypes((s) => (s.includes(t) ? s.filter((x) => x !== t) : [...s, t].sort()));
    return (
        <div className="popover">
            <button type="button" className="btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
                <PixelIcon name="download" /> Export
            </button>
            {open && (
                <div className="popover-panel">
                    <span className="panel-title">Card files</span>
                    {[
                        [1, 'Design'],
                        [2, 'Image'],
                        [3, 'Print'],
                    ].map(([t, label]) => (
                        <label key={t} className="check">
                            <input type="checkbox" checked={types.includes(t as number)} onChange={() => toggle(t as number)} />
                            {label}
                        </label>
                    ))}
                    <a
                        className={`btn btn-primary btn-block${types.length ? '' : ' is-disabled'}`}
                        href={types.length ? `${href}?types=${types.join(',')}` : undefined}
                        aria-disabled={!types.length}
                        download
                        onClick={() => setOpen(false)}
                    >
                        Download ZIP
                    </a>
                    {extra}
                </div>
            )}
        </div>
    );
}
