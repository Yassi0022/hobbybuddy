import { useEffect, useState } from 'react';
import { useAuth } from '../../context/useAuth';
import { API_BASE_URL } from '../../utils/constants';
import { showToast } from '../../utils/toast';

/**
 * Create event modal — warm editorial surface.
 * Fields: title, description, location, hobbyCategory, maxParticipants, date.
 */
export default function CreateEventModal({ city, onClose, onCreated }) {
  const { authFetch } = useAuth();
  const [form, setForm] = useState({
    title: '',
    description: '',
    // City and venue are separate fields: the city is what listings filter
    // on, the venue is free text. The old form stored the venue in the
    // location field and the backend filtered on it, so an event whose
    // venue differed from the city name vanished from every list.
    city: city || '',
    location: '',
    hobbyCategory: 'Social',
    maxParticipants: 15,
    date: '',
    kind: 'activity',
    meetingPoint: '',
    priceLabel: 'Gratis',
    levelLabel: 'Tutti i livelli',
    durationLabel: '',
    bringLabel: '',
    recurringLabel: '',
  });

  // Fast proposal templates: one tap fills the form, user edits the rest.
  const templates = [
    { label: 'Corsa insieme', title: 'Corsa insieme', hobbyCategory: 'Fitness 💪', location: 'Foro Italico', durationLabel: '~1 ora', bringLabel: 'Scarpe da corsa, acqua' },
    { label: 'Padel', title: 'Padel: cerco compagni', hobbyCategory: 'Social', location: 'Campi da padel da concordare', priceLabel: 'Campo diviso', durationLabel: '~1 ora e mezza', bringLabel: 'Racchetta se ce l\'hai' },
    { label: 'Giochi da tavolo', title: 'Serata giochi da tavolo', hobbyCategory: 'Board Games 🎲', location: 'Locale da concordare', durationLabel: '~2 ore', bringLabel: 'Un gioco se ne hai uno' },
    { label: 'Scambio lingue', title: 'Scambio lingue italiano/inglese', hobbyCategory: 'Social', location: 'Centro storico', durationLabel: '~1 ora e mezza', bringLabel: 'Voglia di parlare' },
    { label: 'Fotografia street', title: 'Fotografia street insieme', hobbyCategory: 'Photography 📷', location: 'Centro storico', durationLabel: '~2 ore', bringLabel: 'Telefono o fotocamera' },
    { label: 'Studio/coding', title: 'Sessione studio e coding insieme', hobbyCategory: 'Social', location: 'Biblioteca o caffè da concordare', durationLabel: '~2 ore', bringLabel: 'Portatile' },
  ];
  const applyTemplate = (t) => setForm(prev => ({ ...prev, kind: 'activity', ...t, label: undefined }));
  const [submitting, setSubmitting] = useState(false);

  // Layout only: keep the form fixed on touch devices. Without this the
  // page behind the overlay scrolls/rubber-bands under the finger and the
  // whole form appears draggable. Lock body scroll while open, restore
  // the previous values (and scroll position) on close.
  useEffect(() => {
    const { body, documentElement } = document;
    const prev = {
      bodyOverflow: body.style.overflow,
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyWidth: body.style.width,
      htmlOverflow: documentElement.style.overflow,
    };
    const scrollY = window.scrollY;
    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.width = '100%';
    documentElement.style.overflow = 'hidden';
    return () => {
      body.style.overflow = prev.bodyOverflow;
      body.style.position = prev.bodyPosition;
      body.style.top = prev.bodyTop;
      body.style.width = prev.bodyWidth;
      documentElement.style.overflow = prev.htmlOverflow;
      window.scrollTo(0, scrollY);
    };
  }, []);

  const hobbies = [
    'Photography 📷', 'Hiking 🥾', 'Music 🎵', 'Cooking 🍳',
    'Art 🎨', 'Fitness 💪', 'Board Games 🎲', 'Cinema 🎬',
    'Dancing 💃', 'Yoga 🧘', 'Reading 📚', 'Gaming 🎮',
    'Cycling 🚴', 'Volunteering 🤝', 'Travel ✈️', 'Social',
  ];

  const handleChange = (key, value) => {
    setForm(prev => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title || !form.location) {
      showToast('Title and location are required', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await authFetch(`${API_BASE_URL}/api/events`, {
        method: 'POST',
        body: JSON.stringify(form),
      });
      if (res.ok) {
        showToast('Event created!', 'success');
        onCreated();
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Failed to create event', 'error');
      }
    } catch {
      showToast('Failed to create event', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const inputStyle = {
    width: '100%', padding: '10px 14px', borderRadius: 10,
    background: '#ffffff', border: '1px solid #e2e8f0',
    color: 'var(--color-text-main)', fontSize: 16, outline: 'none',
    transition: 'border-color 0.2s, box-shadow 0.2s',
    fontFamily: 'inherit',
  };

  const selectStyle = {
    ...inputStyle,
    cursor: 'pointer',
    appearance: 'auto',
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 1000,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(6px)',
      padding: 24, overscrollBehavior: 'none', touchAction: 'none',
    }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={{
        width: '100%', maxWidth: 480,
        background: 'var(--color-surface)',
        borderRadius: 20, padding: 28,
        border: '1px solid var(--color-border)',
        boxShadow: '0 12px 32px rgba(0,0,0,0.06), 0 4px 10px rgba(0,0,0,0.03)',
        position: 'static', maxHeight: '90dvh', overflowY: 'auto',
        overscrollBehavior: 'contain', touchAction: 'pan-y',
        WebkitOverflowScrolling: 'touch',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800, color: 'var(--color-text-main)' }}>Proponi un'attività</h2>
          <button onClick={onClose} style={{
            background: 'transparent', border: 'none', fontSize: '1.2rem',
            color: 'var(--color-text-muted)', cursor: 'pointer', padding: 4,
          }} aria-label="Close">✕</button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }} aria-label="Template rapidi">
          {templates.map(t => (
            <button key={t.label} type="button" className="btn-secondary"
              style={{ padding: '6px 12px', fontSize: '0.82rem' }}
              onClick={() => applyTemplate(t)}>
              {t.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{
              fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-text-muted)',
              marginBottom: 6, display: 'block', textTransform: 'uppercase', letterSpacing: '0.04em',
            }}>Title *</label>
            <input
              type="text" value={form.title}
              onChange={(e) => handleChange('title', e.target.value)}
              placeholder="e.g. Weekly Hike at Appia"
              style={inputStyle}
              onFocus={(e) => { e.target.style.borderColor = 'var(--color-accent-warm)'; e.target.style.boxShadow = '0 0 0 3px rgba(194, 65, 12, 0.08)'; }}
              onBlur={(e) => { e.target.style.borderColor = '#e2e8f0'; e.target.style.boxShadow = 'none'; }}
            />
          </div>

          <div>
            <label style={{
              fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-text-muted)',
              marginBottom: 6, display: 'block', textTransform: 'uppercase', letterSpacing: '0.04em',
            }}>Description</label>
            <textarea
              value={form.description}
              onChange={(e) => handleChange('description', e.target.value)}
              placeholder="Tell people what to expect..."
              rows={3}
              style={{ ...inputStyle, resize: 'vertical' }}
              onFocus={(e) => { e.target.style.borderColor = 'var(--color-accent-warm)'; e.target.style.boxShadow = '0 0 0 3px rgba(194, 65, 12, 0.08)'; }}
              onBlur={(e) => { e.target.style.borderColor = '#e2e8f0'; e.target.style.boxShadow = 'none'; }}
            />
          </div>

          <div>
            <label style={{
              fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-text-muted)',
              marginBottom: 6, display: 'block', textTransform: 'uppercase', letterSpacing: '0.04em',
            }}>Where exactly? *</label>
            <input
              type="text" value={form.location}
              onChange={(e) => handleChange('location', e.target.value)}
              placeholder="e.g. Parco della Caffarella"
              style={inputStyle}
              onFocus={(e) => { e.target.style.borderColor = 'var(--color-accent-warm)'; e.target.style.boxShadow = '0 0 0 3px rgba(194, 65, 12, 0.08)'; }}
              onBlur={(e) => { e.target.style.borderColor = '#e2e8f0'; e.target.style.boxShadow = 'none'; }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{
                fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-text-muted)',
                marginBottom: 6, display: 'block', textTransform: 'uppercase', letterSpacing: '0.04em',
              }}>City</label>
              <input
                type="text" value={form.city}
                onChange={(e) => handleChange('city', e.target.value)}
                placeholder="e.g. Roma"
                style={inputStyle}
                onFocus={(e) => { e.target.style.borderColor = 'var(--color-accent-warm)'; e.target.style.boxShadow = '0 0 0 3px rgba(194, 65, 12, 0.08)'; }}
                onBlur={(e) => { e.target.style.borderColor = '#e2e8f0'; e.target.style.boxShadow = 'none'; }}
              />
            </div>
            <div>
              <label style={{
                fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-text-muted)',
                marginBottom: 6, display: 'block', textTransform: 'uppercase', letterSpacing: '0.04em',
              }}>Hobby</label>
              <select
                value={form.hobbyCategory}
                onChange={(e) => handleChange('hobbyCategory', e.target.value)}
                style={selectStyle}
              >
                {hobbies.map(h => <option key={h} value={h}>{h}</option>)}
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{
                fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-text-muted)',
                marginBottom: 6, display: 'block', textTransform: 'uppercase', letterSpacing: '0.04em',
              }}>Max participants</label>
              <input
                type="number" value={form.maxParticipants}
                onChange={(e) => handleChange('maxParticipants', parseInt(e.target.value) || 10)}
                min={2} max={200}
                style={inputStyle}
                onFocus={(e) => { e.target.style.borderColor = 'var(--color-accent-warm)'; e.target.style.boxShadow = '0 0 0 3px rgba(194, 65, 12, 0.08)'; }}
                onBlur={(e) => { e.target.style.borderColor = '#e2e8f0'; e.target.style.boxShadow = 'none'; }}
              />
            </div>
            <div>
              <label style={{
                fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-text-muted)',
                marginBottom: 6, display: 'block', textTransform: 'uppercase', letterSpacing: '0.04em',
              }}>Date & time</label>
              <input
                type="datetime-local" value={form.date}
                onChange={(e) => handleChange('date', e.target.value)}
                style={inputStyle}
                onFocus={(e) => { e.target.style.borderColor = 'var(--color-accent-warm)'; e.target.style.boxShadow = '0 0 0 3px rgba(194, 65, 12, 0.08)'; }}
                onBlur={(e) => { e.target.style.borderColor = '#e2e8f0'; e.target.style.boxShadow = 'none'; }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: 6, display: 'block', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Tipo</label>
              <select value={form.kind} onChange={(e) => handleChange('kind', e.target.value)} style={selectStyle}>
                <option value="activity">Attività insieme</option>
                <option value="nightlife">Serata (live/DJ/aperitivo, 18+)</option>
                <option value="culture">Cultura (mostra/concerto)</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: 6, display: 'block', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Costo</label>
              <input type="text" value={form.priceLabel} onChange={(e) => handleChange('priceLabel', e.target.value)} placeholder="Gratis" style={inputStyle} />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: 6, display: 'block', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Livello</label>
              <input type="text" value={form.levelLabel} onChange={(e) => handleChange('levelLabel', e.target.value)} placeholder="Tutti i livelli" style={inputStyle} />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: 6, display: 'block', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Durata</label>
              <input type="text" value={form.durationLabel} onChange={(e) => handleChange('durationLabel', e.target.value)} placeholder="~1 ora" style={inputStyle} />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: 6, display: 'block', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Punto d'incontro</label>
              <input type="text" value={form.meetingPoint} onChange={(e) => handleChange('meetingPoint', e.target.value)} placeholder="Ingresso principale" style={inputStyle} />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: 6, display: 'block', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Cosa portare</label>
              <input type="text" value={form.bringLabel} onChange={(e) => handleChange('bringLabel', e.target.value)} placeholder="Acqua" style={inputStyle} />
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
            <button type="submit" className="btn-primary" disabled={submitting} style={{ flex: 1 }}>
              {submitting ? <><i className="fas fa-spinner fa-spin"></i> Creating...</> : <><i className="fas fa-plus"></i> Create event</>}
            </button>
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          </div>
        </form>
      </div>
    </div>
  );
}
