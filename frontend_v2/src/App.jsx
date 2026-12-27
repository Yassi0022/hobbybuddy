import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext';
import UpdateBanner from './components/ui/UpdateBanner';
import InstallPrompt from './components/ui/InstallPrompt';
import ErrorBoundary from './ErrorBoundary';
import Landing from './pages/Landing';
import { trackFunnel } from './utils/funnel';
// Route-level code-splitting: Landing stays in the initial bundle, every
// other page is lazy-loaded so the first chunk stays under the 500 kB warning.
// The loaders are named (not inline) so the idle preloader below can reuse
// the exact same dynamic imports.
const loadLogin = () => import('./pages/Login');
const loadRegister = () => import('./pages/Register');
const loadQuiz = () => import('./pages/Quiz');
const loadDashboard = () => import('./pages/Dashboard');
const loadDiscoverPage = () => import('./pages/DiscoverPage');
const loadEventsPage = () => import('./pages/EventsPage');
const loadEventDetail = () => import('./pages/EventDetail');
const loadProfile = () => import('./pages/Profile');
const loadPrivacy = () => import('./pages/Privacy');
const loadTerms = () => import('./pages/Terms');
const loadMessagesPage = () => import('./pages/MessagesPage');
const loadProfileView = () => import('./pages/ProfileView');
const loadMatchesPage = () => import('./pages/MatchesPage');
const loadVerifyEmail = () => import('./pages/VerifyEmail');
const loadForgotPassword = () => import('./pages/ForgotPassword');
const loadResetPassword = () => import('./pages/ResetPassword');
const loadFAQ = () => import('./pages/FAQ');
const loadHelp = () => import('./pages/Help');
const loadContact = () => import('./pages/Contact');
const loadCookiePolicy = () => import('./pages/CookiePolicy');
const loadNotFound = () => import('./pages/NotFound');
const loadInviteFriends = () => import('./pages/InviteFriends');
const loadWelcomeTour = () => import('./pages/WelcomeTour');
const loadPublicProfile = () => import('./pages/PublicProfile');
const loadNotifications = () => import('./pages/Notifications');
const loadAdminReports = () => import('./pages/AdminReports');
const Login = lazy(loadLogin);
const Register = lazy(loadRegister);
const Quiz = lazy(loadQuiz);
const Dashboard = lazy(loadDashboard);
const DiscoverPage = lazy(loadDiscoverPage);
const EventsPage = lazy(loadEventsPage);
const EventDetail = lazy(loadEventDetail);
const Profile = lazy(loadProfile);
const Privacy = lazy(loadPrivacy);
const Terms = lazy(loadTerms);
const MessagesPage = lazy(loadMessagesPage);
const ProfileView = lazy(loadProfileView);
const MatchesPage = lazy(loadMatchesPage);
const VerifyEmail = lazy(loadVerifyEmail);
const ForgotPassword = lazy(loadForgotPassword);
const ResetPassword = lazy(loadResetPassword);
const FAQ = lazy(loadFAQ);
const Help = lazy(loadHelp);
const Contact = lazy(loadContact);
const CookiePolicy = lazy(loadCookiePolicy);
const NotFound = lazy(loadNotFound);
const InviteFriends = lazy(loadInviteFriends);
const WelcomeTour = lazy(loadWelcomeTour);
const PublicProfile = lazy(loadPublicProfile);
const Notifications = lazy(loadNotifications);
const AdminReports = lazy(loadAdminReports);
const PAGE_LOADERS = [
  loadLogin, loadRegister, loadQuiz, loadDashboard, loadDiscoverPage,
  loadEventsPage, loadEventDetail, loadProfile, loadPrivacy, loadTerms, loadMessagesPage,
  loadProfileView, loadMatchesPage, loadVerifyEmail, loadForgotPassword,
  loadResetPassword, loadFAQ, loadHelp, loadContact, loadCookiePolicy,
  loadNotFound, loadInviteFriends, loadWelcomeTour, loadPublicProfile, loadNotifications, loadAdminReports,
];
import './styles/variables.css';
import './styles/components.css';
import './styles/layout.css';
import './styles/pages.css';
import './styles/responsive.css';
import './styles/overrides.css';
import './styles/auth.css';
import './styles/social.css';
import './styles/identity.css';

const PAGE_TITLES = {
  '/': 'HobbyBuddy',
  '/login': 'Login',
  '/register': 'Register',
  '/quiz': 'Quiz',
  '/dashboard': 'Dashboard',
  '/discover': 'Discover',
  '/matches': 'Matches',
  '/events': 'Events',
  '/messages': 'Messages',
  '/profile': 'Profile',
  '/invite': 'Invite friends',
  '/welcome-tour': 'Welcome tour',
  '/faq': 'FAQ',
  '/help': 'Help',
  '/contact': 'Contact',
};

function PageFallback() {
  // Name the destination: a bare spinner under the previous page's
  // identical shell reads as "still on the old page". The label makes it
  // obvious a new page is loading.
  const path = window.location.pathname;
  const title = PAGE_TITLES[path]
    || (path.startsWith('/profile/') ? 'Profile'
      : path.startsWith('/events/') ? 'Evento' : 'HobbyBuddy');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, justifyContent: 'center', alignItems: 'center', minHeight: '100vh' }} role="status" aria-label={`Loading ${title}`}>
      <div className="spinner-border"></div>
      <span style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>Loading {title}…</span>
    </div>
  );
}

function App() {
  // Preload the lazy page chunks when the browser is idle: without this,
  // the first navigation to a page suspends on the chunk load, and React
  // keeps showing the PREVIOUS page under the new URL until the chunk
  // arrives — the "stale content flash" the tour saw after every
  // navigation. With the chunks cached, navigation mounts the new page
  // at once (its own data spinner still applies — cold backend).
  useEffect(() => {
    if (window.location.pathname === '/') trackFunnel('landing_visit');
    // Batch3 invite landing: a tracked invite token (?token= on /quiz or
    // /events/:id) is kept for registration, wherever the friend lands.
    try {
      const inviteToken = new URLSearchParams(window.location.search).get('token');
      if (inviteToken) sessionStorage.setItem('hb_invite_token', inviteToken);
    } catch { /* private mode */ }
    const preload = () => {
      PAGE_LOADERS.forEach((load) => { load().catch(() => {}); });
    };
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      const id = window.requestIdleCallback(preload, { timeout: 5000 });
      return () => window.cancelIdleCallback(id);
    }
    const t = setTimeout(preload, 2000);
    return () => clearTimeout(t);
  }, []);

  return (
    <AuthProvider>
      <BrowserRouter>
        <UpdateBanner />
        <InstallPrompt />
        <Toaster
          position="top-center"
          toastOptions={{
            duration: 3000,
            style: {
              borderRadius: 12,
              padding: '12px 20px',
              fontSize: '0.9rem',
              fontWeight: 600,
              boxShadow: '0 8px 30px rgba(0,0,0,0.12)',
            },
            success: {
              iconTheme: { primary: '#16a34a', secondary: '#fff' },
              style: { background: '#f0fdf4', color: '#15803d' },
            },
            error: {
              iconTheme: { primary: '#dc2626', secondary: '#fff' },
              style: { background: '#fef2f2', color: '#b91c1c' },
            },
          }}
        />
        <ErrorBoundary>
        <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/quiz" element={<Quiz />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/discover" element={<DiscoverPage />} />
          <Route path="/matches" element={<MatchesPage />} />
          <Route path="/events" element={<EventsPage />} />
          <Route path="/events/:id" element={<EventDetail />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/profile/:id" element={<ProfileView />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/messages" element={<MessagesPage />} />
          <Route path="/verify" element={<VerifyEmail />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/faq" element={<FAQ />} />
          <Route path="/help" element={<Help />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/cookie-policy" element={<CookiePolicy />} />
          <Route path="/invite" element={<InviteFriends />} />
          <Route path="/welcome-tour" element={<WelcomeTour />} />
          <Route path="/p/:slug" element={<PublicProfile />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/admin/reports" element={<AdminReports />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
        </ErrorBoundary>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
