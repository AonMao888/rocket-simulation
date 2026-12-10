import { Link, NavLink, Outlet } from 'react-router-dom';
import LanBadge from './LanBadge.jsx';
import ThemeToggle from './ThemeToggle.jsx';

const NAV = [
  { to: '/', label: 'Portal', end: true },
  { to: '/rules', label: 'Rules' },
  { to: '/studio', label: 'Studio' },
  { to: '/judge', label: 'Judge' },
  { to: '/display', label: 'Display' },
  { to: '/tutorial', label: 'Flight School' }
];

/** Shared app shell: top bar + routed page content. */
export default function Layout() {
  return (
    <div className="react-shell">
      <header className="topbar">
        <Link className="brand" to="/" aria-label="Orbital Forge home">
          <span className="brand-mark react-brand-mark">🚀</span>
          <span className="brand-text">
            <b>ORBITAL FORGE</b>
            <span>REACT CONSOLE</span>
          </span>
        </Link>
        <div className="spacer" />
        <nav className="top-nav" aria-label="Primary">
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className="nav-link">
              {item.label}
            </NavLink>
          ))}
        </nav>
        <LanBadge />
        <ThemeToggle />
      </header>
      <main className="react-main">
        <Outlet />
      </main>
    </div>
  );
}
