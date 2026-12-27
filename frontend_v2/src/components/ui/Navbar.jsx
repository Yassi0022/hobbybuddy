import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';
import { API_BASE_URL } from '../../utils/constants';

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
  const menuRef = useRef(null);
  const burgerRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { logout, token, authFetch } = useAuth();
  // Qualitative unread dots only — never a low counter. A dot says
  // "something new" without advertising how quiet the app still is.
  const [hasUnreadMessages, setHasUnreadMessages] = useState(false);
  const [hasPendingRequests, setHasPendingRequests] = useState(false);
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(false);

  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;
    const check = async () => {
      try {
        const [convRes, reqRes, notifRes] = await Promise.all([
          authFetch(`${API_BASE_URL}/api/messages/conversations`),
          authFetch(`${API_BASE_URL}/api/match-requests`),
          authFetch(`${API_BASE_URL}/api/notifications`),
        ]);
        if (notifRes.ok) {
          const data = await notifRes.json().catch(() => ({}));
          setHasUnreadNotifications(Boolean(data.hasUnread));
        }
        if (cancelled) return;
        if (convRes.ok) {
          const data = await convRes.json().catch(() => ({}));
          const convs = data.conversations || data || [];
          setHasUnreadMessages(Array.isArray(convs)
            && convs.some((c) => Number(c.unreadCount || 0) > 0));
        }
        if (reqRes.ok) {
          const data = await reqRes.json().catch(() => ({}));
          const reqs = data.matchRequests || [];
          setHasPendingRequests(reqs.some(
            (r) => r.status === 'PENDING' && r.role === 'candidate'));
        }
      } catch { /* dots are best-effort */ }
    };
    check();
    const timer = setInterval(check, 60000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [token, authFetch, location.pathname]);

  const dotFor = (to) => {
    if (to === '/messages' && hasUnreadMessages) return 'Nuovi messaggi';
    if (to === '/matches' && hasPendingRequests) return 'Nuove richieste';
    if (to === '/notifications' && hasUnreadNotifications) return 'Nuove notifiche';
    return null;
  };
  const userName = localStorage.getItem('userName') || 'Buddy';
  const initial = userName[0]?.toUpperCase() || '?';

  const defaultLinks = [
    { to: '/dashboard', label: 'Feed', icon: 'fa-house' },
    { to: '/discover', label: 'Discover', icon: 'fa-compass' },
    { to: '/matches', label: 'Matches', icon: 'fa-heart' },
    { to: '/messages', label: 'Messages', icon: 'fa-comment-dots' },
    { to: '/events', label: 'Events', icon: 'fa-ticket' },
    { to: '/notifications', label: 'Notifiche', icon: 'fa-bell' },
    { to: '/invite', label: 'Invite', icon: 'fa-envelope-open-text' },
    { to: '/profile', label: 'Profile', icon: 'fa-user' },
  ];
  const links = showLinks || defaultLinks;
  const isActive = (path) => location.pathname === path;
  const close = () => setMobileOpen(false);

  // Floating Warm Card: Escape closes and returns focus to the burger;
  // opening moves focus to the first menu link.
  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') { close(); burgerRef.current?.focus(); }
    };
    document.addEventListener('keydown', onKey);
    menuRef.current?.querySelector('a')?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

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

          <ul id="hb-floating-menu" ref={menuRef} className={`nav-menu hb-floating-menu${mobileOpen ? ' active' : ''}`} aria-label="Menu">
            <li className="hb-menu-profile" aria-hidden="true">
              <span className="hb-menu-avatar">{initial}</span>
              <span className="hb-menu-greeting">
                <strong>Ciao, {userName}</strong>
                <small>Find your people</small>
              </span>
            </li>
            {links.map(link => (
              <li key={link.to}>
                <Link to={link.to} className={isActive(link.to) ? 'active' : ''} aria-current={isActive(link.to) ? 'page' : undefined} onClick={close}>
                  {link.icon && <i className={`fas ${link.icon}`} aria-hidden="true"></i>}
                  {link.label}
                  {dotFor(link.to) && (
                    <span className="hb-nav-dot" role="img" aria-label={dotFor(link.to)} />
                  )}
                </Link>
              </li>
            ))}
            <li>
              <Link to="/help" className={isActive('/help') ? 'active' : ''} aria-current={isActive('/help') ? 'page' : undefined} onClick={close}>
                <i className="fas fa-circle-question" aria-hidden="true"></i>Help
              </Link>
            </li>
            <li>
              <a href="/login" onClick={(e) => { e.preventDefault(); handleSignOut(); }}>
                <i className="fas fa-right-from-bracket" aria-hidden="true"></i>Sign out
              </a>
            </li>
            <li className="hb-menu-brand" aria-hidden="true">HobbyBuddy</li>
          </ul>

          <div className="hb-header-actions">
            <h1
              style={{ margin: 0, padding: 0, fontSize: 'inherit', lineHeight: 0, cursor: 'pointer' }}
              onClick={() => { close(); navigate('/matches'); }}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); close(); navigate('/matches'); } }}
            >
              <div className="hb-header-bell" role="link" tabIndex={0}
                aria-label={hasPendingRequests ? 'Matches and requests — nuove richieste' : 'Matches and requests'}>
                <i className="fas fa-heart" aria-hidden="true"></i>
                {hasPendingRequests && <span className="hb-nav-dot hb-nav-dot-heart" aria-hidden="true" />}
              </div>
            </h1>
            <Link to="/profile" className="hb-header-avatar" aria-label="Your profile">
              {initial}
            </Link>
            <button
              ref={burgerRef}
              className={`hamburger${mobileOpen ? ' active' : ''}`}
              onClick={() => setMobileOpen(o => !o)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileOpen}
              aria-controls="hb-floating-menu"
              aria-haspopup="true"
            >
              <span></span><span></span><span></span>
            </button>
          </div>
        </div>
      </nav>

      {mobileOpen && (
        <div onClick={close} style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 999, background: 'rgba(26,26,46,0.12)' }} />
      )}

      <nav className="hb-tabbar" aria-label="Primary">
        {TABS.map(tab => (
          <Link key={tab.to} to={tab.to} className={`hb-tab${isActive(tab.to) ? ' active' : ''}`} aria-current={isActive(tab.to) ? 'page' : undefined}>
            <i className={`fas ${tab.icon}`} aria-hidden="true"></i>
            {tab.label}
            {dotFor(tab.to) && (
              <span className="hb-nav-dot hb-nav-dot-tab" role="img" aria-label={dotFor(tab.to)} />
            )}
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
