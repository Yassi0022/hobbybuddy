import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import styles from '../styles/landing.module.css';
import { useAuth } from '../context/useAuth';
import { API_BASE_URL } from '../utils/constants';
import { captureSrc } from '../utils/funnel';
import { shareLandingWhatsApp, shareLink } from '../utils/share';
import { showToast } from '../utils/toast';

/**
 * Catchy Palermo landing — understood in 3 seconds, value before account:
 * real upcoming events in Palermo are visible without registering, people
 * are shown qualitatively by hobby (never percentages, never invented
 * counters), and the honest state is stated plainly: appena aperta a
 * Palermo. The account is only for RSVP and writing to people.
 */

const HOBBY_GROUPS = [
  { icon: 'fa-music', title: 'Musica a Palermo', desc: 'Concerti, opera e live: persone che amano andarci in piccolo gruppo.' },
  { icon: 'fa-camera', title: 'Fotografia a Palermo', desc: 'Mostre fotografiche e uscite foto: stessa passione, stesso ritmo.' },
  { icon: 'fa-masks-theater', title: 'Teatro e danza', desc: 'Spettacoli da vivere insieme, con ritrovo chiaro prima di entrare.' },
  { icon: 'fa-utensils', title: 'Cucina e food', desc: 'Lezioni e cene condivise: si cucina, si cena, ci si conosce.' },
  { icon: 'fa-futbol', title: 'Sport dal vivo', desc: 'Partite ed eventi sportivi con compagnia, non da soli in curva.' },
  { icon: 'fa-palette', title: 'Arte e mostre', desc: 'Musei e mostre in città, con chi li guarda con i tuoi occhi.' },
];

const STEPS = [
  { num: '1', title: 'Guarda gli eventi veri', desc: 'Concerti, mostre, teatro, cucina e sport a Palermo — senza account.', icon: 'fa-ticket', color: '#c2410c' },
  { num: '2', title: 'Quiz da 1 minuto', desc: 'Scegli i tuoi hobby e la tua vibe: niente swipe infiniti.', icon: 'fa-heart', color: '#ec4899' },
  { num: '3', title: 'Ci si vede dal vivo', desc: 'Fai RSVP, ritrovo chiaro, piccolo gruppo in un luogo pubblico.', icon: 'fa-people-group', color: '#10b981' },
];

const SAFETY = [
  { icon: 'fa-eye', label: 'Guardare è libero', desc: 'Eventi e anteprima gruppi sono pubblici. L’account serve solo per fare RSVP e scrivere alle persone.' },
  { icon: 'fa-envelope-circle-check', label: 'Email verificata', desc: 'Per partecipare a un evento serve un account con email verificata. Niente RSVP anonimi.' },
  { icon: 'fa-shield-halved', label: 'Segnala e Blocca', desc: 'Ogni profilo e messaggio ha Segnala e Blocca. Primo incontro sempre a un evento pubblico.' },
];

function EventPreviewCard({ event }) {
  const date = event.date ? new Date(event.date) : null;
  const faces = (event.participants || []).filter((p) => p?.name);
  return (
    <Link to={`/events/${event.id}`} className={styles.eventPreviewCard}>
      <span className={styles.eventPreviewDate}>
        {date ? date.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' }) : ''}
        {date && <small>{date.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}</small>}
      </span>
      <span className={styles.eventPreviewBody}>
        <strong>{event.title}</strong>
        <small>
          <i className="fas fa-location-dot" aria-hidden="true" /> {event.location || event.city}
          {event.priceLabel ? ` · biglietti ${event.priceLabel}` : ''}
        </small>
        <small className={styles.eventPreviewFaces}>
          {faces.length > 0
            ? `Ci sono anche loro: ${faces.map((p) => p.name).join(', ')}`
            : 'Sii tra i primi a dire «ci vengo»'}
        </small>
      </span>
      <span className={styles.eventPreviewCta}>Vedi evento →</span>
    </Link>
  );
}

export default function Landing() {
  const { token } = useAuth();
  const [searchParams] = useSearchParams();
  const [scrolled, setScrolled] = useState(false);
  const [showStickyCta, setShowStickyCta] = useState(false);
  const [events, setEvents] = useState(null);

  useEffect(() => {
    captureSrc();
    const ref = searchParams.get('ref');
    if (ref) sessionStorage.setItem('hobbybuddy_ref', ref);
  }, [searchParams]);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 60);
      setShowStickyCta(window.scrollY > Math.min(720, window.innerHeight * 0.8));
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Real Palermo events, public endpoint, no account. If the backend is
  // cold-starting we say so honestly instead of inventing sample events.
  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE_URL}/api/events?city=Palermo&when=upcoming&size=6`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('events'))))
      .then((json) => { if (!cancelled) setEvents(json.events || []); })
      .catch(() => { if (!cancelled) setEvents([]); });
    return () => { cancelled = true; };
  }, []);

  const shareUrl = `${window.location.origin}/?src=whatsapp`;

  return (
    <>
      <nav className={scrolled ? `${styles.landingNav} ${styles.scrolled}` : styles.landingNav}>
        <div className={styles.navInner}>
          <Link to="/" className={styles.navLogo}>
            <span className={styles.navLogoMark} aria-hidden="true"><i className="fas fa-users" /></span>
            <span>HobbyBuddy</span>
          </Link>
          <div className={styles.navActions}>
            {token ? (
              <Link to="/dashboard" className={styles.navCta}>Vai alla home</Link>
            ) : (
              <>
                <Link to="/login" className={styles.navSignIn}>Accedi</Link>
                <Link to="/events?city=Palermo" className={styles.navCta}>Eventi a Palermo</Link>
              </>
            )}
          </div>
        </div>
      </nav>

      <main>
        <section className={`${styles.heroSection} ${styles.heroCompact}`}>
          <div className={`${styles.heroOrb} ${styles.heroOrbOne}`} aria-hidden="true" />
          <div className={`${styles.heroOrb} ${styles.heroOrbTwo}`} aria-hidden="true" />
          <div className={styles.heroGrid}>
            <div className={styles.heroContent}>
              <p className={styles.heroEyebrow}>Appena aperta a Palermo · gratis</p>
              <h1 className={styles.heroTitle}>
                A Palermo, non andare più da solo
                <span className={styles.heroTitleAccent}>alle cose che ami.</span>
              </h1>
              <p className={styles.heroCopy}>
                HobbyBuddy ti mostra <strong>eventi veri in città</strong> e{' '}
                <strong>persone con i tuoi stessi hobby</strong> con cui andarci.
                Musica, fotografia, teatro, cucina, sport — in piccoli gruppi, dal vivo.
              </p>
              <div className={styles.heroCtas}>
                <Link to="/events?city=Palermo" className={styles.heroCtaPrimary}>
                  <span>Scopri gli eventi a Palermo</span>
                  <i className="fas fa-arrow-right" aria-hidden="true" />
                </Link>
                <Link to="/quiz" className={styles.heroCtaSecondary}>
                  Oppure inizia dai tuoi hobby (1 minuto)
                </Link>
              </div>
              <p className={styles.heroMicroTrust}>
                Gratis · Senza account per guardare · Fatta a Palermo, appena aperta: entri tra i primi
              </p>
              <div className={styles.heroShareRow}>
                <button type="button" onClick={() => shareLandingWhatsApp(shareUrl)}>
                  <i className="fab fa-whatsapp" aria-hidden="true" /> Condividi su WhatsApp
                </button>
                <button type="button" onClick={async () => {
                  const result = await shareLink({
                    title: 'HobbyBuddy Palermo',
                    text: 'A Palermo, non andare più da solo alle cose che ami: eventi veri + persone con i tuoi hobby.',
                    url: shareUrl,
                  });
                  if (result === 'copied') showToast('Link copiato: incollalo dove vuoi (anche su Instagram)', 'success');
                }}>
                  <i className="fas fa-share-nodes" aria-hidden="true" /> Condividi / copia link
                </button>
              </div>
            </div>

            <div className={styles.heroEvents} aria-label="Prossimi eventi a Palermo">
              <h2 className={styles.heroEventsTitle}>
                <i className="fas fa-ticket" aria-hidden="true" /> Prossimi eventi veri a Palermo
              </h2>
              {events === null ? (
                <p className={styles.heroEventsEmpty}>Carico gli eventi di Palermo…</p>
              ) : events.length > 0 ? (
                <>
                  {events.slice(0, 3).map((event) => (
                    <EventPreviewCard key={event.id} event={event} />
                  ))}
                  <Link to="/events?city=Palermo" className={styles.heroEventsMore}>
                    Vedi tutti gli eventi a Palermo →
                  </Link>
                </>
              ) : (
                <p className={styles.heroEventsEmpty}>
                  Gli eventi si stanno caricando: se il server si sta svegliando,
                  riprova tra qualche secondo — oppure{' '}
                  <Link to="/events?city=Palermo">apri la lista eventi</Link>.
                </p>
              )}
            </div>
          </div>
        </section>

        <section className={styles.sectionVibe}>
          <div className={styles.sectionVibeInner}>
            <span className={styles.sectionLabel}>Persone con i tuoi hobby</span>
            <h2 className={styles.sectionTitle}>Piccoli gruppi, stessa passione</h2>
            <p className={styles.sectionSubtitle}>
              Niente swipe e niente chat infinite: parti da quello che ti piace fare
              e trovi chi lo condivide a Palermo. Siamo appena aperti, quindi i primi
              gruppi si stanno formando adesso — chi entra ora li sceglie.
            </p>
            <div className={styles.traitsRow}>
              {HOBBY_GROUPS.slice(0, 3).map((group, i) => (
                <div key={group.title} className={styles.traitCard} style={{ '--trait-color': ['#c2410c', '#ec4899', '#7c3aed'][i] }}>
                  <div className={styles.traitIcon}><i className={`fas ${group.icon}`} aria-hidden="true" /></div>
                  <h3>{group.title}</h3>
                  <p>{group.desc}</p>
                </div>
              ))}
            </div>
            <div className={styles.traitsRowBottom}>
              {HOBBY_GROUPS.slice(3).map((group, i) => (
                <div key={group.title} className={styles.traitCard} style={{ '--trait-color': ['#d97706', '#16a34a', '#0891b2'][i] }}>
                  <div className={styles.traitIcon}><i className={`fas ${group.icon}`} aria-hidden="true" /></div>
                  <h3>{group.title}</h3>
                  <p>{group.desc}</p>
                </div>
              ))}
            </div>
            <p style={{ textAlign: 'center', marginTop: 28 }}>
              <Link to="/quiz" className={styles.quizResultCta}>
                Vedi chi condivide i tuoi hobby — quiz da 1 minuto <i className="fas fa-arrow-right" aria-hidden="true" />
              </Link>
            </p>
          </div>
        </section>

        <section className={styles.sectionHow} id="how">
          <div className={styles.stepsInner}>
            <h2 className={styles.sectionTitle}>Come funziona</h2>
            <p className={styles.sectionSubtitle}>Valore prima dell’account: guardi, poi decidi.</p>
            <div className={styles.stepsGrid}>
              {STEPS.map((step) => (
                <div key={step.num} className={styles.stepCard} style={{ '--step-color': step.color }}>
                  <div className={styles.stepNumber}>{step.num}</div>
                  <div className={styles.stepIcon}><i className={`fas ${step.icon}`} aria-hidden="true" /></div>
                  <h3>{step.title}</h3>
                  <p>{step.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className={styles.sectionStats}>
          <div className={styles.statsInner}>
            <span className={styles.sectionLabel}>Prima di entrare, le cose serie</span>
            <h2 className={styles.sectionTitle}>Fatta per incontrarsi dal vivo, con calma</h2>
            <p className={styles.sectionSubtitle}>
              Non è un’app di dating: è per fare cose insieme partendo da un hobby,
              in piccoli gruppi e luoghi pubblici.
            </p>
            <div className={styles.statsList}>
              {SAFETY.map((item) => (
                <div key={item.label} className={styles.statItem}>
                  <div className={styles.statIcon}><i className={`fas ${item.icon}`} aria-hidden="true" /></div>
                  <div className={styles.statLabel}>{item.label}</div>
                  <div className={styles.statDesc}>{item.desc}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className={styles.sectionCta}>
          <div className={styles.ctaBox}>
            <h2 className={styles.ctaTitle}>Il prossimo evento a Palermo<br />non farlo da solo.</h2>
            <p className={styles.ctaCopy}>
              Guarda gli eventi veri, fai il quiz da 1 minuto, unisciti a un piccolo gruppo.
            </p>
            <Link to="/events?city=Palermo" className={styles.ctaButton}>
              <span>Scopri gli eventi a Palermo</span>
              <i className="fas fa-arrow-right" aria-hidden="true" />
            </Link>
            <div className={styles.ctaBadges}>
              <span className={styles.ctaBadge}><i className="fas fa-check" aria-hidden="true" /> Gratis</span>
              <span className={styles.ctaBadge}><i className="fas fa-eye" aria-hidden="true" /> Senza account per guardare</span>
              <span className={styles.ctaBadge}><i className="fas fa-location-dot" aria-hidden="true" /> Appena aperta a Palermo</span>
            </div>
          </div>
        </section>

        <footer className={styles.footer}>
          <div className={styles.footerInner}>
            <div className={styles.footerBrand}>
              <Link to="/" className={styles.navLogo}>
                <span className={styles.navLogoMark} aria-hidden="true"><i className="fas fa-users" /></span>
                <span>HobbyBuddy</span>
              </Link>
              <p className={styles.footerBrandText}>
                Eventi veri a Palermo e persone con i tuoi hobby con cui andarci.
                Appena aperta: cresce con il passaparola, senza pubblicità.
              </p>
            </div>
            <div className={styles.footerLinks}>
              <div className={styles.footerCol}>
                <h4 className={styles.footerColTitle}>Inizia</h4>
                <ul>
                  <li><Link to="/events?city=Palermo">Eventi a Palermo</Link></li>
                  <li><Link to="/quiz">Quiz hobby (1 minuto)</Link></li>
                  {token ? (
                    <li><Link to="/dashboard">Vai alla home</Link></li>
                  ) : (
                    <>
                      <li><Link to="/login">Accedi</Link></li>
                      <li><Link to="/register">Crea account gratis</Link></li>
                    </>
                  )}
                </ul>
              </div>
              <div className={styles.footerCol}>
                <h4 className={styles.footerColTitle}>Legale</h4>
                <ul>
                  <li><Link to="/faq">FAQ</Link></li>
                  <li><Link to="/help">Aiuto</Link></li>
                  <li><Link to="/contact">Contatti</Link></li>
                  <li><Link to="/cookie-policy">Cookie Policy</Link></li>
                  <li><Link to="/privacy">Privacy Policy</Link></li>
                  <li><Link to="/terms">Termini di servizio</Link></li>
                </ul>
              </div>
            </div>
          </div>
          <div className={styles.footerBottom}>
            &copy; {new Date().getFullYear()} HobbyBuddy · Palermo
          </div>
        </footer>
      </main>

      <div className={showStickyCta ? `${styles.mobileStickyCta} ${styles.mobileStickyCtaVisible}` : styles.mobileStickyCta}>
        <Link to="/events?city=Palermo" className={styles.mobileStickyCtaButton} tabIndex={showStickyCta ? 0 : -1}>
          Scopri gli eventi a Palermo <i className="fas fa-arrow-right" aria-hidden="true" />
        </Link>
      </div>
    </>
  );
}
