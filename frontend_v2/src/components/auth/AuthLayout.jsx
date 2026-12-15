import { Link } from 'react-router-dom';

/**
 * AuthLayout — shared shell for all auth pages.
 * Warm terracotta→rose identity matching the landing: branded header,
 * gradient side panel on desktop, soft card, quiet footer.
 * Children is the page-specific form/content (typically an auth-card).
 *
 * @param {ReactNode} children — the inner auth-card content
 * @param {ReactNode} [cta] — optional nav CTA link (e.g. <Link to="/login">Sign In</Link>)
 */
export default function AuthLayout({ children, cta = <Link to="/login" className="cta-button">Sign In</Link> }) {
  return (
    <div className="auth-shell">
      <div className="bg-mesh" aria-hidden="true">
        <div className="orb orb-1"></div>
        <div className="orb orb-2"></div>
        <div className="orb orb-3"></div>
      </div>

      <nav className="navbar navbar-solid auth-navbar">
        <div className="nav-container">
          <Link to="/" className="logo auth-logo">
            <span className="auth-logo-mark"><i className="fas fa-users"></i></span>
            <span>HobbyBuddy</span>
          </Link>
          {cta && <ul className="nav-menu auth-nav-menu"><li>{cta}</li></ul>}
        </div>
      </nav>

      <main className="auth-page">
        <div className="auth-layout">
          <aside className="auth-aside" aria-hidden="true">
            <span className="auth-aside-pill">
              <span className="auth-aside-dot"></span> Friendships start here
            </span>
            <p className="auth-aside-title">
              Find your people,<br />
              <span>not just profiles.</span>
            </p>
            <p className="auth-aside-copy">
              HobbyBuddy connects you with locals who share your hobbies,
              get your energy, and actually want to show up.
            </p>
            <div className="auth-aside-chips">
              <span>🎸 Music</span>
              <span>🏃 Running</span>
              <span>📸 Photography</span>
              <span>🍳 Cooking</span>
              <span>🥾 Hiking</span>
              <span>🎨 Art</span>
            </div>
            <p className="auth-aside-note">Real people · Real hobbies · Real plans</p>
          </aside>

          <div className="auth-container">
            {children}
          </div>
        </div>
      </main>

      <footer className="auth-footer-bar">
        <div className="auth-footer-links">
          <Link to="/privacy">Privacy Policy</Link>
          <Link to="/terms">Terms of Use</Link>
        </div>
        <p>&copy; {new Date().getFullYear()} HobbyBuddy. Real friendships start here.</p>
      </footer>
    </div>
  );
}
