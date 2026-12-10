import { useState } from 'react';
import { humanize } from './kit';

type Option = { id: number; name: string };

// Role + game pickers. Admin is global; every other role applies to one game.
export function RoleFields({ roles, games }: { roles: Option[]; games: Option[] }) {
    const [roleId, setRoleId] = useState('');
    const isAdminRole = roles.find((r) => String(r.id) === roleId)?.name === 'admin';
    return (
        <div className="form-row">
            <label className="field">
                <span>Role</span>
                <select name="roleId" required value={roleId} onChange={(e) => setRoleId(e.target.value)}>
                    <option value="" disabled>
                        Choose…
                    </option>
                    {roles.map((r) => (
                        <option key={r.id} value={r.id}>
                            {humanize(r.name)}
                        </option>
                    ))}
                </select>
            </label>
            <label className="field">
                <span>Game</span>
                <select name="gameId" required={!isAdminRole} disabled={isAdminRole} defaultValue="">
                    <option value="">{isAdminRole ? 'All games' : 'Choose…'}</option>
                    {games.map((g) => (
                        <option key={g.id} value={g.id}>
                            {g.name}
                        </option>
                    ))}
                </select>
            </label>
        </div>
    );
}

export function readRoleFields(form: FormData) {
    const game = form.get('gameId');
    return { roleId: Number(form.get('roleId')), gameId: game ? Number(game) : null };
}
