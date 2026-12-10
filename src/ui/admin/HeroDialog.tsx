import { useNavigate } from '@tanstack/react-router';
import { type FormEvent, useState } from 'react';
import { createHero, updateHero } from '~/server/fns/talkies';
import { Dialog, errorMessage, FormError, useAction } from './kit';

type Hero = { id: number; name: string; industry: string };

export function HeroDialog({
    open,
    onClose,
    hero,
    gameId,
    gameSlug,
    industries,
}: {
    open: boolean;
    onClose: () => void;
    hero?: Hero;
    gameId: number;
    gameSlug: string;
    industries: string[];
}) {
    const [error, setError] = useState<string | null>(null);
    const { run } = useAction();
    const navigate = useNavigate();

    async function onSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const data = { name: String(form.get('name')), industry: String(form.get('industry')) };
        setError(null);
        try {
            if (hero) {
                await updateHero({ data: { ...data, id: hero.id } });
                await run(async () => undefined, 'Hero saved');
                onClose();
            } else {
                const { id } = await createHero({ data: { ...data, gameId } });
                onClose();
                await navigate({ to: '/admin/games/$slug/heroes/$heroId', params: { slug: gameSlug, heroId: id } });
            }
        } catch (err) {
            setError(errorMessage(err));
        }
    }

    return (
        <Dialog open={open} onClose={onClose} title={hero ? 'Edit hero' : 'New hero'}>
            <form className="form" onSubmit={onSubmit} key={hero?.id ?? 'new'}>
                <label className="field">
                    <span>Name</span>
                    <input name="name" defaultValue={hero?.name} required maxLength={255} autoComplete="off" />
                </label>
                <label className="field">
                    <span>Industry</span>
                    <input name="industry" defaultValue={hero?.industry} required maxLength={50} list="industries" autoComplete="off" />
                    <span className="field-hint">Pick one from the list or type a new one.</span>
                    <datalist id="industries">
                        {industries.map((i) => (
                            <option key={i} value={i} />
                        ))}
                    </datalist>
                </label>
                <FormError error={error} />
                <div className="form-actions">
                    <button type="button" className="btn" onClick={onClose}>
                        Cancel
                    </button>
                    <button type="submit" className="btn btn-primary">
                        {hero ? 'Save' : 'Add hero'}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}
