import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';

/**
 * Shared Navbar — desktop links + mobile bottom tab bar.
 * Mobile primary destinations live in the tab bar (Home, Discover,
 * Events, Messages, Profile); secondary ones (Matches, Invite, Help,
 * Sign out) stay in the header menu. No Admin in the consumer menu.
 */
const TABS = [
  { to: '/dashboard', label: 'Home', icon: 'fa-house' },
  { to: '/discover', label: 'Discover', icon: 'fa-compass' },
  { to: '/events', label: 'Events', icon: 'fa-ticket' },
  { to: '/messages', label: 'Messages', icon: 'fa-comment-dots' },
];

export default function Navbar({ brandLink = '/dashboard', showLinks }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const userName = localStorage.getItem('userName') || 'Buddy';
  const initial = userName[0]?.toUpperCase() || '?';

  const defaultLinks = [
    { to: '/dashboard', label: 'Feed', icon: 'fa-house' },
    { to: '/discover', label: 'Discover', icon: 'fa-compass' },
    { to: '/matches', label: 'Matches', icon: 'fa-heart' },
    { to: '/messages', label: 'Messages', icon: 'fa-comment-dots' },
    { to: '/events', label: 'Events', icon: 'fa-ticket' },
    { to: '/invite', label: 'Invite', icon: 'fa-envelope-open-text' },
    { to: '/profile', label: 'Profile', icon: 'fa-user' },
  ];
  const links = showLinks || defaultLinks;
  const isActive = (path) => location.pathname === path;
  const close = () => setMobileOpen(false);

  const handleSignOut = () => {
    close();
    logout();
    navigate('/login');
  };

  return (
    <>
      <nav className="navbar navbar-solid">
        <div className="nav-container">
          <Link to={brandLink} className="logo" onClick={close}>
            <i className="fas fa-users"></i><span>HobbyBuddy</span>
          </Link>

          <ul className={`nav-menu${mobileOpen ? ' active' : ''}`}>
            {links.map(link => (
              <li key={link.to}>
                <Link to={link.to} className={isActive(link.to) ? 'active' : ''} onClick={close}>
                  {link.icon && <i className={`fas ${link.icon}`} aria-hidden="true"></i>}
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <Link to="/help" className={isActive('/help') ? 'active' : ''} onClick={close}>
                <i className="fas fa-circle-question" aria-hidden="true"></i>Help
              </Link>
            </li>
            <li>
              <a href="/login" onClick={(e) => { e.preventDefault(); handleSignOut(); }}>
                <i className="fas fa-right-from-bracket" aria-hidden="true"></i>Sign out
              </a>
            </li>
          </ul>

          <div className="hb-header-actions">
            <h1
              style={{ margin: 0, padding: 0, fontSize: 'inherit', lineHeight: 0, cursor: 'pointer' }}
              onClick={() => { close(); navigate('/matches'); }}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); close(); navigate('/matches'); } }}
            >
              <div className="hb-header-bell" role="link" tabIndex={0} aria-label="Matches and requests">
                <i className="fas fa-heart" aria-hidden="true"></i>
              </div>
            </h1>
            <Link to="/profile" className="hb-header-avatar" aria-label="Your profile">
              {initial}
            </Link>
            <button
              className={`hamburger${mobileOpen ? ' active' : ''}`}
              onClick={() => setMobileOpen(o => !o)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileOpen}
            >
              <span></span><span></span><span></span>
            </button>
          </div>
        </div>
      </nav>

      {mobileOpen && (
        <div onClick={close} style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 999, background: 'rgba(0,0,0,0.3)' }} />
      )}

      <nav className="hb-tabbar" aria-label="Primary">
        {TABS.map(tab => (
          <Link key={tab.to} to={tab.to} className={`hb-tab${isActive(tab.to) ? ' active' : ''}`} aria-current={isActive(tab.to) ? 'page' : undefined}>
            <i className={`fas ${tab.icon}`} aria-hidden="true"></i>
            {tab.label}
          </Link>
        ))}
        <Link to="/profile" className={`hb-tab${isActive('/profile') ? ' active' : ''}`} aria-current={isActive('/profile') ? 'page' : undefined}>
          <span className="hb-tab-avatar" aria-hidden="true">{initial}</span>
          Profile
        </Link>
      </nav>
    </>
  );
}
