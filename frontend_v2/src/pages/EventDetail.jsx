import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import Navbar from '../components/ui/Navbar';
import { API_BASE_URL } from '../utils/constants';
import { shareEventWhatsApp, shareLink } from '../utils/share';
import { googleCalendarUrl, downloadIcs } from '../utils/calendar';
import { showToast } from '../utils/toast';

/**
 * Public, shareable event detail (/events/:id).
 * Anyone with the link can look — value before account. RSVP requires a
 * verified account. Attendees ("ci sono anche loro") are real people who
 * consented by joining; never counters, never percentages, and a warm
 * "Sii tra i primi" when nobody has joined yet.
 */
export default function EventDetail() {
  const { id } = useParams();
  const { token, authFetch } = useAuth();
  const navigate = useNavigate();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [justJoined, setJustJoined] = useState(false);
  const [now] = useState(() => Date.now());
  const [series, setSeries] = useState([]);
  const [weather, setWeather] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = token
        ? await authFetch(`${API_BASE_URL}/api/events/${id}`)
        : await fetch(`${API_BASE_URL}/api/events/${id}`);
      if (res.status === 404) { setNotFound(true); return; }
      if (!res.ok) throw new Error('load failed');
      setEvent(await res.json());
    } catch {
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  }, [id, token, authFetch]);

  useEffect(() => {
    const timer = setTimeout(() => load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  // Per-event SEO/OG for shares that render JS (crawlers get index.html
  // defaults; WhatsApp/Instagram previews use those until SSR exists).
  useEffect(() => {
    if (!event) return undefined;
    const prevTitle = document.title;
    const dateLabel = event.date
      ? new Date(event.date).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })
      : '';
    document.title = `${event.title} a Palermo${dateLabel ? ` — ${dateLabel}` : ''} | HobbyBuddy`;
    return () => { document.title = prevTitle; };
  }, [event]);

  const shareUrl = `${window.location.origin}/events/${id}?src=whatsapp`;

  // Batch3 series: next similar events, qualitative "stesse persone".
  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE_URL}/api/events/${id}/series`)
      .then(async (res) => { if (!cancelled && res.ok) setSeries((await res.json()).series || []); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [id]);

  // Batch3 weather: Open-Meteo (free, no key) for Palermo, only when the
  // event is within the forecast window. Failure = simply no weather line.
  useEffect(() => {
    if (!event?.date) return undefined;
    const when = new Date(event.date);
    const days = (when.getTime() - Date.now()) / 86400000;
    if (days < 0 || days > 7) return undefined;
    let cancelled = false;
    const day = when.toISOString().slice(0, 10);
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=38.1157&longitude=13.3615&daily=temperature_2m_max,precipitation_probability_max&timezone=Europe%2FRome&start_date=${day}&end_date=${day}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.daily) return;
        const temp = data.daily.temperature_2m_max?.[0];
        const rain = data.daily.precipitation_probability_max?.[0];
        if (temp != null) setWeather({ temp: Math.round(temp), rain });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [event]);

  // Batch3 tracked invite: after RSVP, the friend link carries a real
  // invite token landing on this event (fallback: plain share link).
  const inviteFriend = async () => {
    if (token) {
      try {
        const res = await authFetch(`${API_BASE_URL}/api/invites`, {
          method: 'POST', body: JSON.stringify({ landing: 'event', eventId: Number(id) }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.inviteLink) { shareEventWhatsApp(event, data.inviteLink); return; }
        }
      } catch { /* fall through to plain share */ }
    }
    shareEventWhatsApp(event, shareUrl);
  };

  const sendFeedback = async (rating) => {
    try {
      const res = await authFetch(`${API_BASE_URL}/api/events/${id}/feedback`, {
        method: 'POST', body: JSON.stringify({ rating }),
      });
      if (res.ok) { setFeedback(rating); showToast('Grazie! Ci aiuta a proporti le persone giuste.', 'success'); }
      else showToast('Feedback non salvato', 'error');
    } catch { showToast('Feedback non salvato', 'error'); }
  };

  const handleJoin = async () => {
    if (!token) {
      navigate(`/quiz?next=${encodeURIComponent(`/events/${id}`)}`);
      return;
    }
    setBusy(true);
    try {
      const res = await authFetch(`${API_BASE_URL}/api/events/${id}/join`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setJustJoined(true);
        showToast('Ci sei! Ci vediamo lì 🎉', 'success');
        await load();
      } else if (data.code === 'email_not_verified') {
        showToast('Verifica la tua email per partecipare: controlla la posta in arrivo.', 'error');
      } else {
        showToast(data.error || 'Non è stato possibile partecipare', 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    setBusy(true);
    try {
      const res = await authFetch(`${API_BASE_URL}/api/events/${id}/join`, { method: 'DELETE' });
      if (res.ok) {
        setConfirmLeave(false);
        setJustJoined(false);
        showToast('Hai lasciato l’evento', 'success');
        await load();
      } else {
        showToast('Non è stato possibile lasciare l’evento', 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100dvh' }} role="status" aria-label="Caricamento evento">
        <div className="spinner-border" />
      </div>
    );
  }

  if (notFound || !event) {
    return (
      <main className="hb-page" style={{ textAlign: 'center' }}>
        <h1 className="hb-h1">Questo evento non c’è più</h1>
        <p className="hb-sub">Forse è già passato o il link è vecchio. A Palermo però succede sempre qualcosa:</p>
        <p style={{ marginTop: 20 }}>
          <Link to="/events?city=Palermo" className="btn-primary" style={{ padding: '12px 22px', textDecoration: 'none' }}>
            Vedi gli eventi a Palermo
          </Link>
        </p>
      </main>
    );
  }

  const date = event.date ? new Date(event.date) : null;
  const isPast = date && date.getTime() < now;
  const faces = (event.participants || []).filter((p) => p?.name);
  const dateLabel = date
    ? date.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    : '';
  const timeLabel = date
    ? date.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
    : '';

  return (
    <>
      {token ? <Navbar /> : (
        <nav className="navbar navbar-solid">
          <div className="nav-container">
            <Link to="/" className="logo"><i className="fas fa-users" aria-hidden="true" /><span>HobbyBuddy</span></Link>
            <Link to="/login" style={{ fontWeight: 800 }}>Accedi</Link>
          </div>
        </nav>
      )}

      <main className="hb-page" style={{ maxWidth: 680 }}>
        <Link to="/events?city=Palermo" className="hb-section-link">← Eventi a Palermo</Link>

        <div className="hb-event-cover" style={{ marginTop: 14, borderRadius: 22, minHeight: 150 }}>
          {date && (
            <span className="hb-event-date">
              {date.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' })}
              <br /><span style={{ fontWeight: 700, color: 'var(--hb-muted)' }}>{timeLabel}</span>
            </span>
          )}
          {isPast && <span className="hb-event-past-tag">Evento passato</span>}
        </div>

        <div className="event-card-badges" style={{ margin: '16px 0 8px' }}>
          {event.hobbyCategory && <span className="event-card-badge-hobby">{event.hobbyCategory}</span>}
          {event.origin && event.origin !== 'community' && (
            <span className="event-card-badge-type external">{event.proposal ? 'Cerca compagni' : event.kind === 'culture' ? 'Cultura' : event.kind === 'nightlife' ? 'Serata' : 'Attività insieme'}</span>
          )}
        </div>

        <h1 className="hb-h1" style={{ fontSize: '1.9rem', lineHeight: 1.15 }}>{event.title}</h1>

        <div style={{ display: 'grid', gap: 8, margin: '14px 0', fontSize: '0.98rem' }}>
          {dateLabel && <span><i className="fas fa-calendar-days" aria-hidden="true" /> {dateLabel}, ore {timeLabel}</span>}
          {event.location && (
            <span>
              <i className="fas fa-location-dot" aria-hidden="true" /> {event.location}{' '}
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.location)}`}
                target="_blank" rel="noreferrer">Apri in Maps</a>
            </span>
          )}
          {weather && (
            <span><i className="fas fa-cloud-sun" aria-hidden="true" /> Meteo a Palermo quel giorno: circa {weather.temp}°C
              {weather.rain != null && weather.rain >= 50 ? ', possibile pioggia: porta un ombrello' : ''}</span>
          )}
          {event.meetingPoint && (
            <span><i className="fas fa-people-group" aria-hidden="true" /> <strong>Punto d’incontro:</strong> {event.meetingPoint}</span>
          )}
          {event.recurringLabel && <span><i className="fas fa-repeat" aria-hidden="true" /> {event.recurringLabel}</span>}
          {event.levelLabel && <span><i className="fas fa-signal" aria-hidden="true" /> Livello: {event.levelLabel}</span>}
          {event.durationLabel && <span><i className="fas fa-clock" aria-hidden="true" /> Durata: {event.durationLabel}</span>}
          {event.bringLabel && <span><i className="fas fa-bag-shopping" aria-hidden="true" /> Porta: {event.bringLabel}</span>}
          {event.proposal && <span>Proposta «cerca compagni»: nessun organizzatore, chi si unisce si coordina insieme.</span>}
          <span>
            <i className="fas fa-ticket" aria-hidden="true" />{' '}
            {event.kind === 'culture'
              ? (event.priceLabel
                ? `Biglietti ${event.priceLabel} sul sito ufficiale`
                : 'Prezzo e biglietti sul sito ufficiale')
              : (event.priceLabel || 'Gratis')}
            {event.externalUrl && (
              <> — <a href={event.externalUrl} target="_blank" rel="noreferrer">vai alla fonte ufficiale</a></>
            )}
          </span>
          {event.attribution && (
            <span style={{ color: 'var(--hb-muted)', fontSize: '0.85rem' }}>{event.attribution}</span>
          )}
        </div>

        {event.description && <p style={{ lineHeight: 1.65 }}>{event.description}</p>}

        {/* Ci sono anche loro — solo persone reali con consenso */}
        <section aria-label="Chi ci va" style={{ background: '#fff', border: '1px solid var(--hb-line)', borderRadius: 20, padding: 18, margin: '20px 0' }}>
          <h2 style={{ margin: '0 0 10px', fontSize: '1.05rem' }}>Ci sono anche loro</h2>
          {faces.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {faces.map((p) => (
                <span key={p.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: '#fff1e6', borderRadius: 999, padding: '6px 14px 6px 6px', fontWeight: 700 }}>
                  <span className="hb-stack-face" style={{ marginLeft: 0 }} aria-hidden="true">{p.name[0]?.toUpperCase()}</span>
                  {p.name}
                </span>
              ))}
            </div>
          ) : (
            <p style={{ margin: 0, color: 'var(--hb-muted)' }}>
              Sii tra i primi a dire «ci vengo»: il gruppo si forma da qui.
            </p>
          )}
        </section>

        {/* RSVP */}
        {!isPast && (
          <div style={{ display: 'grid', gap: 10 }}>
            {event.joined ? (
              confirmLeave ? (
                <div style={{ background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 16, padding: 16 }}>
                  <p style={{ margin: '0 0 12px', fontWeight: 700 }}>Vuoi davvero lasciare questo evento?</p>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    <button type="button" className="btn-primary" onClick={handleLeave} disabled={busy}>
                      Sì, lascia l’evento
                    </button>
                    <button type="button" className="btn-secondary" onClick={() => setConfirmLeave(false)} disabled={busy}>
                      No, resto
                    </button>
                  </div>
                </div>
              ) : (
                <button type="button" className="btn-secondary" onClick={() => setConfirmLeave(true)} disabled={busy} style={{ padding: 14 }}>
                  <i className="fas fa-check" aria-hidden="true" /> Ci sei — tocca per lasciare
                </button>
              )
            ) : (
              <>
                <button type="button" className="btn-primary" onClick={handleJoin} disabled={busy || event.full} style={{ padding: 16, fontSize: '1.05rem' }}>
                  {event.full ? 'Gruppo al completo' : token ? 'Ci vengo anch’io' : 'Ci vengo anch’io — gratis'}
                </button>
                <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--hb-muted)', textAlign: 'center' }}>
                  {token
                    ? 'Partecipando, il tuo nome (solo il nome) sarà visibile tra chi ci va.'
                    : 'Guardare è libero. Per partecipare serve un account gratuito con email verificata — prima fai il quiz da 1 minuto.'}
                </p>
              </>
            )}

            {/* Invito amico: dopo RSVP è il momento giusto, prima è share */}
            {(event.joined || justJoined) && (
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 16, padding: 16, textAlign: 'center' }}>
                <p style={{ margin: '0 0 12px', fontWeight: 800 }}>Porta un amico: in compagnia è meglio</p>
                <button type="button" className="btn-primary" onClick={inviteFriend} style={{ padding: '12px 20px' }}>
                  <i className="fab fa-whatsapp" aria-hidden="true" /> Invita su WhatsApp
                </button>
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="btn-secondary" style={{ flex: 1, padding: 12 }}
                onClick={() => shareEventWhatsApp(event, shareUrl)}>
                <i className="fab fa-whatsapp" aria-hidden="true" /> Condividi
              </button>
              <button type="button" className="btn-secondary" style={{ flex: 1, padding: 12 }}
                onClick={async () => {
                  const result = await shareLink({
                    title: `${event.title} a Palermo | HobbyBuddy`,
                    text: `Vieni con me a ${event.title} a Palermo?`,
                    url: shareUrl,
                  });
                  if (result === 'copied') showToast('Link copiato: incollalo dove vuoi (anche su Instagram)', 'success');
                }}>
                <i className="fas fa-share-nodes" aria-hidden="true" /> Altro / copia link
              </button>
            </div>

            {date && (
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <a className="btn-secondary" style={{ flex: 1, padding: 12, textAlign: 'center', textDecoration: 'none' }}
                  href={googleCalendarUrl(event)} target="_blank" rel="noreferrer">
                  <i className="fas fa-calendar-plus" aria-hidden="true" /> Google Calendar
                </a>
                <button type="button" className="btn-secondary" style={{ flex: 1, padding: 12 }}
                  onClick={() => downloadIcs(event)}>
                  <i className="fas fa-download" aria-hidden="true" /> Calendario (.ics)
                </button>
              </div>
            )}
          </div>
        )}

        {isPast && event.joined && (
          <section aria-label="Feedback evento" style={{ background: '#fff', border: '1px solid var(--hb-line)', borderRadius: 20, padding: 18, margin: '20px 0' }}>
            <h2 style={{ margin: '0 0 10px', fontSize: '1.05rem' }}>Com’è andata?</h2>
            {feedback ? <p style={{ margin: 0 }}>Grazie per il feedback 💛</p> : (
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button type="button" className="btn-secondary" style={{ padding: '10px 16px' }} onClick={() => sendFeedback('great')}>😍 Bellissima</button>
                <button type="button" className="btn-secondary" style={{ padding: '10px 16px' }} onClick={() => sendFeedback('ok')}>🙂 Ok</button>
                <button type="button" className="btn-secondary" style={{ padding: '10px 16px' }} onClick={() => sendFeedback('not_for_me')}>😐 Non per me</button>
              </div>
            )}
          </section>
        )}

        {series.length > 0 && (
          <section aria-label="Prossimi eventi simili" style={{ margin: '20px 0' }}>
            <h2 style={{ fontSize: '1.05rem', margin: '0 0 10px' }}>Continua con le stesse persone</h2>
            <div style={{ display: 'grid', gap: 10 }}>
              {series.map((s) => (
                <Link key={s.id} to={`/events/${s.id}`} style={{ background: '#fff', border: '1px solid var(--hb-line)', borderRadius: 16, padding: 16, textDecoration: 'none', color: 'inherit' }}>
                  <strong>{s.title}</strong>
                  <div style={{ color: 'var(--hb-muted)', fontSize: '0.9rem', marginTop: 4 }}>
                    {new Date(s.date).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}
                    {s.location ? ` · ${s.location}` : ''}
                  </div>
                  {(s.samePeople || []).length > 0 && (
                    <div style={{ marginTop: 6, fontSize: '0.9rem' }}>Ci sono anche {s.samePeople.join(', ')}</div>
                  )}
                </Link>
              ))}
            </div>
          </section>
        )}

        <p style={{ marginTop: 28, fontSize: '0.88rem', color: 'var(--hb-muted)', lineHeight: 1.6 }}>
          HobbyBuddy è appena aperta a Palermo: eventi veri in città e persone con i tuoi hobby
          con cui andarci, in piccoli gruppi e in luoghi pubblici. Ogni profilo ha
          <strong> Segnala</strong> e <strong>Blocca</strong>; le email sono verificate.
          HobbyBuddy non vende biglietti: per quelli c’è sempre il link ufficiale qui sopra.
        </p>
      </main>
    </>
  );
}
