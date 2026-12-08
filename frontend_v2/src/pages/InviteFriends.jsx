import { useState, useCallback, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { showToast } from '../utils/toast';
import { API_BASE_URL } from '../utils/constants';
import { shareLink } from '../utils/share';

const SHARES_KEY = 'hb_invite_shares';
const MILESTONES = [
  { count: 1, label: 'First invite sent 🎉' },
  { count: 3, label: 'Connector — 3 invites shared' },
  { count: 5, label: 'Community builder — 5 invites shared' },
];

function readLocalShares() {
  try {
    return Number(localStorage.getItem(SHARES_KEY) || 0) || 0;
  } catch {
    return 0;
  }
}

/**
 * InviteFriends — referral page.
 *
 * SERVER DATA (real):
 * - POST /api/invites generates a one-time invite token, returns
 *   { inviteLink, token, expiresAt } (7-day expiry).
 * - GET /api/invites/stats returns { referralCount, invitesSent,
 *   invitesJoined, invitesPending } for the logged-in user.
 * The share counter is LOCAL ONLY as a fallback: it counts copy/share taps
 * on this device (key `hb_invite_shares`) and is labelled as such in the UI.
 * When the server stats load, milestones and progress use the real
 * invitesJoined count instead.
 */
export default function InviteFriends() {
  const { authFetch } = useAuth();
  const [copied, setCopied] = useState(false);
  const [serverLink, setServerLink] = useState(null);
  const [serverExpiresAt, setServerExpiresAt] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [localShares, setLocalShares] = useState(readLocalShares);
  const [serverStats, setServerStats] = useState(null);

  /** Real invite totals from the server (null until loaded / on error). */
  const loadStats = useCallback(async () => {
    try {
      const res = await authFetch(`${API_BASE_URL}/api/invites/stats`);
      if (!res.ok) return;
      const data = await res.json();
      if (typeof data?.invitesJoined === 'number') setServerStats(data);
    } catch {
      /* backend unreachable or old deploy — local counter stays the fallback */
    }
  }, [authFetch]);

  useEffect(() => {
    const t = setTimeout(() => { loadStats(); }, 0);
    return () => clearTimeout(t);
  }, [loadStats]);

  const userId = typeof localStorage !== 'undefined' ? localStorage.getItem('userId') : null;
  const fallbackLink = typeof window !== 'undefined'
    ? `${window.location.origin}/register${userId ? `?ref=${userId}` : ''}`
    : '/register';
  const inviteLink = serverLink || fallbackLink;

  const recordShare = useCallback(() => {
    setLocalShares((prev) => {
      const next = prev + 1;
      try {
        localStorage.setItem(SHARES_KEY, String(next));
      } catch {
        /* private mode — counter just won't persist */
      }
      return next;
    });
  }, []);

  /** Ask the backend for a one-time invite token (7-day expiry). */
  const generateServerLink = async () => {
    setGenerating(true);
    try {
      const res = await authFetch(`${API_BASE_URL}/api/invites`, { method: 'POST' });
      if (!res.ok) throw new Error(`Invite endpoint returned ${res.status}`);
      const data = await res.json();
      if (!data?.inviteLink) throw new Error('Invite endpoint returned no link');
      setServerLink(data.inviteLink);
      setServerExpiresAt(data.expiresAt || null);
      showToast('Your personal invite link is ready!', 'success');
      loadStats();
    } catch {
      showToast('Couldn’t generate a server link — using your personal referral link instead.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      recordShare();
      showToast('Invite link copied to clipboard!', 'success');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      showToast('Unable to copy automatically. Please copy the link manually.', 'error');
    }
  };

  const handleNativeShare = async () => {
    const result = await shareLink({
      title: 'Join me on HobbyBuddy',
      text: 'Find your vibe and meet local hobby buddies!',
      url: inviteLink,
    });
    if (result === 'shared' || result === 'copied') {
      recordShare();
      showToast(result === 'shared' ? 'Thanks for sharing!' : 'Invite link copied!', 'success');
    }
  };

  const shareWhatsApp = () => {
    const text = encodeURIComponent(`Hey! I'm using HobbyBuddy to find local friends based on hobbies and personality compatibility. Join me here: ${inviteLink}`);
    window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener');
    recordShare();
  };

  const shareTelegram = () => {
    const text = encodeURIComponent('Find your vibe and meet up with local hobby buddies!');
    window.open(`https://t.me/share/url?url=${encodeURIComponent(inviteLink)}&text=${text}`, '_blank', 'noopener');
    recordShare();
  };

  const shareX = () => {
    const text = encodeURIComponent('I found my vibe on HobbyBuddy — find yours and meet local friends who get you!');
    window.open(`https://twitter.com/intent/tweet?text=${text}&url=${encodeURIComponent(inviteLink)}`, '_blank', 'noopener');
    recordShare();
  };

  const joinedCount = serverStats ? serverStats.invitesJoined : localShares;
  const nextMilestone = MILESTONES.find((m) => m.count > joinedCount);

  return (
    <div style={{ minHeight: '100vh', background: 'var(--color-bg-base, #faf9f6)', padding: '3rem 1.5rem 5rem' }}>
      <div style={{ maxWidth: '640px', margin: '0 auto' }}>
        <Link
          to="/dashboard"
          style={{
            display: 'inline-flex', alignItems: 'center', gap: '8px',
            color: 'var(--color-primary, #c2410c)', fontWeight: 600, textDecoration: 'none',
            marginBottom: '2.5rem', padding: '8px 16px',
            background: 'rgba(194, 65, 12, 0.08)', borderRadius: '999px', fontSize: '0.9rem',
          }}
        >
          <i className="fas fa-arrow-left"></i> Back to Dashboard
        </Link>

        <div style={{
          background: '#ffffff', borderRadius: '24px', padding: '3rem 2rem',
          border: '1px solid rgba(0, 0, 0, 0.06)',
          boxShadow: '0 8px 32px rgba(194, 65, 12, 0.06)', textAlign: 'center',
        }}>
          <div style={{
            width: '72px', height: '72px', borderRadius: '20px',
            background: 'linear-gradient(135deg, #c2410c, #f43f5e)', color: '#ffffff',
            display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2rem',
            margin: '0 auto 1.5rem', boxShadow: '0 8px 24px rgba(194, 65, 12, 0.25)',
          }}>
            <i className="fas fa-gift"></i>
          </div>

          <span style={{
            display: 'inline-block', padding: '4px 12px', borderRadius: '999px',
            background: 'rgba(194, 65, 12, 0.1)', color: 'var(--color-primary, #c2410c)',
            fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase',
            letterSpacing: '0.05em', marginBottom: '0.75rem',
          }}>
            Grow the community
          </span>

          <h1 style={{ fontSize: '2.2rem', fontWeight: 800, color: 'var(--color-ink, #1a1a2e)', marginBottom: '0.75rem' }}>
            Invite Your Friends
          </h1>
          <p style={{ color: 'var(--color-text-muted, #64748b)', fontSize: '1rem', lineHeight: 1.6, maxWidth: '440px', margin: '0 auto 2rem' }}>
            Great friendships are meant to be shared. Send your unique referral link to friends or local groups so they can take the personality quiz and connect.
          </p>

          {/* Server-generated one-time invite link */}
          <div style={{ marginBottom: '1.25rem' }}>
            <button
              onClick={generateServerLink}
              disabled={generating}
              className="btn-secondary"
              style={{ padding: '10px 18px', fontSize: '0.85rem' }}
            >
              {generating ? (
                <><i className="fas fa-spinner fa-spin"></i> Generating…</>
              ) : (
                <><i className="fas fa-key"></i> Generate my personal invite link</>
              )}
            </button>
            {serverLink && (
              <p role="status" style={{ fontSize: '0.8rem', color: '#15803d', marginTop: 8 }}>
                <i className="fas fa-check-circle"></i> One-time link ready
                {serverExpiresAt ? ` — expires ${new Date(serverExpiresAt).toLocaleDateString()}` : ''}.
              </p>
            )}
          </div>

          <div style={{
            background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '16px',
            padding: '8px 8px 8px 16px', display: 'flex', alignItems: 'center',
            gap: '10px', marginBottom: '1.75rem',
          }}>
            <input
              type="text"
              readOnly
              value={inviteLink}
              aria-label="Invite link"
              style={{
                flex: 1, border: 'none', background: 'transparent', fontSize: '0.92rem',
                color: '#334155', fontFamily: 'inherit', outline: 'none', minWidth: 0,
              }}
            />
            <button
              onClick={handleCopy}
              style={{
                padding: '10px 20px', borderRadius: '12px',
                background: copied ? '#059669' : 'var(--color-primary, #c2410c)',
                color: '#ffffff', border: 'none', fontWeight: 600, fontSize: '0.9rem',
                cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px',
                transition: 'all 0.2s ease', flexShrink: 0, minHeight: 44,
              }}
            >
              <i className={`fas ${copied ? 'fa-check' : 'fa-copy'}`}></i>
              {copied ? 'Copied!' : 'Copy Link'}
            </button>
          </div>

          <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '1rem' }}>
            Or share directly via
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <button onClick={handleNativeShare} className="btn-primary" style={{ padding: '10px 18px', fontSize: '0.9rem' }}>
              <i className="fas fa-share-alt"></i> Share…
            </button>
            <button
              onClick={shareWhatsApp}
              style={{ padding: '10px 18px', borderRadius: '12px', background: '#25D366', color: '#ffffff', border: 'none', fontWeight: 600, fontSize: '0.9rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '8px', minHeight: 44 }}
            >
              <i className="fab fa-whatsapp"></i> WhatsApp
            </button>
            <button
              onClick={shareTelegram}
              style={{ padding: '10px 18px', borderRadius: '12px', background: '#229ED9', color: '#ffffff', border: 'none', fontWeight: 600, fontSize: '0.9rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '8px', minHeight: 44 }}
            >
              <i className="fab fa-telegram"></i> Telegram
            </button>
            <button
              onClick={shareX}
              style={{ padding: '10px 18px', borderRadius: '12px', background: '#000000', color: '#ffffff', border: 'none', fontWeight: 600, fontSize: '0.9rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '8px', minHeight: 44 }}
            >
              <i className="fab fa-x-twitter"></i> X
            </button>
          </div>

          {/* Invite counter — server totals when available, local fallback */}
          <div style={{
            marginTop: '2rem', paddingTop: '1.5rem', borderTop: '1px solid #e2e8f0', textAlign: 'left',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800 }}>Your invites</h2>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--color-primary, #c2410c)' }}>
                {serverStats
                  ? `${serverStats.invitesJoined} ${serverStats.invitesJoined === 1 ? 'friend joined' : 'friends joined'}`
                  : `${localShares} ${localShares === 1 ? 'share' : 'shares'}`}
              </span>
            </div>
            {serverStats && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                {[
                  { label: 'Invites sent', value: serverStats.invitesSent },
                  { label: 'Friends joined', value: serverStats.invitesJoined },
                  { label: 'Still pending', value: serverStats.invitesPending },
                ].map((s) => (
                  <span key={s.label} style={{
                    padding: '6px 12px', borderRadius: 999, fontSize: '0.8rem', fontWeight: 700,
                    background: '#f1f5f9', color: '#334155', border: '1px solid #e2e8f0',
                  }}>
                    {s.value} · {s.label}
                  </span>
                ))}
              </div>
            )}
            <div style={{ height: 8, borderRadius: 999, background: '#e2e8f0', overflow: 'hidden', marginTop: 12 }}>
              <div style={{
                width: `${Math.min(100, (joinedCount / 5) * 100)}%`, height: '100%',
                background: 'var(--color-primary, #c2410c)', borderRadius: 999, transition: 'width 0.3s ease',
              }} />
            </div>
            <p style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', margin: '8px 0 12px' }}>
              {nextMilestone
                ? `${nextMilestone.count - joinedCount} more ${nextMilestone.count - joinedCount === 1 ? 'friend' : 'friends'} to unlock “${nextMilestone.label}”.`
                : 'All invite badges unlocked — thank you for growing HobbyBuddy!'}
              <br />
              <span style={{ color: '#94a3b8' }}>
                {serverStats
                  ? `Progress counts friends who joined with your link. Shares tapped on this device: ${localShares}.`
                  : 'Counter counts shares tapped on this device only — server totals will appear once you’re signed in and the latest backend is live.'}
              </span>
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {MILESTONES.map((m) => {
                const reached = joinedCount >= m.count;
                return (
                  <span
                    key={m.count}
                    style={{
                      padding: '6px 12px', borderRadius: 999, fontSize: '0.78rem', fontWeight: 700,
                      background: reached ? 'rgba(5, 150, 105, 0.1)' : '#f1f5f9',
                      color: reached ? '#047857' : '#94a3b8',
                      border: `1px solid ${reached ? 'rgba(5, 150, 105, 0.3)' : '#e2e8f0'}`,
                    }}
                  >
                    {reached ? '✓ ' : ''}{m.label}
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
