import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import styles from '../styles/landing.module.css';
import { useAuth } from '../context/useAuth';

const HOBBY_MARQUEE = [
  { icon: 'fa-camera', label: 'Photography' },
  { icon: 'fa-person-running', label: 'Running' },
  { icon: 'fa-mug-hot', label: 'Coffee' },
  { icon: 'fa-person-hiking', label: 'Hiking' },
  { icon: 'fa-dice', label: 'Board games' },
  { icon: 'fa-utensils', label: 'Cooking' },
  { icon: 'fa-bicycle', label: 'Cycling' },
  { icon: 'fa-music', label: 'Live music' },
  { icon: 'fa-person-swimming', label: 'Swimming' },
  { icon: 'fa-book-open', label: 'Book clubs' },
  { icon: 'fa-mountain', label: 'Climbing' },
  { icon: 'fa-palette', label: 'Painting' },
];

const VIBE_OPTIONS = [
  {
    emoji: '🥾',
    title: 'Trail + coffee',
    desc: 'Fresh air, then a long chat over coffee.',
    trait: 'Curiosity',
    result: 'You light up exploring new places — you’ll click with people who love a plan that turns into an adventure.',
  },
  {
    emoji: '🎲',
    title: 'Game night',
    desc: 'Board games, snacks, friendly rivalry.',
    trait: 'Social style',
    result: 'You come alive in a group — your people are the ones who turn an ordinary evening into the highlight of the week.',
  },
  {
    emoji: '📖',
    title: 'Slow morning',
    desc: 'A good book and nowhere to rush to.',
    trait: 'Chill factor',
    result: 'You recharge slowly and connect deeply — your people are the calm, easygoing ones who get it.',
  },
];

const TRAITS = [
  { icon: 'fa-lightbulb', color: '#ff6b35', title: 'Curiosity', desc: 'Adventure seeker or homebody — find someone with the same spark.' },
  { icon: 'fa-fire', color: '#c2410c', title: 'Energy', desc: 'How fired up you get about the things you love.' },
  { icon: 'fa-comments', color: '#c026d3', title: 'Social style', desc: 'Deep one-on-one chats or electric group hangouts — your call.' },
  { icon: 'fa-heart', color: '#e11d48', title: 'Warmth', desc: 'The kindness and generosity you bring to every friendship.' },
  { icon: 'fa-wind', color: '#16a34a', title: 'Chill factor', desc: 'Keeping calm and easygoing when life gets busy.' },
];

const WHY_ITEMS = [
  { icon: 'fa-calendar-check', label: 'Real events & hangouts', desc: 'Show up together, not just scroll', color: '#c2410c' },
  { icon: 'fa-shield-halved', label: 'Profiles you can trust', desc: 'Real people, real interests — no games', color: '#10b981' },
  { icon: 'fa-location-dot', label: 'Right in your neighborhood', desc: 'Meet locals who are just around the corner', color: '#f43f5e' },
];

const STEPS = [
  { num: '1', title: 'Take the Quiz', desc: 'A quick 20-question personality quiz — takes about 3 minutes and it’s actually fun. Promise.', icon: 'fa-brain', color: '#c2410c' },
  { num: '2', title: 'Get Matched', desc: 'Our matching finds locals who share your energy and get you.', icon: 'fa-heart', color: '#ec4899' },
  { num: '3', title: 'Show Up & Connect', desc: 'Grab coffee, hit a local event, or just hang out. Real life starts here.', icon: 'fa-calendar-days', color: '#10b981' },
];

export default function Landing() {
  const { token } = useAuth();
  const [searchParams] = useSearchParams();
  const [scrolled, setScrolled] = useState(false);
  const [showStickyCta, setShowStickyCta] = useState(false);
  const [visibleSections, setVisibleSections] = useState(new Set());
  const [vibePick, setVibePick] = useState(null);
  const sectionRefs = useRef([]);

  /* ── Referral param persistence ── */
  useEffect(() => {
    const ref = searchParams.get('ref');
    if (ref) sessionStorage.setItem('hobbybuddy_ref', ref);
  }, [searchParams]);

  /* ── Navbar scroll state ── */
  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 60);
      // Sticky CTA only after the hero (and its own CTA) has scrolled
      // away — otherwise mobile shows the same button twice at once.
      setShowStickyCta(window.scrollY > Math.min(720, window.innerHeight * 0.8));
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  /* ── Section visibility observer ── */
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setVisibleSections((prev) => new Set([...prev, entry.target.dataset.section]));
          }
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -50px 0px' }
    );
    sectionRefs.current.forEach((ref) => {
      if (ref) observer.observe(ref);
    });
    return () => observer.disconnect();
  }, []);

  const isVisible = (section) => visibleSections.has(section);
  const pickedVibe = vibePick !== null ? VIBE_OPTIONS[vibePick] : null;

  return (
    <>
      {/* ═══════════ NAVBAR ═══════════ */}
      <nav className={scrolled ? `${styles.landingNav} ${styles.scrolled}` : styles.landingNav}>
        <div className={styles.navInner}>
          <Link to="/" className={styles.navLogo}>
            <span className={styles.navLogoMark} aria-hidden="true">
              <i className="fas fa-users"></i>
            </span>
            <span>HobbyBuddy</span>
          </Link>
          <div className={styles.navActions}>
            {token ? (
              <Link to="/dashboard" className={styles.navCta}>
                Go to Dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className={styles.navSignIn}>Sign In</Link>
                <Link to="/register" className={styles.navCta}>
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </nav>

      <main>

        {/* ═══════════ HERO ═══════════ */}
        <section className={styles.heroSection}>
          <div className={`${styles.heroOrb} ${styles.heroOrbOne}`} aria-hidden="true" />
          <div className={`${styles.heroOrb} ${styles.heroOrbTwo}`} aria-hidden="true" />

          <div className={styles.heroGrid}>

            {/* Left — Text content */}
            <div className={styles.heroContent}>
              <div className={styles.heroTag}>
                <span className={styles.heroTagDot}></span>
                Friendships start here
              </div>

              <h1 className={styles.heroTitle}>
                Find your people.
                <span className={styles.heroTitleAccent}>Your vibe attracts your tribe.</span>
              </h1>

              <p className={styles.heroCopy}>
                Finding your people shouldn’t feel impossible. HobbyBuddy connects you with
                locals who share your hobbies, get your energy, love the same things you do,
                and <strong>actually want to show up</strong>.
              </p>

              <div className={styles.heroCtas}>
                <Link to={token ? '/dashboard' : '/register'} className={styles.heroCtaPrimary}>
                  <span>{token ? 'Go to Dashboard' : 'Join Free'}</span>
                  <i className="fas fa-arrow-right"></i>
                </Link>
                <a href="#how" className={styles.heroCtaSecondary}>
                  How it works <i className="fas fa-angle-down" style={{ fontSize: '0.75rem' }}></i>
                </a>
              </div>

              <div className={styles.heroSocialProof}>
                <div className={styles.heroAvatars} aria-hidden="true">
                  <span className={styles.heroAvatar} style={{ background: 'linear-gradient(135deg, #c2410c, #f43f5e)' }}>A</span>
                  <span className={styles.heroAvatar} style={{ background: 'linear-gradient(135deg, #d97706, #c2410c)' }}>M</span>
                  <span className={styles.heroAvatar} style={{ background: 'linear-gradient(135deg, #059669, #10b981)' }}>S</span>
                  <span className={styles.heroAvatar} style={{ background: 'linear-gradient(135deg, #1a1a2e, #475569)' }}>+</span>
                </div>
                <div className={styles.reviewText}>
                  <strong>Real people.</strong> Real friendships. No swiping.
                </div>
              </div>
            </div>

            {/* Right — Layered match visual */}
            <div className={styles.heroVisual}>
              <div className={styles.heroCard} style={{
                backgroundImage: 'url(https://images.unsplash.com/photo-1529156069898-49953e39b3ac?w=800&q=80)',
              }}>
                <div className={styles.heroCardOverlay}>
                  <div>
                    <h2 className={styles.heroCardNames}>New friends nearby</h2>
                    <div className={styles.heroCardChips}>
                      <span className={styles.heroCardChip}>📷 Photography</span>
                      <span className={styles.heroCardChip}>🏃 Running</span>
                      <span className={styles.heroCardChip}>☕ Coffee</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className={`${styles.floatCard} ${styles.floatCardMatch}`}>
                <div className={styles.floatCardLabel}>Vibe match</div>
                <div className={styles.floatCardMatchRow}>
                  <span className={styles.floatCardMatchText}>You both love sunrise hikes</span>
                </div>
              </div>

              <div className={`${styles.floatCard} ${styles.floatCardTrait}`}>
                <div className={styles.floatCardTraitRow}>
                  <span className={styles.floatCardTraitIcon}>
                    <i className="fas fa-fire"></i>
                  </span>
                  <span className={styles.floatCardTraitText}>
                    High energy
                    <span>Same energy, same pace</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ═══════════ HOBBY MARQUEE ═══════════ */}
        <div className={styles.marquee} aria-label="Hobbies people match on">
          <div className={styles.marqueeTrack}>
            {HOBBY_MARQUEE.map((hobby) => (
              <span key={hobby.label} className={styles.marqueeChip}>
                <i className={`fas ${hobby.icon}`}></i> {hobby.label}
              </span>
            ))}
            {HOBBY_MARQUEE.map((hobby) => (
              <span key={`dup-${hobby.label}`} className={styles.marqueeChip} aria-hidden="true">
                <i className={`fas ${hobby.icon}`}></i> {hobby.label}
              </span>
            ))}
          </div>
        </div>

        {/* ═══════════ VIBE QUIZ TEASER ═══════════ */}
        <section className={styles.sectionQuiz}>
          <div className={styles.quizTeaserInner}>
            <span className={styles.sectionLabel}>Taste the quiz</span>
            <h2 className={styles.sectionTitle}>What’s your perfect Saturday?</h2>
            <p className={styles.sectionSubtitle}>
              Pick one — we’ll show you a glimpse of what your vibe says about you.
              The full quiz takes 3 minutes.
            </p>

            <div className={styles.quizTeaserCard}>
              <div className={styles.quizTeaserQuestion}>Your perfect Saturday is…</div>
              <div className={styles.quizTeaserHint}>Tap an option to see your vibe lean.</div>

              <div className={styles.quizOptions} role="group" aria-label="Perfect Saturday options">
                {VIBE_OPTIONS.map((option, i) => (
                  <button
                    key={option.title}
                    type="button"
                    className={vibePick === i ? `${styles.quizOption} ${styles.quizOptionSelected}` : styles.quizOption}
                    aria-pressed={vibePick === i}
                    onClick={() => setVibePick(i)}
                  >
                    <span className={styles.quizOptionEmoji} aria-hidden="true">{option.emoji}</span>
                    <span className={styles.quizOptionTitle}>{option.title}</span>
                    <span className={styles.quizOptionDesc}>{option.desc}</span>
                  </button>
                ))}
              </div>

              {pickedVibe && (
                <div className={styles.quizResult} role="status">
                  <div className={styles.quizResultTitle}>
                    Your vibe leans <span>{pickedVibe.trait}</span>
                  </div>
                  <p className={styles.quizResultBody}>{pickedVibe.result}</p>
                  <Link to="/quiz" className={styles.quizResultCta}>
                    Take the full quiz — it’s free <i className="fas fa-arrow-right"></i>
                  </Link>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ═══════════ VIBE ENGINE ═══════════ */}
        <section
          ref={(el) => (sectionRefs.current[0] = el)}
          data-section="science"
          id="science"
          className={styles.sectionVibe}
          style={{
            opacity: isVisible('science') ? 1 : 0,
            transform: isVisible('science') ? 'translateY(0)' : 'translateY(40px)',
          }}
        >
          <div className={styles.sectionVibeInner}>
            <span className={styles.sectionLabel}>
              How matching works
            </span>

            <h2 className={styles.sectionTitle}>Made for real connections</h2>

            <p className={styles.sectionSubtitle}>
              We look at what lights you up, how you connect with others, and what makes you — you. Then we introduce you to people who just click.
            </p>

            {/* Row 1 — 3 cards */}
            <div className={styles.traitsRow}>
              {TRAITS.slice(0, 3).map((trait, i) => (
                <div
                  key={trait.title}
                  className={styles.traitCard}
                  style={{
                    '--trait-color': trait.color,
                    opacity: isVisible('science') ? 1 : 0,
                    transform: isVisible('science') ? 'translateY(0)' : 'translateY(30px)',
                    transition: `all 0.55s cubic-bezier(0.16, 1, 0.3, 1) ${i * 0.09}s`,
                  }}
                >
                  <div className={styles.traitIcon}>
                    <i className={`fas ${trait.icon}`}></i>
                  </div>
                  <h3>{trait.title}</h3>
                  <p>{trait.desc}</p>
                </div>
              ))}
            </div>

            {/* Row 2 — 2 cards, centered */}
            <div className={styles.traitsRowBottom}>
              {TRAITS.slice(3).map((trait, i) => (
                <div
                  key={trait.title}
                  className={styles.traitCard}
                  style={{
                    '--trait-color': trait.color,
                    opacity: isVisible('science') ? 1 : 0,
                    transform: isVisible('science') ? 'translateY(0)' : 'translateY(30px)',
                    transition: `all 0.55s cubic-bezier(0.16, 1, 0.3, 1) ${(i + 3) * 0.09}s`,
                  }}
                >
                  <div className={styles.traitIcon}>
                    <i className={`fas ${trait.icon}`}></i>
                  </div>
                  <h3>{trait.title}</h3>
                  <p>{trait.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ═══════════ WHY PEOPLE CHOOSE US ═══════════ */}
        <section
          ref={(el) => (sectionRefs.current[1] = el)}
          data-section="stats"
          className={styles.sectionStats}
          style={{
            opacity: isVisible('stats') ? 1 : 0,
            transform: isVisible('stats') ? 'translateY(0)' : 'translateY(40px)',
          }}
        >
          <div className={styles.statsInner}>
            <span className={styles.sectionLabel}>
              Why people choose us
            </span>

            <h2 className={styles.sectionTitle}>Built for real friendships</h2>

            <p className={styles.sectionSubtitle}>
              No swiping. No games. Just people who actually want to show up.
            </p>

            <div className={styles.statsList}>
              {WHY_ITEMS.map((stat, i) => (
                <div
                  key={stat.label}
                  className={styles.statItem}
                  style={{
                    '--stat-color': stat.color,
                    opacity: isVisible('stats') ? 1 : 0,
                    transform: isVisible('stats') ? 'translateY(0)' : 'translateY(20px)',
                    transition: `all 0.5s cubic-bezier(0.16, 1, 0.3, 1) ${i * 0.1}s`,
                  }}
                >
                  <div className={styles.statIcon}>
                    <i className={`fas ${stat.icon}`}></i>
                  </div>
                  <div className={styles.statLabel}>{stat.label}</div>
                  <div className={styles.statDesc}>{stat.desc}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ═══════════ HOW IT WORKS ═══════════ */}
        <section
          ref={(el) => (sectionRefs.current[2] = el)}
          data-section="how"
          id="how"
          className={styles.sectionHow}
          style={{
            opacity: isVisible('how') ? 1 : 0,
            transform: isVisible('how') ? 'translateY(0)' : 'translateY(40px)',
          }}
        >
          <div className={styles.stepsInner}>
            <h2 className={styles.sectionTitle}>Three steps to your next real friendship</h2>
            <p className={styles.sectionSubtitle}>
              It’s quick, free, and actually fun.
            </p>

            <div className={styles.stepsGrid}>
              {STEPS.map((step, i) => (
                <div
                  key={step.num}
                  className={styles.stepCard}
                  style={{
                    '--step-color': step.color,
                    opacity: isVisible('how') ? 1 : 0,
                    transform: isVisible('how') ? 'translateY(0)' : 'translateY(30px)',
                    transition: `all 0.55s cubic-bezier(0.16, 1, 0.3, 1) ${i * 0.14}s`,
                  }}
                >
                  <div className={styles.stepNumber}>{step.num}</div>
                  <div className={styles.stepIcon}>
                    <i className={`fas ${step.icon}`}></i>
                  </div>
                  <h3>{step.title}</h3>
                  <p>{step.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ═══════════ FINAL CTA ═══════════ */}
        <section
          ref={(el) => (sectionRefs.current[3] = el)}
          data-section="cta"
          className={styles.sectionCta}
          style={{
            opacity: isVisible('cta') ? 1 : 0,
            transform: isVisible('cta') ? 'translateY(0)' : 'translateY(40px)',
          }}
        >
          <div className={styles.ctaBox}>
            <h2 className={styles.ctaTitle}>
              Your next great friendship<br />starts here.
            </h2>
            <p className={styles.ctaCopy}>
              Come find them — they’re already looking for you.
            </p>
            <Link to={token ? '/dashboard' : '/register'} className={styles.ctaButton}>
              <span>{token ? 'Go to Dashboard' : 'Join Free'}</span>
              <i className="fas fa-arrow-right"></i>
            </Link>
            <div className={styles.ctaBadges}>
              <span className={styles.ctaBadge}>
                <i className="fas fa-check"></i> Free Forever
              </span>
              <span className={styles.ctaBadge}>
                <i className="fas fa-lock"></i> Private &amp; Secure
              </span>
              <span className={styles.ctaBadge}>
                <i className="fas fa-xmark"></i> Cancel Anytime
              </span>
            </div>
          </div>
        </section>

        {/* ═══════════ FOOTER ═══════════ */}
        <footer className={styles.footer}>
          <div className={styles.footerInner}>
            <div className={styles.footerBrand}>
              <Link to="/" className={styles.navLogo}>
                <span className={styles.navLogoMark} aria-hidden="true">
                  <i className="fas fa-users"></i>
                </span>
                <span>HobbyBuddy</span>
              </Link>
              <p className={styles.footerBrandText}>
                Making it easier for adults to make real friends. No swiping. No games. Just people.
              </p>
            </div>
            <div className={styles.footerLinks}>
              <div className={styles.footerCol}>
                <h4 className={styles.footerColTitle}>Platform</h4>
                <ul>
                  {token ? (
                    <li><Link to="/dashboard">Go to Dashboard</Link></li>
                  ) : (
                    <>
                      <li><Link to="/login">Sign In</Link></li>
                      <li><Link to="/register">Create Account</Link></li>
                    </>
                  )}
                  <li><Link to="/quiz">Personality Quiz</Link></li>
                </ul>
              </div>
              <div className={styles.footerCol}>
                <h4 className={styles.footerColTitle}>Legal</h4>
                <ul>
                  <li><Link to="/faq">FAQ</Link></li>
                  <li><Link to="/help">Help</Link></li>
                  <li><Link to="/contact">Contact</Link></li>
                  <li><Link to="/cookie-policy">Cookie Policy</Link></li>
                  <li><Link to="/privacy">Privacy Policy</Link></li>
                  <li><Link to="/terms">Terms of Service</Link></li>
                  <li><a href="https://github.com/Yassi0022/hobbybuddy/issues" target="_blank" rel="noreferrer">GitHub</a></li>
                </ul>
              </div>
            </div>
          </div>
          <div className={styles.footerBottom}>
            &copy; {new Date().getFullYear()} HobbyBuddy. All rights reserved.
          </div>
        </footer>
      </main>

      {/* ── Mobile sticky CTA ── */}
      <div className={showStickyCta ? `${styles.mobileStickyCta} ${styles.mobileStickyCtaVisible}` : styles.mobileStickyCta}>
        <Link to={token ? '/dashboard' : '/register'} className={styles.mobileStickyCtaButton} tabIndex={showStickyCta ? 0 : -1}>
          {token ? 'Go to Dashboard' : 'Join Free'} <i className="fas fa-arrow-right"></i>
        </Link>
      </div>
    </>
  );
}
