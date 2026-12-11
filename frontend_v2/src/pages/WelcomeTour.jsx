import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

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
    <div style={{ minHeight: '100vh', background: 'var(--color-bg-base, #faf9f6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem 1.5rem' }}>
      <div style={{
        maxWidth: '560px',
        width: '100%',
        background: '#ffffff',
        borderRadius: '24px',
        padding: '3rem 2.5rem',
        border: '1px solid rgba(0, 0, 0, 0.06)',
        boxShadow: '0 12px 40px rgba(194, 65, 12, 0.08)',
        position: 'relative',
      }}>
        <span style={{
          display: 'inline-block', padding: '4px 14px', borderRadius: '999px',
          background: 'rgba(194, 65, 12, 0.08)', color: 'var(--color-primary, #c2410c)',
          fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase',
          letterSpacing: '0.05em', marginBottom: '0.75rem',
        }}>
          {allDone || skipped ? 'All set' : 'Get started'}
        </span>

        <h1 style={{ fontSize: '1.9rem', fontWeight: 800, color: 'var(--color-ink, #1a1a2e)', marginBottom: '0.5rem' }}>
          {allDone || skipped ? 'You’re ready to meet people 🎉' : 'Welcome to HobbyBuddy!'}
        </h1>
        <p style={{ color: 'var(--color-text-muted, #64748b)', fontSize: '0.98rem', lineHeight: 1.65, marginBottom: '1.5rem' }}>
          {allDone || skipped
            ? 'Your profile is set up. Your first matches are waiting — go say hello.'
            : 'Three quick steps and you’re in. Skip anytime — nothing here blocks you.'}
        </p>

        {/* Progress bar */}
        <div style={{ marginBottom: '2rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', fontWeight: 700, color: 'var(--color-text-muted)', marginBottom: 6 }}>
            <span>{doneCount} of {ONBOARDING_STEPS.length} steps done</span>
            <span>{progress}%</span>
          </div>
          <div role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Onboarding progress"
            style={{ height: 8, borderRadius: 999, background: '#e2e8f0', overflow: 'hidden' }}>
            <div style={{ width: `${progress}%`, height: '100%', background: 'var(--color-primary, #c2410c)', borderRadius: 999, transition: 'width 0.3s ease' }} />
          </div>
        </div>

        {/* Steps */}
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 12, marginBottom: '2rem' }}>
          {ONBOARDING_STEPS.map((step, i) => {
            const done = doneSteps.includes(i);
            return (
              <li key={i} style={{
                display: 'flex', gap: 14, alignItems: 'center',
                border: `1px solid ${done ? 'rgba(5, 150, 105, 0.3)' : 'var(--color-border, #e2e8f0)'}`,
                background: done ? '#f0fdf4' : '#f8fafc',
                borderRadius: 16, padding: '14px 16px',
              }}>
                <div style={{
                  width: 44, height: 44, borderRadius: 12, flexShrink: 0,
                  background: done ? '#059669' : 'var(--color-primary, #c2410c)',
                  color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '1rem',
                }}>
                  <i className={`fas ${done ? 'fa-check' : step.icon}`}></i>
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                    {i + 1}. {step.title} {done && <span style={{ color: '#059669', fontSize: '0.78rem' }}>· Done</span>}
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--color-text-muted)', marginTop: 2 }}>{step.body}</div>
                </div>
                {!done && (
                  <Link
                    to={step.to}
                    onClick={() => markStepDone(i)}
                    className="btn-primary"
                    style={{ padding: '10px 16px', fontSize: '0.82rem', whiteSpace: 'nowrap' }}
                  >
                    {step.cta}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>

        {/* Actions */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
          {allDone || skipped ? (
            <>
              <button
                onClick={handleRedo}
                className="btn-secondary"
                style={{ padding: '12px 20px', fontSize: '0.9rem' }}
              >
                Redo onboarding
              </button>
              <button
                onClick={handleFinish}
                className="btn-primary"
                style={{ padding: '12px 28px', fontSize: '0.95rem' }}
              >
                Discover matches <i className="fas fa-arrow-right"></i>
              </button>
            </>
          ) : (
            <>
              <button
                onClick={handleSkip}
                className="btn-secondary"
                style={{ padding: '12px 20px', fontSize: '0.9rem' }}
              >
                Skip for now
              </button>
              <Link to="/dashboard" onClick={() => localStorage.setItem(DONE_KEY, '1')} className="btn-primary" style={{ padding: '12px 28px', fontSize: '0.95rem' }}>
                Go to Dashboard <i className="fas fa-arrow-right"></i>
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
