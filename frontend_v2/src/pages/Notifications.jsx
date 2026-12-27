import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Navbar from '../components/ui/Navbar';
import { useAuth } from '../context/useAuth';
import { API_BASE_URL } from '../utils/constants';

/** Batch3 in-app notification centre: match, messaggi, promemoria RSVP,
 * digest e feedback — tutto opt-in lato email, dedup lato server. */
export default function Notifications() {
  const { token, authFetch } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await authFetch(`${API_BASE_URL}/api/notifications`);
      if (res.ok) setItems((await res.json()).items || []);
    } catch { /* empty state below */ } finally { setLoading(false); }
  }, [authFetch]);

  useEffect(() => {
    if (!token) { navigate('/login'); return; }
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [token, navigate, load]);

  const open = async (n) => {
    try { await authFetch(`${API_BASE_URL}/api/notifications/${n.id}/read`, { method: 'POST' }); } catch { /* best effort */ }
    if (n.link) navigate(n.link);
  };

  return (
    <>
      <Navbar />
      <main className="hb-page" style={{ maxWidth: 640 }}>
        <p className="hb-eyebrow">Novità</p>
        <h1 className="hb-h1">Notifiche</h1>
        {loading ? <div className="spinner-border" role="status" aria-label="Caricamento notifiche" />
          : items.length === 0 ? (
            <p className="hb-sub">Niente di nuovo per ora. Quando qualcuno ti scrive, accetta un match
              o un evento si avvicina, lo trovi qui. Intanto: <Link to="/events?city=Palermo">eventi a Palermo</Link>.</p>
          ) : (
            <div style={{ display: 'grid', gap: 10, marginTop: 16 }}>
              {items.map((n) => (
                <button key={n.id} type="button" onClick={() => open(n)}
                  style={{ textAlign: 'left', background: n.read ? '#fff' : '#fff1e6', border: '1px solid var(--hb-line)', borderRadius: 16, padding: 16, cursor: 'pointer' }}>
                  <strong>{n.title}</strong>
                  {n.body && <div style={{ color: 'var(--hb-muted)', marginTop: 4, whiteSpace: 'pre-line' }}>{n.body}</div>}
                </button>
              ))}
            </div>
          )}
      </main>
    </>
  );
}
