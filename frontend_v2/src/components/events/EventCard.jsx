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
        <div className="event-card-badges" style={{ marginBottom: 8 }}>
          <span className={`event-card-badge-type ${source}`}>
            {proposal ? 'Cerca compagni' : kind === 'culture' ? 'Cultura' : kind === 'nightlife' ? 'Serata' : 'Attività insieme'}
          </span>
          {hobbyCategory && <span className="event-card-badge-hobby">{hobbyCategory}</span>}
        </div>

        <h3 className="event-card-title">
          {id ? <Link to={`/events/${id}`} style={{ color: 'inherit', textDecoration: 'none' }}>{title}</Link> : title}
        </h3>
        {description && <p className="event-card-desc">{description}</p>}

        <div className="event-card-meta">
          {location && <span><i className="fas fa-location-dot"></i> {location}</span>}
          {city && <span>{city}</span>}
          {createdBy?.name && <span>Hosted by {createdBy.name}</span>}
          {meetingPoint && <span><i className="fas fa-people-group"></i> {meetingPoint}</span>}
          {recurringLabel && <span><i className="fas fa-repeat"></i> {recurringLabel}</span>}
          {levelLabel && <span><i className="fas fa-signal"></i> {levelLabel}</span>}
          {durationLabel && <span><i className="fas fa-clock"></i> {durationLabel}</span>}
          {bringLabel && <span><i className="fas fa-bag-shopping"></i> Porta: {bringLabel}</span>}
          {(priceLabel || externalUrl) && (
            <span>
              <i className="fas fa-ticket"></i>{' '}
              {kind === 'culture' || kind === 'nightlife'
                ? (priceLabel ? (kind === 'culture' ? `Biglietti ${priceLabel}` : priceLabel) : 'Dettagli sul sito ufficiale')
                : (priceLabel || 'Gratis')}
              {sourceName && kind === 'culture' ? ` · ${sourceName}` : ''}
            </span>
          )}
          {proposal && <span>Nessun organizzatore: chi si unisce si coordina insieme</span>}
        </div>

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

        <div className="event-card-actions" style={{ marginTop: 16 }}>
          {isPast ? (
            <button className="btn-secondary" disabled style={{ flex: 1 }}>Event ended</button>
          ) : source === 'external' ? (
            <button className="btn-secondary" onClick={handleAction} style={{ flex: 1 }}>
              Get tickets <i className="fas fa-arrow-up-right-from-square" style={{ fontSize: '0.7rem' }}></i>
            </button>
          ) : joined ? (
            confirmLeave ? (
              <>
                <button className="btn-primary" onClick={handleAction} disabled={!onLeave} style={{ flex: 1 }}>
                  Leave this event?
                </button>
                <button className="btn-secondary" onClick={() => setConfirmLeave(false)} style={{ flex: 1 }}>
                  Stay
                </button>
              </>
            ) : (
              <button className="btn-secondary" onClick={handleAction} disabled={!onLeave} style={{ flex: 1 }}>
                <i className="fas fa-check"></i> You're in — tap to leave
              </button>
            )
          ) : (
            <button className="btn-primary" onClick={handleAction} disabled={isFull} style={{ flex: 1 }}>
              {isFull ? 'Event full' : proposal ? 'Ci sono' : 'Join event'}
            </button>
          )}
        </div>
        {source === 'internal' && !joined && !isPast && (
          <p style={{ margin: '8px 0 0', fontSize: '0.75rem', color: 'var(--hb-muted)' }}>
            Joining shows your first name among the attendees.
          </p>
        )}
      </div>
    </article>
  );
}
