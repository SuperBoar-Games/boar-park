import { PixelIcon } from './PixelIcon';

export const THEME_KEY = 'theme';

// Runs inline in <head> before first paint so a saved choice never flashes the
// other scheme. Old admin builds stored 'slate-dark' / 'slate-light'.
export const themeBootScript = `(() => {
  try {
    const saved = localStorage.getItem('${THEME_KEY}');
    const theme = saved === 'slate-dark' ? 'dark' : saved === 'slate-light' ? 'light' : saved;
    if (theme === 'light' || theme === 'dark') {
      document.documentElement.dataset.theme = theme;
      localStorage.setItem('${THEME_KEY}', theme);
    }
  } catch {}
})();`;

function currentTheme(): 'light' | 'dark' {
    const set = document.documentElement.dataset.theme;
    if (set === 'light' || set === 'dark') return set;
    return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function ThemeToggle() {
    const toggle = () => {
        const next = currentTheme() === 'dark' ? 'light' : 'dark';
        document.documentElement.dataset.theme = next;
        try {
            localStorage.setItem(THEME_KEY, next);
        } catch {
            // Private mode: the switch still applies for this page view.
        }
    };

    return (
        <button type="button" className="theme-toggle" onClick={toggle} aria-label="Switch light or dark theme">
            <PixelIcon name="theme" size={18} />
        </button>
    );
}
