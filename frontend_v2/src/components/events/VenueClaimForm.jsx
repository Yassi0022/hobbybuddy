import { useState } from 'react';
import { API_BASE_URL } from '../../utils/constants';
import { showToast } from '../../utils/toast';

/**
 * Claim-your-venue: a club/venue proposes its official RSS/iCal feed.
 * Submission is moderated (pending) and never auto-published.
 */
export default function VenueClaimForm() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    venueName: '', city: 'Palermo', kind: 'activity',
    feedUrl: '', websiteUrl: '', contactEmail: '', message: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const set = (key, value) => setForm(prev => ({ ...prev, [key]: value }));

  const submit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/venue-claims`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast(data.message || 'Proposta inviata, in verifica.', 'success');
        setOpen(false);
      } else {
        showToast(data.error || 'Controlla i campi e riprova.', 'error');
      }
    } catch {
      showToast('Invio non riuscito, riprova.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const inputStyle = {
    width: '100%', padding: '10px 14px', borderRadius: 10,
    border: '1px solid #e2e8f0', fontSize: 16, fontFamily: 'inherit',
  };

  if (!open) {
    return (
      <div style={{ marginTop: 32, textAlign: 'center' }}>
        <p style={{ color: 'var(--hb-muted)', marginBottom: 8 }}>
          Hai un locale, un club o un gruppo a Palermo?
        </p>
        <button type="button" className="btn-secondary" onClick={() => setOpen(true)}>
          Proponi il tuo calendario (RSS/iCal)
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} style={{
      marginTop: 32, display: 'grid', gap: 12, maxWidth: 560,
      marginLeft: 'auto', marginRight: 'auto',
    }}>
      <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Proponi il tuo locale o club</h2>
      <p style={{ margin: 0, color: 'var(--hb-muted)', fontSize: '0.9rem' }}>
        Incolla il feed ufficiale RSS/iCal del tuo calendario. Verifichiamo
        permessi e contenuti prima di pubblicare: nulla va online in automatico.
      </p>
      <input required style={inputStyle} placeholder="Nome locale / club / gruppo"
        value={form.venueName} onChange={e => set('venueName', e.target.value)} />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <input required style={inputStyle} placeholder="Città"
          value={form.city} onChange={e => set('city', e.target.value)} />
        <select style={inputStyle} value={form.kind} onChange={e => set('kind', e.target.value)}>
          <option value="activity">Attività / sport / hobby</option>
          <option value="nightlife">Serate / live / DJ</option>
          <option value="culture">Cultura</option>
        </select>
      </div>
      <input style={inputStyle} placeholder="Feed RSS o iCal (https://…)"
        value={form.feedUrl} onChange={e => set('feedUrl', e.target.value)} />
      <input style={inputStyle} placeholder="Oppure sito ufficiale (https://…)"
        value={form.websiteUrl} onChange={e => set('websiteUrl', e.target.value)} />
      <input required type="email" style={inputStyle} placeholder="Email di contatto"
        value={form.contactEmail} onChange={e => set('contactEmail', e.target.value)} />
      <textarea style={inputStyle} rows={3} placeholder="Note (facoltativo)"
        value={form.message} onChange={e => set('message', e.target.value)} />
      <div style={{ display: 'flex', gap: 10 }}>
        <button type="submit" className="btn-primary" disabled={submitting} style={{ flex: 1 }}>
          {submitting ? 'Invio…' : 'Invia proposta'}
        </button>
        <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>
          Annulla
        </button>
      </div>
    </form>
  );
}
