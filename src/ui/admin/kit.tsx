import { Link, type LinkProps, useRouter } from '@tanstack/react-router';
import { createContext, type MouseEvent, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { BoarMark } from '~/ui/BoarMark';
import { PixelIcon } from '~/ui/PixelIcon';

// ---------- Page header with breadcrumbs ----------

export type Crumb = { label: string; to: LinkProps['to']; params?: LinkProps['params'] };

export function PageHeader({ title, description, actions, crumbs }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; crumbs?: Crumb[] }) {
    return (
        <header className="page-header">
            {crumbs && crumbs.length > 0 && (
                <nav className="crumbs" aria-label="Breadcrumb">
                    {crumbs.map((c) => (
                        <span key={c.label} className="crumb">
                            <Link to={c.to} params={c.params as never}>
                                {c.label}
                            </Link>
                            <PixelIcon name="chevron" />
                        </span>
                    ))}
                </nav>
            )}
            <div className="page-heading">
                <h1 className="page-title">{title}</h1>
                {description && <p className="page-desc">{description}</p>}
            </div>
            {actions && <div className="page-actions">{actions}</div>}
        </header>
    );
}

// ---------- Toasts ----------

type Toast = { id: number; text: string; error: boolean };
const ToastContext = createContext<(text: string, error?: boolean) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
    const [toasts, setToasts] = useState<Toast[]>([]);
    const push = useCallback((text: string, error = false) => {
        const id = Date.now() + Math.random();
        setToasts((t) => [...t.slice(-2), { id, text, error }]);
        setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), error ? 6000 : 3500);
    }, []);
    return (
        <ToastContext.Provider value={push}>
            {children}
            <div className="toasts" role="status" aria-live="polite">
                {toasts.map((t) => (
                    <div key={t.id} className={t.error ? 'toast is-error' : 'toast'}>
                        {t.text}
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
}

export const useToast = () => useContext(ToastContext);

export function errorMessage(error: unknown): string {
    if (error instanceof Error && error.message) return error.message;
    return 'Something went wrong. Try again.';
}

// Runs a server call, shows its error as a toast, then reloads the page data.
// Resolves to { value } on success and null on failure.
export function useAction() {
    const router = useRouter();
    const toast = useToast();
    const [pending, setPending] = useState(false);
    const run = useCallback(
        async <T,>(fn: () => Promise<T>, success?: string): Promise<{ value: T } | null> => {
            setPending(true);
            try {
                const value = await fn();
                if (success) toast(success);
                await router.invalidate();
                return { value };
            } catch (error) {
                toast(errorMessage(error), true);
                return null;
            } finally {
                setPending(false);
            }
        },
        [router, toast],
    );
    return { run, pending };
}

// ---------- Dialog ----------

export function Dialog({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
    const ref = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        if (open && !el.open) el.showModal();
        if (!open && el.open) el.close();
    }, [open]);
    return (
        // biome-ignore lint/a11y/useKeyWithClickEvents: backdrop click only; a native modal dialog already closes on Escape
        <dialog
            ref={ref}
            className="dialog"
            style={wide ? { width: 'min(44rem, calc(100vw - 2rem))' } : undefined}
            onClose={onClose}
            onClick={(e) => e.target === e.currentTarget && onClose()}
        >
            {open && (
                <>
                    <div className="dialog-head">
                        <h2 className="dialog-title">{title}</h2>
                        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
                            <PixelIcon name="close" />
                        </button>
                    </div>
                    <div className="dialog-body">{children}</div>
                </>
            )}
        </dialog>
    );
}

type ConfirmRequest = { title: string; body: ReactNode; confirm: string; danger?: boolean; resolve: (ok: boolean) => void };
const ConfirmContext = createContext<(req: Omit<ConfirmRequest, 'resolve'>) => Promise<boolean>>(async () => false);

export function ConfirmProvider({ children }: { children: ReactNode }) {
    const [req, setReq] = useState<ConfirmRequest | null>(null);
    const ask = useCallback((r: Omit<ConfirmRequest, 'resolve'>) => new Promise<boolean>((resolve) => setReq({ ...r, resolve })), []);
    const close = (ok: boolean) => {
        req?.resolve(ok);
        setReq(null);
    };
    return (
        <ConfirmContext.Provider value={ask}>
            {children}
            <Dialog open={req !== null} onClose={() => close(false)} title={req?.title ?? ''}>
                <p>{req?.body}</p>
                <div className="form-actions">
                    <button type="button" className="btn" onClick={() => close(false)}>
                        Cancel
                    </button>
                    <button type="button" className={req?.danger ? 'btn btn-danger' : 'btn btn-primary'} onClick={() => close(true)} autoFocus>
                        {req?.confirm}
                    </button>
                </div>
            </Dialog>
        </ConfirmContext.Provider>
    );
}

export const useConfirm = () => useContext(ConfirmContext);

// ---------- Small pieces ----------

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
    return (
        <div className="empty">
            <BoarMark className="empty-mark" />
            <strong>{title}</strong>
            {children}
        </div>
    );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
    return (
        <label className="search">
            <PixelIcon name="search" />
            <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
        </label>
    );
}

export function FormError({ error }: { error: string | null }) {
    return error ? (
        <p className="form-error" role="alert">
            {error}
        </p>
    ) : null;
}

// Mouse shortcut for a table row whose first cell holds the real link; clicks on the row's
// own buttons and links are left to them.
export function rowClick(go: () => void) {
    return (e: MouseEvent<HTMLTableRowElement>) => {
        if ((e.target as Element).closest('a, button, input, select, label')) return;
        go();
    };
}

export function timeAgo(date: Date | string | null): string {
    if (!date) return '—';
    const d = new Date(date);
    const s = Math.round((Date.now() - d.getTime()) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    if (s < 7 * 86400) return `${Math.floor(s / 86400)}d ago`;
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatBytes(n: number | null): string {
    if (!n) return '';
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
    return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

// ---------- Sorting ----------

export function useSort<T, K extends string>(rows: T[], initial: NoInfer<K>, get: (row: T, key: K) => string | number | null) {
    const [sort, setSort] = useState<{ key: K; dir: 1 | -1 }>({ key: initial, dir: 1 });
    const sorted = useMemo(() => {
        const copy = [...rows];
        copy.sort((a, b) => {
            const x = get(a, sort.key) ?? '';
            const y = get(b, sort.key) ?? '';
            const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
            return c * sort.dir;
        });
        return copy;
    }, [rows, sort, get]);
    const header = (key: K, label: string) => (
        <button type="button" onClick={() => setSort((s) => ({ key, dir: s.key === key ? (-s.dir as 1 | -1) : 1 }))} aria-label={`Sort by ${label}`}>
            {label}
            {sort.key === key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}
        </button>
    );
    return { sorted, header };
}

// Display form of a stored identifier: "card_editor" → "Card editor"
export function humanize(name: string): string {
    const words = name.replace(/_/g, ' ');
    return words.charAt(0).toUpperCase() + words.slice(1);
}

export function StatusChip({ status }: { status: string }) {
    const cls = status === 'active' ? 'chip chip-success' : status === 'pending' ? 'chip chip-warning' : 'chip chip-muted';
    return <span className={cls}>{humanize(status)}</span>;
}

export function RoleChip({ role, gameName }: { role: string; gameName?: string | null }) {
    return <span className={role === 'admin' ? 'chip chip-violet' : 'chip chip-accent'}>{gameName ? `${humanize(role)} · ${gameName}` : humanize(role)}</span>;
}
