import { useState } from 'react';
import { Link } from 'react-router-dom';
import { showToast } from '../../utils/toast';

/**
 * Event card — cover gradient, date badge, attendee avatar stack,
 * past events labelled and not joinable.
 */
export default function EventCard({ event, onJoin, onLeave }) {
  const {
    id, title = '', description = '', hobbyCategory = '',
    location = '', city = '', date = null,
    full = false,
    joined = false, source = 'internal', externalUrl = null, createdBy = null,
    participants = [], meetingPoint = null, priceLabel = null, sourceName = null,
    kind = 'activity', levelLabel = null, durationLabel = null,
    bringLabel = null, recurringLabel = null, proposal = false,
  } = event;

  const parsedDate = date ? new Date(date) : null;
  const validDate = parsedDate && !isNaN(parsedDate.getTime());
  const [now] = useState(() => Date.now());
  const [confirmLeave, setConfirmLeave] = useState(false);
  const isPast = validDate && parsedDate.getTime() < now;
  const dateBadge = validDate
    ? parsedDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
    : (typeof date === 'string' ? date : null);
  const timeLabel = validDate
    ? parsedDate.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    : null;

  const isFull = Boolean(full);

  // One homogeneous location hierarchy on every card: Via -> Zona -> Città.
  // Seed/API location is comma-separated ("Via X 1, Kalsa, Palermo" or
  // "Foro Italico, Palermo"); zona is omitted only when genuinely unknown.
  const locParts = String(location || '').split(',').map((x) => x.trim()).filter(Boolean);
  const cityName = city || (locParts.length > 1 ? locParts[locParts.length - 1] : '');
  const locCore = locParts.filter((x, i) => !(i === locParts.length - 1 && x.toLowerCase() === String(cityName).toLowerCase()));
  const streetIdx = locCore.findIndex((x) => /^(via|corso|piazza|viale|largo|lungomare|strada)\b/i.test(x));
  const viaName = streetIdx >= 0 ? locCore[streetIdx] : (locCore[0] || '');
  const zonaName = locCore.filter((_, i) => i !== (streetIdx >= 0 ? streetIdx : 0)).join(', ');
  const kindLabel = proposal ? 'Cerca compagni' : kind === 'culture' ? 'Cultura' : kind === 'nightlife' ? 'Serata' : 'Attività insieme';
  const costLabel = priceLabel
    ? (kind === 'culture' ? `Biglietti ${priceLabel}` : priceLabel)
    : (externalUrl ? 'Dettagli sul sito ufficiale' : 'Gratis');

  // Real faces only, never placeholder people and never a participant
  // counter: low numbers read as "empty". Warm qualitative label instead.
  const realParticipants = Array.isArray(participants)
    ? participants.filter((p) => p && p.name)
    : [];
  const faces = realParticipants.slice(0, 4)
    .map((p) => p.name.trim()[0]?.toUpperCase());
  const stackLabel = isPast
    ? 'This one already happened'
    : joined
      ? "You're in — see you there"
      : realParticipants.length > 1
        ? 'People are joining — come say hi'
        : 'Be among the first';
  const hostInitial = createdBy?.name?.[0]?.toUpperCase();

  const handleAction = async () => {
    if (isPast) { showToast('This event already happened', 'error'); return; }
    if (source === 'external') {
      if (externalUrl) window.open(externalUrl, '_blank', 'noopener');
      else showToast('Event link not available', 'error');
      return;
    }
    if (joined) {
      // Leaving is a two-step confirm, never a single accidental tap.
      if (!confirmLeave) { setConfirmLeave(true); return; }
      setConfirmLeave(false);
      if (onLeave) await onLeave(id);
      return;
    }
    if (isFull) { showToast('This event is full', 'error'); return; }
    if (onJoin) await onJoin(id);
  };

  return (
    <article className="event-card">
      <div className={`hb-event-cover${isPast ? ' past' : ''}`}>
        {dateBadge && (
          <span className="hb-event-date">
            {dateBadge}{timeLabel ? <><br /><span style={{ fontWeight: 700, color: 'var(--hb-muted)' }}>{timeLabel}</span></> : null}
          </span>
        )}
        {isPast && <span className="hb-event-past-tag">Past event</span>}
      </div>

      <div className="hb-event-body">
        <section className="hb-event-section hb-event-head">
          <div className="event-card-badges">
            <span className="hb-event-chip hb-event-chip-kind">{kindLabel}</span>
            {hobbyCategory && <span className="hb-event-chip">{hobbyCategory}</span>}
          </div>
          <h3 className="event-card-title">
            {id ? <Link to={`/events/${id}`}>{title}</Link> : title}
          </h3>
          {description && <p className="event-card-desc">{description}</p>}
        </section>

        <section className="hb-event-section" aria-label="Dove">
          <h4 className="hb-event-section-title">Dove</h4>
          <dl className="hb-event-rows">
            {viaName && <div><dt>Via</dt><dd>{viaName}</dd></div>}
            {zonaName && <div><dt>Zona</dt><dd>{zonaName}</dd></div>}
            {cityName && <div><dt>Città</dt><dd>{cityName}</dd></div>}
            {meetingPoint && <div><dt>Ritrovo</dt><dd>{meetingPoint}</dd></div>}
          </dl>
        </section>

        <section className="hb-event-section" aria-label="Dettagli">
          <h4 className="hb-event-section-title">Dettagli</h4>
          <dl className="hb-event-rows">
            <div><dt>Quando</dt><dd>{recurringLabel || (dateBadge ? `${dateBadge}${timeLabel ? ` · ${timeLabel}` : ''}` : 'Da definire')}</dd></div>
            <div><dt>Livello</dt><dd>{levelLabel || 'Tutti i livelli'}</dd></div>
            <div><dt>Durata</dt><dd>{durationLabel || 'Da definire'}</dd></div>
            <div><dt>Costo</dt><dd>{costLabel}{sourceName && kind === 'culture' ? ` · ${sourceName}` : ''}</dd></div>
            {bringLabel && <div><dt>Porta</dt><dd>{bringLabel}</dd></div>}
            {createdBy?.name && <div><dt>Host</dt><dd>{createdBy.name}</dd></div>}
            {proposal && <div><dt>Nota</dt><dd>Nessun organizzatore: chi si unisce si coordina insieme</dd></div>}
          </dl>
        </section>

        {source === 'internal' && (
          <div className="hb-avatar-stack" aria-label={stackLabel}>
            {faces.length > 0
              ? faces.map((f, i) => (
                <span key={i} className="hb-stack-face" aria-hidden="true">{f}</span>
              ))
              : hostInitial && <span className="hb-stack-face" aria-hidden="true">{hostInitial}</span>}
            <span className="hb-stack-label">{stackLabel}{isFull && !isPast ? ' · Event full' : ''}</span>
          </div>
        )}

        <section className="hb-event-section hb-event-action">
          {isPast ? (
            <button className="hb-event-join-btn" disabled>Event ended</button>
          ) : source === 'external' ? (
            <button className="hb-event-join-btn" onClick={handleAction}>Ci sono · biglietti</button>
          ) : joined ? (
            confirmLeave ? (
              <div className="hb-event-action-row">
                <button className="hb-event-join-btn" onClick={handleAction} disabled={!onLeave}>Leave this event?</button>
                <button className="hb-event-ghost-btn" onClick={() => setConfirmLeave(false)}>Stay</button>
              </div>
            ) : (
              <button className="hb-event-join-btn is-joined" onClick={handleAction} disabled={!onLeave}>Ci sei · tocca per uscire</button>
            )
          ) : (
            <button className="hb-event-join-btn" onClick={handleAction} disabled={isFull}>
              {isFull ? 'Event full' : 'Ci sono'}
            </button>
          )}
          {source === 'internal' && !joined && !isPast && (
            <p className="hb-event-action-note">Joining shows your first name among the attendees.</p>
          )}
        </section>
      </div>
    </article>
  );
}
