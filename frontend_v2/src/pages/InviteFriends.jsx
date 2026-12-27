import { useState, useCallback, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { showToast } from '../utils/toast';
import { API_BASE_URL } from '../utils/constants';
import { shareLink } from '../utils/share';
import styles from '../styles/invite.module.css';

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
    // One retry: right after a deploy the backend can be cold and the
    // first call fails, which used to leave the misleading "sign in"
    // fallback text on screen for a user who IS signed in.
    for (let attempt = 0; attempt < 2; attempt++) {
      let res;
      try {
        res = await authFetch(`${API_BASE_URL}/api/invites/stats`);
      } catch {
        res = null;
      }
      if (res && res.ok) {
        const data = await res.json().catch(() => null);
        if (typeof data?.invitesJoined === 'number') setServerStats(data);
        return;
      }
      // 401/404 are not transient — only retry a 503 / network failure.
      if (res && res.status !== 503) return;
      if (attempt === 0) await new Promise((r) => setTimeout(r, 1500));
    }
    /* backend unreachable — local counter stays the fallback */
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
      const res = await authFetch(`${API_BASE_URL}/api/invites`, { method: 'POST', body: JSON.stringify({ landing: 'quiz' }) });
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
    <div className={styles.page}>
      <div className={`${styles.orb} ${styles.orbOne}`} aria-hidden="true" />
      <div className={`${styles.orb} ${styles.orbTwo}`} aria-hidden="true" />

      <div className={styles.container}>
        <Link to="/dashboard" className={styles.backLink}>
          <i className="fas fa-arrow-left"></i> Back to Dashboard
        </Link>

        <div className={styles.card}>
          <div className={styles.giftIcon}>
            <i className="fas fa-gift"></i>
          </div>

          <span className={styles.eyebrow}>
            Grow the community
          </span>

          <h1 className={styles.title}>
            Invite Your <span className={styles.titleAccent}>Friends</span>
          </h1>
          <p className={styles.subtitle}>
            Great friendships are meant to be shared. Send your unique referral link to friends or local groups so they can take the personality quiz and connect.
          </p>

          {/* Server-generated one-time invite link */}
          <div className={styles.generateWrap}>
            <button
              onClick={generateServerLink}
              disabled={generating}
              className={styles.generateButton}
            >
              {generating ? (
                <><i className="fas fa-spinner fa-spin"></i> Generating…</>
              ) : (
                <><i className="fas fa-key"></i> Generate my personal invite link</>
              )}
            </button>
            {serverLink && (
              <p role="status" className={styles.serverStatus}>
                <i className="fas fa-check-circle"></i> One-time link ready
                {serverExpiresAt ? ` — expires ${new Date(serverExpiresAt).toLocaleDateString()}` : ''}.
              </p>
            )}
          </div>

          <div className={styles.linkBox}>
            <input
              type="text"
              readOnly
              value={inviteLink}
              aria-label="Invite link"
              className={styles.linkInput}
            />
            <button
              onClick={handleCopy}
              className={copied ? `${styles.copyButton} ${styles.copyButtonCopied}` : styles.copyButton}
            >
              <i className={`fas ${copied ? 'fa-check' : 'fa-copy'}`}></i>
              {copied ? 'Copied!' : 'Copy Link'}
            </button>
          </div>

          <div className={styles.shareLabel}>
            Or share directly via
          </div>

          <div className={styles.shareRow}>
            <button onClick={handleNativeShare} className={`${styles.shareButton} ${styles.shareNative}`}>
              <i className="fas fa-share-alt"></i> Share…
            </button>
            <button onClick={shareWhatsApp} className={`${styles.shareButton} ${styles.shareWhatsApp}`}>
              <i className="fab fa-whatsapp"></i> WhatsApp
            </button>
            <button onClick={shareTelegram} className={`${styles.shareButton} ${styles.shareTelegram}`}>
              <i className="fab fa-telegram"></i> Telegram
            </button>
            <button onClick={shareX} className={`${styles.shareButton} ${styles.shareX}`}>
              <i className="fab fa-x-twitter"></i> X
            </button>
          </div>

          {/* Invite counter — server totals when available, local fallback */}
          <div className={styles.counterSection}>
            <div className={styles.counterHeader}>
              <h2 className={styles.counterTitle}>Your invites</h2>
              <span className={styles.counterValue}>
                {serverStats
                  ? `${serverStats.invitesJoined} ${serverStats.invitesJoined === 1 ? 'friend joined' : 'friends joined'}`
                  : `${localShares} ${localShares === 1 ? 'share' : 'shares'}`}
              </span>
            </div>
            {serverStats && (
              <div className={styles.statChips}>
                {[
                  { label: 'Invites sent', value: serverStats.invitesSent },
                  { label: 'Friends joined', value: serverStats.invitesJoined },
                  { label: 'Still pending', value: serverStats.invitesPending },
                ].map((s) => (
                  <span key={s.label} className={styles.statChip}>
                    {s.value} · {s.label}
                  </span>
                ))}
              </div>
            )}
            <div className={styles.progressTrack}>
              <div
                className={styles.progressFill}
                style={{ width: `${Math.min(100, (joinedCount / 5) * 100)}%` }}
              />
            </div>
            <p className={styles.milestoneText}>
              {nextMilestone
                ? `${nextMilestone.count - joinedCount} more ${nextMilestone.count - joinedCount === 1 ? 'friend' : 'friends'} to unlock “${nextMilestone.label}”.`
                : 'All invite badges unlocked — thank you for growing HobbyBuddy!'}
              <br />
              <span className={styles.milestoneNote}>
                {serverStats
                  ? `Progress counts friends who joined with your link. Shares tapped on this device: ${localShares}.`
                  : 'Server totals couldn’t be loaded — check your connection and refresh to see them. Shares below are counted on this device only.'}
              </span>
            </p>
            <div className={styles.badges}>
              {MILESTONES.map((m) => {
                const reached = joinedCount >= m.count;
                return (
                  <span
                    key={m.count}
                    className={reached ? `${styles.badge} ${styles.badgeReached}` : styles.badge}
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
