/**
 * Person card — rich, social, qualitative only.
 * Shows photo (when present), archetype/vibe words, shared strengths
 * and hobbies. NEVER shows a match number or percentage.
 */
export default function PeopleCard({ person, onConnect, onOpen }) {
  const {
    id, name = 'Buddy', archetype = '', hobbies = '', city = '',
    personalityTagline = '', matchLabel = '', sharedStrengths = [],
    sameCity = false, age = null,
  } = person;

  const initial = name?.[0]?.toUpperCase() || '?';
  const hobbyList = Array.isArray(hobbies)
    ? hobbies
    : typeof hobbies === 'string'
      ? hobbies.split(',').map(h => h.trim()).filter(Boolean)
      : [];
  const tagline = personalityTagline || person.bio || '';
  let photo = '';
  try {
    const parsed = JSON.parse(person.photosJson || '[]');
    if (Array.isArray(parsed)) photo = parsed.find(p => typeof p === 'string' && p.trim()) || '';
  } catch { photo = ''; }

  const why = [
    ...(matchLabel ? [matchLabel] : []),
    ...(sameCity && city ? [`Both in ${city}`] : []),
    ...(Array.isArray(sharedStrengths) ? sharedStrengths.slice(0, 2) : []),
  ].slice(0, 3);

  return (
    <article className="people-card">
      <div className="hb-person-cover" aria-hidden="true">
        {photo && <img src={photo} alt="" loading="lazy" />}
      </div>
      <div className="hb-person-body">
        <div className="hb-person-avatar" aria-hidden="true">
          {photo ? <img src={photo} alt="" /> : initial}
        </div>
        <h3 className="people-card-name" style={{ marginTop: 10 }}>
          {name}{age ? <span style={{ fontWeight: 600, color: 'var(--hb-muted)' }}>, {age}</span> : null}
        </h3>
        <div className="people-card-meta-row">
          {archetype && <span className="people-card-archetype">{archetype}</span>}
          {city && (
            <span className="people-card-location">
              <i className="fas fa-location-dot" style={{ fontSize: '0.65rem' }}></i> {city}
            </span>
          )}
        </div>

        {why.length > 0 && (
          <div className="hb-person-why" aria-label="Why you might click">
            {why.map((w, i) => <span key={i} className="hb-why-chip">{w}</span>)}
          </div>
        )}

        {tagline && <p className="people-card-tagline">“{tagline}”</p>}

        {hobbyList.length > 0 && (
          <div className="people-card-hobbies">
            {hobbyList.slice(0, 4).map((h, i) => (
              <span key={i} className="people-card-hobby-chip">{h}</span>
            ))}
            {hobbyList.length > 4 && (
              <span className="people-card-hobby-chip">+{hobbyList.length - 4} more</span>
            )}
          </div>
        )}

        <div className="hb-person-actions">
          {onConnect && (
            <button className="hb-connect" onClick={() => onConnect(id)}>
              <i className="fas fa-user-plus" style={{ marginRight: 6 }}></i>Connect
            </button>
          )}
          {onOpen && (
            <button className="hb-view" onClick={() => onOpen(id)}>View</button>
          )}
        </div>
      </div>
    </article>
  );
}
