import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { API_BASE_URL } from '../utils/constants';
import Navbar from '../components/ui/Navbar';
import styles from '../styles/welcome-tour.module.css';

/**
 * Dismissal flags are PER ACCOUNT, not per device: the old shared
 * 'hb_onboarding_done' flag leaked across accounts on the same browser —
 * a previous account's skip/finish made a brand-new account's tour claim
 * "You skipped the tour" before the user did anything. The done flag and
 * the skipped flag are also separate now: finishing the tour used to set
 * the same flag the "skipped" copy reads, so a finished tour looked
 * skipped on revisit.
 */
function doneKey() {
  const id = localStorage.getItem('userId');
  return id ? `hb_onboarding_done_${id}` : 'hb_onboarding_done';
}
function skippedKey() {
  const id = localStorage.getItem('userId');
  return id ? `hb_onboarding_skipped_${id}` : 'hb_onboarding_skipped';
}

/**
 * WelcomeTour — 3-step onboarding shown after the quiz.
 *
 *   1) Complete your profile / photo  → /profile
 *   2) Choose 3 hobbies               → /profile (hobby picker)
 *   3) Discover your first matches    → /discover
 *
 * Completion is verified against the server profile (GET /api/users/me),
 * NOT against localStorage clicks. The old code marked a step done the
 * moment its CTA link was clicked and set hb_onboarding_done=1 on "Go to
 * Dashboard" with zero steps done — so the tour claimed completion for
 * work the user never did. Now a step only shows Done when the profile
 * data actually satisfies it:
 *   1) a photo AND a tagline are saved,
 *   2) at least 3 hobbies are saved,
 *   3) at least one match request exists (the user discovered people and
 *      reached out — the closest server-verifiable proxy for "discovered
 *      your first matches").
 * "Go to Dashboard" just navigates; it no longer marks the tour done.
 * "Skip for now" is still an explicit dismissal and sets the done flag.
 */
const ONBOARDING_STEPS = [
  {
    icon: 'fa-user-pen',
    title: 'Complete your profile',
    body: 'Add a photo and a short tagline so people recognise the real you.',
    cta: 'Complete profile',
    to: '/profile',
  },
  {
    icon: 'fa-heart',
    title: 'Choose 3 hobbies',
    body: 'Pick at least 3 things you love — that’s what matching is built on.',
    cta: 'Pick your hobbies',
    to: '/profile',
  },
  {
    icon: 'fa-compass',
    title: 'Discover your first matches',
    body: 'Browse people nearby who share your vibe and send your first request.',
    cta: 'Discover people',
    to: '/discover',
  },
];

function hasPhoto(profile) {
  try {
    const parsed = JSON.parse(profile?.photosJson || '[]');
    return Array.isArray(parsed) && parsed.some((p) => typeof p === 'string' && p.trim().length > 0);
  } catch {
    return false;
  }
}

function hobbyCount(profile) {
  if (!profile?.hobbies) return 0;
  return profile.hobbies.split(',').map((h) => h.trim()).filter(Boolean).length;
}

export default function WelcomeTour() {
  const navigate = useNavigate();
  const { authFetch } = useAuth();
  // Steps verified against the server profile — never from click tracking.
  const [doneSteps, setDoneSteps] = useState([]);
  const [verifying, setVerifying] = useState(true);
  // Shown while the first verification drags on (cold backend): the tour
  // used to sit at "Checking your profile… 0%" for ~20s with no clue.
  const [slowWait, setSlowWait] = useState(false);
  const [skipped, setSkipped] = useState(
    () => localStorage.getItem(skippedKey()) === '1'
  );

  const verifyCompletion = useCallback(async () => {
    setVerifying(true);
    setSlowWait(false);
    const slowTimer = setTimeout(() => setSlowWait(true), 8000);
    try {
      const res = await authFetch(`${API_BASE_URL}/api/users/me`);
      if (!res.ok) { setVerifying(false); return; }
      const profile = await res.json();
      // Update the steps as soon as the profile answers, before the second
      // call: on a cold backend the first call alone can take ~20s, and
      // holding the progress at 0% for all of it looks stuck.
      const verified = [];
      if (hasPhoto(profile) && profile?.personalityTagline?.trim()) verified.push(0);
      if (hobbyCount(profile) >= 3) verified.push(1);
      setDoneSteps(verified);
      // Step 3 proxy: the user has discovered people and sent at least one
      // match request. Best-effort — a failed lookup leaves the step open.
      try {
        const reqRes = await authFetch(`${API_BASE_URL}/api/match-requests`);
        if (reqRes.ok) {
          const reqData = await reqRes.json();
          if (Array.isArray(reqData.matchRequests) && reqData.matchRequests.length > 0) {
            verified.push(2);
            setDoneSteps([...verified]);
          }
        }
      } catch { /* step stays open; the tour still works */ }
      if (verified.length >= ONBOARDING_STEPS.length) {
        localStorage.setItem(doneKey(), '1');
      }
    } catch {
      /* Offline / server down: steps stay open rather than faking Done. */
    } finally {
      clearTimeout(slowTimer);
      setSlowWait(false);
      setVerifying(false);
    }
  }, [authFetch]);

  useEffect(() => {
    const timer = setTimeout(() => verifyCompletion(), 0);
    return () => clearTimeout(timer);
  }, [verifyCompletion]);

  const doneCount = doneSteps.length;
  const allDone = doneCount >= ONBOARDING_STEPS.length;
  const progress = Math.round((doneCount / ONBOARDING_STEPS.length) * 100);

  const handleSkip = () => {
    localStorage.setItem(doneKey(), '1');
    localStorage.setItem(skippedKey(), '1');
    setSkipped(true);
    navigate('/dashboard');
  };

  const handleFinish = () => {
    localStorage.setItem(doneKey(), '1');
    navigate('/discover');
  };

  // "Go to Dashboard" only navigates. It used to set hb_onboarding_done=1
  // with zero steps done; now the tour is only marked done when the steps
  // are genuinely complete (see verifyCompletion) or explicitly skipped.
  const handleGoToDashboard = () => {
    navigate('/dashboard');
  };

  // Redo only clears the dismissal flags so the tour shows again. Steps are
  // server-verified, so completed profile work still shows as done — it is.
  const handleRedo = () => {
    localStorage.removeItem(doneKey());
    localStorage.removeItem(skippedKey());
    setSkipped(false);
  };

  return (
    <>
      <Navbar />
      <div className={styles.page}>
      <div className={`${styles.orb} ${styles.orbOne}`} aria-hidden="true" />
      <div className={`${styles.orb} ${styles.orbTwo}`} aria-hidden="true" />

      <div className={styles.card}>
        <span className={styles.eyebrow}>
          {allDone || skipped ? 'All set' : 'Get started'}
        </span>

        <h1 className={styles.title}>
          {allDone || skipped ? (
            <>You’re ready to <span className={styles.titleAccent}>meet people</span> 🎉</>
          ) : (
            <>Welcome to <span className={styles.titleAccent}>HobbyBuddy!</span></>
          )}
        </h1>
        <p className={styles.subtitle}>
          {allDone
            ? 'Your profile is set up. Your first matches are waiting — go say hello.'
            : skipped
              ? 'You skipped the tour — you can finish these steps anytime from your profile.'
              : 'Three quick steps and you’re in. Skip anytime — nothing here blocks you.'}
        </p>

        {(allDone || skipped) && (
          <div className={styles.celebration}>
            <span className={styles.celebrationIcon}>
              <i className="fas fa-check"></i>
            </span>
            <span className={styles.celebrationText}>
              {allDone
                ? 'Onboarding complete — nice work.'
                : 'Onboarding skipped.'}
              <span>Your matches are based on your quiz and hobbies, so the more you share, the better they get.</span>
            </span>
          </div>
        )}

        {verifying && !allDone && (
          <p style={{ fontSize: '0.82rem', color: 'var(--color-text-muted)', margin: '0 0 12px' }}>
            Checking your profile…
            {slowWait && ' Still waking up the server — this can take a few seconds on the free plan.'}
          </p>
        )}

        {/* Progress bar */}
        <div className={styles.progressWrap}>
          <div className={styles.progressLabelRow}>
            <span><strong>{doneCount}</strong> of {ONBOARDING_STEPS.length} steps done</span>
            <span>{progress}%</span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Onboarding progress"
            className={styles.progressTrack}
          >
            <div className={styles.progressFill} style={{ width: `${progress}%` }} />
          </div>
        </div>

        {/* Steps — Done only when the server profile satisfies the step */}
        <ol className={styles.steps}>
          {ONBOARDING_STEPS.map((step, i) => {
            const done = doneSteps.includes(i);
            return (
              <li
                key={step.title}
                className={done ? `${styles.step} ${styles.stepDone}` : styles.step}
                style={{ animationDelay: `${i * 0.08}s` }}
              >
                <div className={done ? `${styles.stepIcon} ${styles.stepIconDone}` : styles.stepIcon}>
                  <i className={`fas ${done ? 'fa-check' : step.icon}`}></i>
                  {!done && <span className={styles.stepNumber}>{i + 1}</span>}
                </div>
                <div className={styles.stepBody}>
                  <div className={styles.stepTitle}>
                    {step.title} {done && <span className={styles.stepTitleDone}>· Done</span>}
                  </div>
                  <div className={styles.stepDesc}>{step.body}</div>
                </div>
                {!done && (
                  <Link
                    to={step.to}
                    className={styles.stepCta}
                  >
                    {step.cta}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>

        {/* Actions */}
        <div className={styles.actions}>
          {allDone || skipped ? (
            <>
              <button
                onClick={handleRedo}
                className={styles.btnSecondary}
              >
                Redo onboarding
              </button>
              <button
                onClick={handleFinish}
                className={styles.btnPrimary}
              >
                Discover matches <i className="fas fa-arrow-right"></i>
              </button>
            </>
          ) : (
            <>
              <button
                onClick={handleSkip}
                className={styles.btnSecondary}
              >
                Skip for now
              </button>
              <button onClick={handleGoToDashboard} className={styles.btnPrimary}>
                Go to Dashboard <i className="fas fa-arrow-right"></i>
              </button>
            </>
          )}
        </div>
      </div>
      </div>
    </>
  );
}
