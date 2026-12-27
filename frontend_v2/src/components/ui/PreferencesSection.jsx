import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';
import { API_BASE_URL } from '../../utils/constants';
import { shareLink, shareToWhatsAppUrl } from '../../utils/share';
import { showToast } from '../../utils/toast';

/**
 * Batch3 preferences: shareable public profile (opt-in, privacy-safe),
 * email notifications (opt-in, frequency-capped server-side) and the
 * weekly Palermo digest (opt-in, only with real events).
 */
export default function PreferencesSection() {
  const { authFetch } = useAuth();
  const [prefs, setPrefs] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await authFetch(`${API_BASE_URL}/api/users/me/preferences`);
      if (res.ok) setPrefs(await res.json());
    } catch { /* section stays hidden until the backend answers */ }
  }, [authFetch]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  const update = async (patch) => {
    try {
      const res = await authFetch(`${API_BASE_URL}/api/users/me/preferences`, {
        method: 'PUT', body: JSON.stringify(patch),
      });
      if (res.ok) { setPrefs(await res.json()); showToast('Preferenze salvate', 'success'); }
      else showToast('Non è stato possibile salvare', 'error');
    } catch { showToast('Non è stato possibile salvare', 'error'); }
  };

  if (!prefs) return null;
  const publicUrl = prefs.publicProfilePath ? `${window.location.origin}${prefs.publicProfilePath}?src=share` : null;

  const row = (key, title, desc) => (
    <label style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '12px 0', borderTop: '1px solid var(--hb-line, #f3e2d3)', cursor: 'pointer' }}>
      <input type="checkbox" checked={Boolean(prefs[key])} style={{ marginTop: 4, width: 20, height: 20 }}
        onChange={(e) => update({ [key]: e.target.checked })} />
      <span><strong>{title}</strong><div style={{ color: 'var(--hb-muted)', fontSize: '0.9rem', lineHeight: 1.5 }}>{desc}</div></span>
    </label>
  );

  return (
    <section style={{ background: '#fff', border: '1px solid var(--hb-line, #f3e2d3)', borderRadius: 20, padding: 20, marginTop: 20 }}>
      <h2 style={{ margin: '0 0 4px', fontSize: '1.1rem' }}>Condivisione e notifiche</h2>
      <p style={{ margin: 0, color: 'var(--hb-muted)', fontSize: '0.92rem', lineHeight: 1.55 }}>
        Tu decidi. Il profilo pubblico mostra solo nome, città, hobby e vibe
        {prefs.emailVerified ? ' con il badge email verificata' : ''} — mai email o contatti.
        Le email sono poche e con un limite settimanale.
      </p>
      {row('publicProfileOptIn', 'Profilo pubblico condivisibile',
        'Un link da mandare agli amici: vedono chi sei e i tuoi hobby, senza account.')}
      {publicUrl && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', paddingBottom: 8 }}>
          <button type="button" className="btn-secondary" style={{ padding: '10px 16px' }}
            onClick={() => shareToWhatsAppUrl('Questo sono io su HobbyBuddy: hobby e vibe 👉', publicUrl)}>
            <i className="fab fa-whatsapp" aria-hidden="true" /> Condividi su WhatsApp
          </button>
          <button type="button" className="btn-secondary" style={{ padding: '10px 16px' }}
            onClick={async () => {
              const r = await shareLink({ title: 'Il mio profilo HobbyBuddy', text: 'Hobby e vibe su HobbyBuddy', url: publicUrl });
              if (r === 'copied') showToast('Link copiato', 'success');
            }}>
            <i className="fas fa-share-nodes" aria-hidden="true" /> Copia link
          </button>
        </div>
      )}
      {row('emailNotificationsOptIn', 'Notifiche via email',
        'Match, messaggi non letti e promemoria degli eventi a cui partecipi. Mai spam.')}
      {row('weeklyDigestOptIn', 'Digest settimanale Palermo',
        'Una volta a settimana, solo se ci sono eventi veri in città. Include il promemoria del weekend.')}
      <p style={{ margin: '10px 0 0', fontSize: '0.88rem' }}>
        <Link to="/notifications">Vedi le notifiche in app</Link>
      </p>
    </section>
  );
}
