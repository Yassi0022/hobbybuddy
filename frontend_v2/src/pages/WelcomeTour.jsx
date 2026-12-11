import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import styles from '../styles/welcome-tour.module.css';

const STEPS_KEY = 'hb_onboarding_steps';
const DONE_KEY = 'hb_onboarding_done';

function readDoneSteps() {
  try {
    const raw = JSON.parse(localStorage.getItem(STEPS_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

/**
 * WelcomeTour — 3-step onboarding shown after the quiz.
 *
 *   1) Complete your profile / photo  → /profile
 *   2) Choose 3 hobbies               → /profile (hobby picker)
 *   3) Discover your first matches    → /discover
 *
 * Progress is stored in localStorage (`hb_onboarding_steps`). "Skip" marks
 * onboarding done and never blocks existing users: anyone who already
 * finished (or skipped) sees the completion card and can redo it.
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

export default function WelcomeTour() {
  const navigate = useNavigate();
  const [doneSteps, setDoneSteps] = useState(readDoneSteps);
  const [skipped, setSkipped] = useState(
    () => localStorage.getItem(DONE_KEY) === '1'
  );

  const doneCount = doneSteps.length;
  const allDone = doneCount >= ONBOARDING_STEPS.length;
  const progress = Math.round((doneCount / ONBOARDING_STEPS.length) * 100);

  const markStepDone = (index) => {
    setDoneSteps((prev) => {
      if (prev.includes(index)) return prev;
      const next = [...prev, index];
      localStorage.setItem(STEPS_KEY, JSON.stringify(next));
      return next;
    });
  };

  const handleSkip = () => {
    localStorage.setItem(DONE_KEY, '1');
    setSkipped(true);
    navigate('/dashboard');
  };

  const handleFinish = () => {
    localStorage.setItem(DONE_KEY, '1');
    navigate('/discover');
  };

  const handleRedo = () => {
    localStorage.removeItem(STEPS_KEY);
    localStorage.removeItem(DONE_KEY);
    setDoneSteps([]);
    setSkipped(false);
  };

  return (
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
          {allDone || skipped
            ? 'Your profile is set up. Your first matches are waiting — go say hello.'
            : 'Three quick steps and you’re in. Skip anytime — nothing here blocks you.'}
        </p>

        {(allDone || skipped) && (
          <div className={styles.celebration}>
            <span className={styles.celebrationIcon}>
              <i className="fas fa-check"></i>
            </span>
            <span className={styles.celebrationText}>
              Onboarding complete — nice work.
              <span>Your matches are based on your quiz and hobbies, so the more you share, the better they get.</span>
            </span>
          </div>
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

        {/* Steps */}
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
                    onClick={() => markStepDone(i)}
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
              <Link to="/dashboard" onClick={() => localStorage.setItem(DONE_KEY, '1')} className={styles.btnPrimary}>
                Go to Dashboard <i className="fas fa-arrow-right"></i>
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
