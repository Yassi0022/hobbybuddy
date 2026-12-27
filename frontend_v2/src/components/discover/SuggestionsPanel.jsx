/**
 * Smart suggestions panel for the Discover page.
 * Qualitative only: no user/event counters while numbers are low.
 */
export default function SuggestionsPanel({ suggestions }) {
  if (!suggestions) return null;

  const { hasPeopleInCity, hasUpcomingEventsInCity, localTip } = suggestions;

  return (
    <div className="suggestions-panel">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <i className="fas fa-lightbulb" style={{ color: 'var(--hb-warm)' }} aria-hidden="true"></i>
        <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>Around you</h3>
      </div>

      {(hasPeopleInCity || hasUpcomingEventsInCity) && (
        <div style={{ display: 'flex', gap: 16, marginBottom: 12, flexWrap: 'wrap' }}>
          {hasPeopleInCity && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <i className="fas fa-user-group" style={{ color: 'var(--hb-warm)' }} aria-hidden="true"></i>
              <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>People nearby</span>
            </div>
          )}
          {hasUpcomingEventsInCity && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <i className="fas fa-calendar-day" style={{ color: 'var(--hb-warm)' }} aria-hidden="true"></i>
              <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>Events coming up</span>
            </div>
          )}
        </div>
      )}

      {localTip && (
        <p style={{
          margin: 0, fontSize: '0.85rem', color: 'var(--color-text-light)',
          lineHeight: 1.5, fontStyle: 'italic',
        }}>
          {localTip}
        </p>
      )}
    </div>
  );
}
