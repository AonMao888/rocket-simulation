import { useTheme } from '../hooks/useTheme.js';

/** Sun/moon switch, persisted through useTheme. */
export default function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const light = theme === 'light';
  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm react-icon-btn"
      onClick={toggle}
      aria-label={light ? 'Switch to dark mode' : 'Switch to light mode'}
      title={light ? 'Dark mode' : 'Light mode'}
    >
      {light ? '☾' : '☀'}
    </button>
  );
}
