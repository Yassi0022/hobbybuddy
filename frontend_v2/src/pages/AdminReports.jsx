import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/ui/Navbar';
import { useAuth } from '../context/useAuth';
import { API_BASE_URL } from '../utils/constants';
import { showToast } from '../utils/toast';

/** Batch3 moderation queue (admin allowlist server-side). Resolve or
 * block (suspend) with audit trail. Non-admins get a plain 403 state. */
export default function AdminReports() {
  const { token, authFetch } = useAuth();
  const navigate = useNavigate();
  const [reports, setReports] = useState(null);
  const [forbidden, setForbidden] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await authFetch(`${API_BASE_URL}/api/admin/reports?status=OPEN`);
      if (res.status === 403) { setForbidden(true); return; }
      if (res.ok) setReports((await res.json()).reports || []);
    } catch { setReports([]); }
  }, [authFetch]);

  useEffect(() => {
    if (!token) { navigate('/login'); return; }
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [token, navigate, load]);

  const act = async (id, action) => {
    setBusyId(id);
    try {
      const res = await authFetch(`${API_BASE_URL}/api/admin/reports/${id}/${action}`, {
        method: 'POST', body: JSON.stringify({}),
      });
      if (res.ok) { showToast(action === 'block' ? 'Account sospeso' : 'Segnalazione risolta', 'success'); await load(); }
      else showToast('Azione non riuscita', 'error');
    } finally { setBusyId(null); }
  };

  return (
    <>
      <Navbar />
      <main className="hb-page" style={{ maxWidth: 720 }}>
        <p className="hb-eyebrow">Moderazione</p>
        <h1 className="hb-h1">Segnalazioni aperte</h1>
        {forbidden ? (
          <p className="hb-sub">Questa sezione è solo per gli admin di HobbyBuddy.</p>
        ) : reports === null ? (
          <div className="spinner-border" role="status" aria-label="Caricamento segnalazioni" />
        ) : reports.length === 0 ? (
          <p className="hb-sub">Nessuna segnalazione aperta. Ottimo segno.</p>
        ) : (
          <div style={{ display: 'grid', gap: 12, marginTop: 16 }}>
            {reports.map((r) => (
              <section key={r.id} style={{ background: '#fff', border: '1px solid var(--hb-line)', borderRadius: 16, padding: 16 }}>
                <strong>{r.reason}</strong>
                <div style={{ color: 'var(--hb-muted)', margin: '6px 0' }}>
                  Segnalato: {r.reported?.name || '—'}{r.reported?.suspended ? ' (sospeso)' : ''}
                  {' · '}da {r.reporter?.name || '—'} · {String(r.createdAt || '').slice(0, 16).replace('T', ' ')}
                </div>
                {r.details && <p style={{ margin: '6px 0' }}>{r.details}</p>}
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button type="button" className="btn-secondary" disabled={busyId === r.id} onClick={() => act(r.id, 'resolve')}>
                    Risolvi
                  </button>
                  <button type="button" className="btn-primary" disabled={busyId === r.id} onClick={() => act(r.id, 'block')}>
                    Blocca account segnalato
                  </button>
                </div>
              </section>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
