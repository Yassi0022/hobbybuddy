import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { API_BASE_URL } from '../utils/constants';
import { shareLink, shareToWhatsAppUrl } from '../utils/share';
import { showToast } from '../utils/toast';

/**
 * Batch3 shareable public profile (/p/:slug). Exists only if the owner
 * opted in; shows first name, city, hobbies, qualitative vibe and the
 * light email-verified badge. No contacts, no scores, no counters.
 */
export default function PublicProfile() {
  const { slug } = useParams();
  const [profile, setProfile] = useState(null);
  const [state, setState] = useState('loading');

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE_URL}/api/public/profiles/${encodeURIComponent(slug)}`)
      .then(async (res) => {
        if (cancelled) return;
        if (!res.ok) { setState('missing'); return; }
        const data = await res.json();
        setProfile(data);
        setState('ready');
        document.title = `${data.firstName} a ${data.city || 'Palermo'} | HobbyBuddy`;
        const setMeta = (prop, content) => {
          let el = document.querySelector(`meta[property="${prop}"]`);
          if (!el) { el = document.createElement('meta'); el.setAttribute('property', prop); document.head.appendChild(el); }
          el.setAttribute('content', content);
        };
        setMeta('og:title', `${data.firstName} su HobbyBuddy — hobby e vibe`);
        setMeta('og:description', `A ${data.city || 'Palermo'} per ${(data.hobbies || []).join(', ') || 'nuove amicizie'}. Trova chi ci va con te.`);
        setMeta('og:url', window.location.href);
      })
      .catch(() => { if (!cancelled) setState('missing'); });
    return () => { cancelled = true; };
  }, [slug]);

  if (state === 'loading') {
    return <main className="hb-page" style={{ textAlign: 'center' }} role="status" aria-label="Caricamento profilo"><div className="spinner-border" /></main>;
  }
  if (state === 'missing' || !profile) {
    return (
      <main className="hb-page" style={{ textAlign: 'center', maxWidth: 560 }}>
        <h1 className="hb-h1">Questo profilo non è pubblico</h1>
        <p className="hb-sub">Su HobbyBuddy ognuno decide cosa mostrare. Intanto a Palermo succede sempre qualcosa:</p>
        <p style={{ marginTop: 20 }}>
          <Link to="/events?city=Palermo" className="btn-primary" style={{ padding: '12px 22px', textDecoration: 'none' }}>Vedi gli eventi a Palermo</Link>
        </p>
      </main>
    );
  }

  const url = `${window.location.origin}/p/${slug}?src=share`;
  return (
    <>
      <nav className="navbar navbar-solid">
        <div className="nav-container">
          <Link to="/" className="logo"><i className="fas fa-users" aria-hidden="true" /><span>HobbyBuddy</span></Link>
          <Link to="/login" style={{ fontWeight: 800 }}>Accedi</Link>
        </div>
      </nav>
      <main className="hb-page" style={{ maxWidth: 560, textAlign: 'center' }}>
        <div className="hb-profile-avatar" aria-hidden="true" style={{ margin: '24px auto 12px' }}>
          {profile.firstName?.[0]?.toUpperCase() || '?'}
        </div>
        <h1 className="hb-h1" style={{ marginBottom: 4 }}>
          {profile.firstName}
          {profile.emailVerified && (
            <span title="Email verificata" aria-label="Email verificata"
              style={{ color: '#16a34a', fontSize: '1rem', marginLeft: 8 }}>
              <i className="fas fa-circle-check" aria-hidden="true" />
            </span>
          )}
        </h1>
        <div className="hb-profile-meta">{profile.city || 'Palermo'}</div>
        {profile.vibe && <span className="hb-vibe-badge"><i className="fas fa-wand-magic-sparkles" aria-hidden="true" />{profile.vibe}</span>}
        {profile.tagline && <p className="hb-profile-tagline">“{profile.tagline}”</p>}
        {(profile.hobbies || []).length > 0 && (
          <div className="hb-hobby-chips" style={{ justifyContent: 'center' }}>
            {profile.hobbies.map((h) => <span key={h} className="hb-hobby-chip">{h}</span>)}
          </div>
        )}
        <p style={{ color: 'var(--hb-muted)', lineHeight: 1.6, marginTop: 24 }}>
          HobbyBuddy ti mostra eventi veri a Palermo e persone con i tuoi hobby con cui andarci.
          Fai il quiz da 1 minuto e trova chi ci va con te.
        </p>
        <div style={{ display: 'grid', gap: 10, marginTop: 16 }}>
          <Link to="/quiz?src=public-profile" className="btn-primary" style={{ padding: 16, textDecoration: 'none', fontSize: '1.05rem' }}>
            Fai il quiz gratis
          </Link>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" className="btn-secondary" style={{ flex: 1, padding: 12 }}
              onClick={() => shareToWhatsAppUrl(`Guarda ${profile.firstName} su HobbyBuddy: hobby e vibe, niente contatti pubblici 👉`, url)}>
              <i className="fab fa-whatsapp" aria-hidden="true" /> WhatsApp
            </button>
            <button type="button" className="btn-secondary" style={{ flex: 1, padding: 12 }}
              onClick={async () => {
                const r = await shareLink({ title: `${profile.firstName} su HobbyBuddy`, text: 'Hobby e vibe su HobbyBuddy', url });
                if (r === 'copied') showToast('Link copiato', 'success');
              }}>
              <i className="fas fa-share-nodes" aria-hidden="true" /> Condividi
            </button>
          </div>
        </div>
      </main>
    </>
  );
}
