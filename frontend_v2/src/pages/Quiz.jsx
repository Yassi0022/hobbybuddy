import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { Link } from 'react-router-dom';
import { API_BASE_URL, QUESTIONS, TRAIT_VIBE_LABELS, TRAIT_ICONS, TRAIT_VIBE_CLASSES, SCALE_LABELS, HOBBY_CATEGORIES, TOTAL } from '../utils/constants';
import { getArchetype } from '../utils/archetype';
import { showToast } from '../utils/toast';
import { shareVibe, shareToWhatsApp, shareToTelegram, shareToTwitter } from '../utils/share';
import { saveGuestQuiz, loadGuestQuiz, clearGuestQuiz } from '../utils/guestQuiz';
import { trackFunnel } from '../utils/funnel';
import styles from '../styles/quiz.module.css';

export default function Quiz() {
  const { token, authFetch } = useAuth();
  const navigate = useNavigate();
  // Resume a guest's saved progress from the device (lazy initial state,
  // so a returning guest picks up where they left off with no flash).
  const [savedGuest] = useState(() => (token ? null : loadGuestQuiz()));
  const restoredAnswers = (() => {
    const out = {};
    if (savedGuest && !savedGuest.completed && savedGuest.answers) {
      Object.entries(savedGuest.answers).forEach(([k, v]) => { out[Number(k)] = v; });
    }
    return out;
  })();
  const restoredCount = Object.keys(restoredAnswers).length;
  const [screen, setScreen] = useState('consent');
  const [currentIdx, setCurrentIdx] = useState(() => Math.min(restoredCount, TOTAL - 1));
  const [answers, setAnswers] = useState(restoredAnswers);
  const [traits, setTraits] = useState(null);
  const [selectedHobbies, setSelectedHobbies] = useState(new Set());
  const [progress, setProgress] = useState(() => Math.round((restoredCount / TOTAL) * 100));
  const [consentChecked, setConsentChecked] = useState(restoredCount > 0);
  const [submitting, setSubmitting] = useState(false);
  // Trait shown on the unlock interstitial, captured at the moment the
  // block completes — the interstitial used to read the stale pre-advance
  // currentIdx, so it depended on state that had already moved on.
  const [unlockedTrait, setUnlockedTrait] = useState(0);

  // Guest-first funnel: the quiz is fully completable with no account.
  // Answers are kept on the device and registration (only at the end)
  // attaches them. A returning guest resumes where they left off.
  useEffect(() => {
    trackFunnel('quiz_view');
    // Arriving from an event RSVP (/quiz?next=/events/42): remember where
    // to return after registration so the funnel ends back at the event.
    const next = new URLSearchParams(window.location.search).get('next');
    if (next && next.startsWith('/') && !next.startsWith('//')) {
      sessionStorage.setItem('hb_next', next);
    }
  }, []);

  const currentQ = QUESTIONS[currentIdx];
  const traitIdx = currentQ[0];
  const questionText = currentQ[1];

  const calculateTraits = (allAnswers) => {
    const scores = [0, 0, 0, 0, 0];
    const counts = [0, 0, 0, 0, 0];
    for (let i = 0; i < TOTAL; i++) {
      const q = QUESTIONS[i];
      const tIdx = q[0];
      const dir = q[2];
      const val = allAnswers[i] || 3;
      const score = dir === -1 ? 6 - val : val;
      scores[tIdx] += score;
      counts[tIdx]++;
    }
    const normalized = scores.map((s, i) => Math.round((s / (counts[i] * 5)) * 100));
    // All five traits are raw 0-100 scores (neuroticism: higher = more
    // neurotic), matching the backend's ArchetypeService and the stored
    // values — previously neuroticism was inverted here (100 - score).
    setTraits({
      extraversion: normalized[0],
      agreeableness: normalized[1],
      conscientiousness: normalized[2],
      neuroticism: normalized[3],
      openness: normalized[4],
    });
    setScreen('hobbies');
  };

  const handleAnswer = useCallback((value) => {
    const newAnswers = { ...answers, [currentIdx]: value };
    const nextIdx = currentIdx + 1;
    const pct = Math.round((nextIdx / TOTAL) * 100);
    setProgress(pct);
    // Always store the answer — previously the last answer was never saved
    // to state, so the quiz-submit POST scored it as a default 3.
    setAnswers(newAnswers);
    if (!token) saveGuestQuiz({ answers: newAnswers, traits: null, hobbies: [] });

    if (nextIdx >= TOTAL) {
      calculateTraits(newAnswers);
    } else if (nextIdx % 4 === 0 && nextIdx < TOTAL) {
      // The block ending at nextIdx - 1 just completed; capture its trait
      // now instead of letting the interstitial read the stale currentIdx.
      setUnlockedTrait(Math.floor((nextIdx - 1) / 4));
      setScreen('unlock');
      setTimeout(() => {
        setCurrentIdx(nextIdx);
        setScreen('quiz');
      }, 1500);
    } else {
      setCurrentIdx(nextIdx);
    }
  }, [currentIdx, answers, token]);

  const toggleHobby = (hobby) => {
    const isRemoving = selectedHobbies.has(hobby);
    const willExceed = !isRemoving && selectedHobbies.size >= 5;
    if (willExceed) { showToast('Max 5 hobbies', 'error'); return; }
    setSelectedHobbies((prev) => {
      const next = new Set(prev);
      if (next.has(hobby)) { next.delete(hobby); return next; }
      next.add(hobby);
      return next;
    });
  };

  const submitTraits = async () => {
    if (selectedHobbies.size < 3) { showToast('Select at least 3 hobbies', 'error'); return; }
    trackFunnel('quiz_complete');
    if (!token) {
      // Guest: value first, account only now. Keep everything on-device;
      // registration attaches it (see Register + guestQuizRegistrationFields).
      const t = traits || { openness: 50, conscientiousness: 50, extraversion: 50, agreeableness: 50, neuroticism: 50 };
      saveGuestQuiz({
        answers,
        traits: t,
        hobbies: Array.from(selectedHobbies),
        archetypeName: getArchetype(t)?.name || null,
      });
      setScreen('reveal');
      return;
    }
    // Send exactly the trait values the reveal screen shows (already rounded
    // by calculateTraits), so the archetype the backend stores is the one
    // the user just saw. Previously the payload was recomputed from state
    // (missing the last answer) with neuroticism inverted, and the POST was
    // fire-and-forget — a failed save went unnoticed and the profile never
    // received the hobbies.
    const t = traits || { openness: 50, conscientiousness: 50, extraversion: 50, agreeableness: 50, neuroticism: 50 };
    const payload = {
      openness: t.openness,
      conscientiousness: t.conscientiousness,
      extraversion: t.extraversion,
      agreeableness: t.agreeableness,
      neuroticism: t.neuroticism,
      hobbies: Array.from(selectedHobbies).join(','),
      gdprConsent: true,
    };
    setSubmitting(true);
    try {
      const userId = localStorage.getItem('userId');
      const res = await authFetch(`${API_BASE_URL}/api/users/${userId}/quiz-submit`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        showToast('Could not save your quiz results — please try again', 'error');
        return;
      }
    } catch (err) {
      console.error('Quiz submit failed:', err);
      showToast('Could not save your quiz results — please try again', 'error');
      return;
    } finally {
      setSubmitting(false);
    }
    clearGuestQuiz();
    setScreen('reveal');
  };

  const archetype = traits ? getArchetype(traits) : null;

  // Step indicator progress, derived from the current screen instead of
  // hardcoded per screen (the old code lit i <= 1 everywhere, so steps
  // 3–4 — hobbies and reveal — never lit up).
  // On the reveal the whole flow is complete, so activeStep is 4 (past the
  // last step): all four circles show done instead of leaving step 4
  // looking current-but-unfinished with a grey "4".
  const activeStep =
    screen === 'consent' ? 0
    : screen === 'quiz' || screen === 'unlock' ? 1
    : screen === 'hobbies' ? 2
    : 4;

  // --- CONSENT + SPLASH (combined into one smooth flow) ---
  if (screen === 'consent') {
    return (
      <>
        <div className="bg-mesh"><div className="orb orb-1"></div><div className="orb orb-2"></div><div className="orb orb-3"></div></div>
        <nav className="navbar navbar-solid"><div className="nav-container"><a href="/" className="logo"><i className="fas fa-users"></i><span>HobbyBuddy</span></a></div></nav>
        <div className={styles.gamifiedScreen}>

          {/* Progress steps */}
          <div className={styles.progressSteps}>
            {['Start quiz', 'Answer 20 Qs', 'Pick hobbies', 'See your vibe'].map((label, i) => (
              <div key={i} className={styles.progressStepItem}>
                <div className={styles.progressStepCircle} style={{
                  background: i <= activeStep ? 'var(--color-primary)' : 'var(--color-border)',
                  color: i <= activeStep ? 'white' : 'var(--color-text-muted)',
                }}>
                  {i + 1}
                </div>
                {i < 3 && <div className={styles.progressStepLine} style={{ background: 'var(--color-border)' }} />}
              </div>
            ))}
          </div>

          <div className="auth-icon" style={{ background: 'linear-gradient(135deg, #c2410c, #f43f5e)', marginBottom: '24px' }}><i className="fas fa-wand-magic-sparkles"></i></div>
          <h1 style={{ fontSize: '2.2rem', marginBottom: '12px' }}>Discover your vibe</h1>
          <p style={{ fontSize: '1.05rem', color: 'var(--color-text-muted)', marginBottom: '8px', maxWidth: '420px' }}>
            Answer 20 quick questions and we'll reveal your unique vibe archetype — then match you with people who get you.
          </p>
          <p style={{ fontSize: '0.92rem', color: 'var(--color-accent-warm)', fontWeight: 700, marginBottom: '28px' }}>
            ⏱️ About a minute — no account needed
          </p>

          <div className={styles.consentBox}>
            <label className={styles.consentLabel}>
              <input
                type="checkbox"
                className={styles.consentCheckbox}
                checked={consentChecked}
                // Ticking consent must NOT auto-advance: the consent gate
                // is deliberate (GDPR), and the 400ms auto-advance made
                // the Start button redundant. The user presses Start.
                onChange={(e) => setConsentChecked(e.target.checked)}
              />
              <span className={styles.consentText}>I consent to the processing of my answers for matching purposes. {token ? 'Your data is never sold.' : 'As a guest, your answers stay on this device until you choose to create an account.'} <Link to="/privacy" className={styles.consentLink}>Read our Privacy Policy</Link>.</span>
            </label>
          </div>

          <button
            className={`btn-primary btn-large ${consentChecked ? '' : styles.startQuizBtnDisabled}`}
            disabled={!consentChecked}
            onClick={() => {
              trackFunnel('quiz_start');
              setScreen('quiz');
            }}
            style={{
              minWidth: '220px',
              cursor: consentChecked ? 'pointer' : 'not-allowed',
            }}
          >
            Start the quiz <i className="fas fa-arrow-right" style={{ marginLeft: '8px' }}></i>
          </button>
        </div>
      </>
    );
  }

  // --- UNLOCK ---
  if (screen === 'unlock') {
    return (
      <>
        <div className="bg-mesh"><div className="orb orb-1"></div><div className="orb orb-2"></div><div className="orb orb-3"></div></div>
        <nav className="navbar navbar-solid"><div className="nav-container"><a href="/" className="logo"><i className="fas fa-users"></i><span>HobbyBuddy</span></a></div></nav>
        <div className={styles.gamifiedScreen} style={{ padding: '20px' }}>
          <div className={styles.unlockIcon}>
            <i className={`fas ${TRAIT_ICONS[unlockedTrait] || 'fa-unlock'}`}></i>
          </div>
          <h2 className={styles.unlockTitle}>Unlocked: {TRAIT_VIBE_LABELS[unlockedTrait] || 'Trait'}!</h2>
          <p className={styles.unlockSubtitle}>Building your vibe profile...</p>
        </div>
      </>
    );
  }

  // --- QUIZ ---
  if (screen === 'quiz') {
    return (
      <>
        <div className="bg-mesh"><div className="orb orb-1"></div><div className="orb orb-2"></div><div className="orb orb-3"></div></div>
        <nav className="navbar navbar-solid">
          <div className="nav-container">
            <a href="/" className="logo"><i className="fas fa-users"></i><span>HobbyBuddy</span></a>
            <ul className="nav-menu"><li><span className="quiz-counter">{Math.min(currentIdx + 1, TOTAL)} / {TOTAL}</span></li></ul>
          </div>
        </nav>
        <div className={styles.gamifiedScreenFlexColumn}>
          <div className={styles.quizProgressWrapper}>
            <div className={`quiz-top-progress ${styles.quizTopProgress}`}>
              <div className="quiz-top-progress-fill" style={{ width: `${progress}%` }}></div>
            </div>
          </div>
          <div style={{ textAlign: 'center', margin: '12px 0 0' }}>
            <div className={styles.progressStepsCompact}>
              {['Start quiz', 'Answer 20 Qs', 'Pick hobbies', 'See your vibe'].map((label, i) => (
                <div key={i} className={styles.progressStepItem}>
                  <div className={styles.progressStepCircleSm} style={{
                    background: i <= activeStep ? 'var(--color-primary)' : 'var(--color-border)',
                    color: i <= activeStep ? 'white' : 'var(--color-text-muted)',
                  }}>
                    {i < activeStep ? '✓' : i + 1}
                  </div>
                  {i < 3 && <div className={styles.progressStepLineSm} style={{ background: i < activeStep ? 'var(--color-primary)' : 'var(--color-border)' }} />}
                </div>
              ))}
            </div>
            <span className={styles.progressLabel} style={{ color: 'var(--color-text-light)' }}>
              Finding your vibe... {progress}%
            </span>
          </div>
          <div className="quiz-card-container">
            <div className="quiz-card">
              <div className={`quiz-card-trait ${TRAIT_VIBE_CLASSES[traitIdx] || ''}`} style={{ marginBottom: '20px', fontSize: '0.78rem', padding: '5px 14px' }}>
                Vibe {Math.floor(currentIdx / 4) + 1}/5: {TRAIT_VIBE_LABELS[traitIdx]}
              </div>
              <p className="quiz-card-question">{questionText}</p>
              {currentIdx > 0 && (
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ marginBottom: 16, padding: '8px 16px' }}
                  onClick={() => {
                    const prev = currentIdx - 1;
                    setCurrentIdx(prev);
                    setProgress(Math.round((prev / TOTAL) * 100));
                  }}
                >
                  ← Indietro
                </button>
              )}
              <div className="quiz-scale">
                <div className="quiz-scale-labels">
                  <span>Strongly disagree</span>
                  <span>Strongly agree</span>
                </div>
                <div className="quiz-scale-options">
                  {SCALE_LABELS.map((label, i) => (
                    <button
                      key={i}
                      className={`quiz-scale-btn${answers[currentIdx] === i + 1 ? ' selected' : ''}`}
                      onClick={() => handleAnswer(i + 1)}
                    >
                      {i + 1}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </>
    );
  }

  // --- HOBBIES (categorized) ---
  if (screen === 'hobbies') {
    const hobbyCount = selectedHobbies.size;
    const isReady = hobbyCount >= 3;

    return (
      <>
        <div className="bg-mesh"><div className="orb orb-1"></div><div className="orb orb-2"></div><div className="orb orb-3"></div></div>
        <nav className="navbar navbar-solid"><div className="nav-container"><a href="/" className="logo"><i className="fas fa-users"></i><span>HobbyBuddy</span></a></div></nav>
        <div className={styles.gamifiedScreenBlock}>
          <div className={styles.hobbiesContainer}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}>
              <div className={styles.progressStepsCompact}>
                {['Start quiz', 'Answer 20 Qs', 'Pick hobbies', 'See your vibe'].map((label, i) => (
                  <div key={i} className={styles.progressStepItem}>
                    <div className={styles.progressStepCircleSm} style={{
                      background: i <= activeStep ? 'var(--color-primary)' : 'var(--color-border)',
                      color: i <= activeStep ? 'white' : 'var(--color-text-muted)',
                    }}>
                      {i < activeStep ? '✓' : i + 1}
                    </div>
                    {i < 3 && <div className={styles.progressStepLineSm} style={{ background: i < activeStep ? 'var(--color-primary)' : 'var(--color-border)' }} />}
                  </div>
                ))}
              </div>
            </div>
            <button
              type="button"
              className="btn-secondary"
              style={{ marginBottom: 12, padding: '8px 16px' }}
              onClick={() => { setCurrentIdx(TOTAL - 1); setScreen('quiz'); }}
            >
              ← Indietro alle domande
            </button>
            <h1 className={styles.hobbiesTitle}>What are your hobbies?</h1>
            <p className={styles.hobbiesSubtitle} style={{ color: 'var(--color-text-light)' }}>Pick 3–5 things you love doing.</p>

            {/* Selected count indicator — celebration state */}
            <div style={{ textAlign: 'center', marginBottom: 24 }}>
              {!isReady ? (
                <span className={styles.hobbyCountBadge}>
                  {hobbyCount} of 5 selected — pick {3 - hobbyCount} more
                </span>
              ) : (
                <div className={styles.hobbyCountReady}>
                  <span className={styles.hobbyCountReadyText}>
                    ✓ {hobbyCount} selected — you're ready!
                  </span>
                  {hobbyCount === 5 && (
                    <span className={styles.hobbyCountMax}>Maximum reached</span>
                  )}
                </div>
              )}
            </div>

            {/* Hobby categories */}
            {HOBBY_CATEGORIES.map((cat) => (
              <div key={cat.name} className={styles.hobbyCategory}>
                <h3 className={styles.hobbyCategoryTitle}>{cat.name}</h3>
                <div className={styles.hobbyCategoryOptions}>
                  {cat.hobbies.map((hobby) => (
                    <button key={hobby} className={`${selectedHobbies.has(hobby) ? 'btn-primary' : 'btn-secondary'} ${styles.hobbyChip}`} onClick={() => toggleHobby(hobby)}>
                      {hobby}
                    </button>
                  ))}
                </div>
              </div>
            ))}

            <div className={styles.hobbiesSubmitWrap}>
              <button
                className={`btn-primary btn-large ${isReady ? '' : styles.startQuizBtnDisabled}`}
                disabled={!isReady || submitting}
                onClick={submitTraits}
                style={{
                  minWidth: '220px',
                  cursor: isReady && !submitting ? 'pointer' : 'not-allowed',
                }}
              >
                {submitting ? <>Saving your vibe…</> : isReady ? <>Reveal my vibe <i className="fas fa-wand-magic-sparkles" style={{ marginLeft: 6 }}></i></> : <>Pick at least 3 to continue <i className="fas fa-arrow-down" style={{ marginLeft: 6 }}></i></>}
              </button>
            </div>
          </div>
        </div>
      </>
    );
  }

  // --- REVEAL ---
  if (screen === 'reveal' && archetype) {
    return (
      <>
        <div className="bg-mesh"><div className="orb orb-1"></div><div className="orb orb-2"></div><div className="orb orb-3"></div></div>
        <nav className="navbar navbar-solid"><div className="nav-container"><a href="/" className="logo"><i className="fas fa-users"></i><span>HobbyBuddy</span></a></div></nav>
        <div className={styles.gamifiedScreenBlock}>
          <div className={styles.revealContainer}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}>
              <div className={styles.progressStepsCompact}>
                {['Start quiz', 'Answer 20 Qs', 'Pick hobbies', 'See your vibe'].map((label, i) => (
                  <div key={i} className={styles.progressStepItem}>
                    <div className={styles.progressStepCircleSm} style={{
                      background: i <= activeStep ? 'var(--color-primary)' : 'var(--color-border)',
                      color: i <= activeStep ? 'white' : 'var(--color-text-muted)',
                    }}>
                      {i < activeStep ? '✓' : i + 1}
                    </div>
                    {i < 3 && <div className={styles.progressStepLineSm} style={{ background: i < activeStep ? 'var(--color-primary)' : 'var(--color-border)' }} />}
                  </div>
                ))}
              </div>
            </div>
            <h1 className={`gradient-text ${styles.revealTitle}`}>Your vibe is ready!</h1>
            <p className={styles.revealSubtitle} style={{ color: 'var(--color-text-light)' }}>Based on your answers, here's who you are.</p>

            <div className={styles.revealArchetype}>
              <p className={styles.revealArchetypeLabel}>Your Vibe Archetype</p>
              <h2 className={styles.revealArchetypeName}>{archetype.emoji} {archetype.name}</h2>
              <p className={styles.revealArchetypeDesc}>{archetype.desc}</p>
            </div>

            {/* What's next context */}
            <div className={styles.nextStepsCard}>
              <p className={styles.nextStepsTitle}>
                Here's what happens next:
              </p>
              <div className={styles.nextStepsList}>
                {[
                  { icon: 'fa-compass', text: 'Browse people near you who match your vibe' },
                  { icon: 'fa-paper-plane', text: 'Send a match request — they\'ll see your archetype' },
                  { icon: 'fa-calendar-days', text: 'Join local events and meetups with your people' },
                ].map((step, i) => (
                  <div key={i} className={styles.nextStepItem}>
                    <div className={styles.nextStepIcon}>
                      <i className={`fas ${step.icon}`}></i>
                    </div>
                    <span className={styles.nextStepText}>{step.text}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className={styles.revealCtaWrap}>
              {!token ? (
                <>
                  <button className={`btn-primary btn-large ${styles.revealCtaBtn}`} onClick={() => navigate('/register?from=quiz')}>
                    <i className="fas fa-rocket"></i> Save my vibe — create free account
                  </button>
                  <p style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', margin: 0 }}>
                    Your answers are saved on this device and will be attached to your account. No need to redo the quiz.
                  </p>
                </>
              ) : (
                <>
                  <button className={`btn-primary btn-large ${styles.revealCtaBtn}`} onClick={() => navigate('/welcome-tour')}>
                    <i className="fas fa-rocket"></i> Continue setup — 3 quick steps
                  </button>
                  <button className={`btn-secondary ${styles.revealCtaBtn}`} onClick={() => navigate('/dashboard')}>
                    Skip to Dashboard
                  </button>
                </>
              )}
              <button className={`btn-secondary ${styles.revealCtaBtn}`} onClick={() => shareVibe(archetype.name)}>
                <i className="fas fa-share-alt"></i> Share your vibe
              </button>
              <div className={styles.revealShareRow}>
                <button className={`btn-secondary ${styles.revealShareBtn}`} onClick={() => shareToWhatsApp(archetype.name)}>
                  <i className="fab fa-whatsapp" style={{ color: '#25D366' }}></i> WhatsApp
                </button>
                <button className={`btn-secondary ${styles.revealShareBtn}`} onClick={() => shareToTelegram(archetype.name)}>
                  <i className="fab fa-telegram" style={{ color: '#0088cc' }}></i> Telegram
                </button>
                <button className={`btn-secondary ${styles.revealShareBtn}`} onClick={() => shareToTwitter(archetype.name)}>
                  <i className="fab fa-x-twitter" style={{ color: '#1DA1F2' }}></i> Twitter
                </button>
              </div>
            </div>
          </div>
        </div>
      </>
    );
  }

  // Fallback
  return (
    <div className={styles.fallbackSpinner}>
      <div className="spinner-border"></div>
    </div>
  );
}
