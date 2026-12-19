/**
 * Smart suggestions panel for the Discover page.
 * Shows local stats and contextual tips to make discovery feel alive.
 */
export default function SuggestionsPanel({ suggestions }) {
  if (!suggestions) return null;

  const { activeUsersInCity, upcomingEventsInCity, localTip } = suggestions;

  return (
    <div className="suggestions-panel">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <i className="fas fa-lightbulb" style={{ color: 'var(--hb-warm)' }} aria-hidden="true"></i>
        <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>Around you</h3>
      </div>

      {(activeUsersInCity > 0 || upcomingEventsInCity > 0) && (
        <div style={{ display: 'flex', gap: 16, marginBottom: 12, flexWrap: 'wrap' }}>
          {activeUsersInCity > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <i className="fas fa-user-group" style={{ color: 'var(--hb-warm)' }} aria-hidden="true"></i>
              <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>{activeUsersInCity} active {activeUsersInCity === 1 ? 'person' : 'people'}</span>
            </div>
          )}
          {upcomingEventsInCity > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <i className="fas fa-calendar-day" style={{ color: 'var(--hb-warm)' }} aria-hidden="true"></i>
              <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>{upcomingEventsInCity} upcoming {upcomingEventsInCity === 1 ? 'event' : 'events'}</span>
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
