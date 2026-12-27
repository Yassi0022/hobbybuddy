import { useState, useCallback, useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import useLocation from '../hooks/useLocation';
import useEvents from '../hooks/useEvents';
import EventCard from '../components/events/EventCard';
import EventFilters from '../components/events/EventFilters';
import CreateEventModal from '../components/events/CreateEventModal';
import VenueClaimForm from '../components/events/VenueClaimForm';
import EmptyState from '../components/ui/EmptyState';
import Navbar from '../components/ui/Navbar';
import { showToast } from '../utils/toast';
import { API_BASE_URL } from '../utils/constants';

/**
 * Events page — full event browsing and creation surface.
 *
 * Shows:
 * - Location bar (shared with Discover)
 * - Filter bar (source, hobby)
 * - Paginated event grid
 * - Create event button + modal
 * - Fallback states
 */
export default function EventsPage() {
  const { token, authFetch } = useAuth();
  const navigate = useNavigate();
  const { city, geoStatus, setManualCity, requestGeolocation, buildParams } = useLocation();
  const {
    events, pagination, filters, fallback, loading,
    setFilter, goToPage, refetch,
  } = useEvents(city, buildParams);

  const [searchParams] = useSearchParams();
  const cityParamApplied = useRef(false);
  // Landing CTA lands here as /events?city=Palermo: honour it once, even
  // for guests (value before account), without fighting later manual picks.
  useEffect(() => {
    const cityParam = searchParams.get('city');
    if (cityParam && !cityParamApplied.current) {
      cityParamApplied.current = true;
      setManualCity(cityParam);
    }
  }, [searchParams, setManualCity]);

  const [showCityInput, setShowCityInput] = useState(false);
  const [pendingCity, setPendingCity] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);

  const handleCitySubmit = () => {
    const trimmed = pendingCity.trim();
    if (trimmed) {
      setManualCity(trimmed);
      setShowCityInput(false);
      setPendingCity('');
    }
  };

  const handleFilterChange = useCallback((key, value) => {
    setFilter(key, value);
  }, [setFilter]);

  const handleApplyFilters = useCallback((page) => {
    goToPage(page);
  }, [goToPage]);

  const handleJoinEvent = useCallback(async (eventId) => {
    if (!token) {
      // Looking is public; RSVP needs a verified account. Quiz first.
      navigate(`/quiz?next=${encodeURIComponent(`/events/${eventId}`)}`);
      return;
    }
    try {
      // Absolute URL: the old relative "/api/events/…/join" only worked in
      // dev via the Vite proxy, and authFetch prepends no base. In
      // production a relative URL can also return the SPA HTML with HTTP
      // 200, so a successful response must actually be JSON from the API
      // before we claim the join worked.
      const res = await authFetch(`${API_BASE_URL}/api/events/${eventId}/join`, { method: 'POST' });
      const contentType = res.headers?.get?.('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        showToast('Joined event!', 'success');
        refetch();
      } else if (res.ok) {
        showToast('Could not join the event — unexpected response from the server', 'error');
      } else {
        // Honest failure: never toast success when the server rejected it.
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Could not join the event', 'error');
      }
    } catch {
      showToast('Could not join the event — check your connection', 'error');
    }
  }, [authFetch, refetch, token, navigate]);

  const handleLeaveEvent = useCallback(async (eventId) => {
    try {
      const res = await authFetch(`${API_BASE_URL}/api/events/${eventId}/join`, { method: 'DELETE' });
      const contentType = res.headers?.get?.('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        showToast('You left the event', 'success');
        refetch();
      } else if (res.ok) {
        showToast('Could not leave the event — unexpected response from the server', 'error');
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Could not leave the event', 'error');
      }
    } catch {
      showToast('Could not leave the event — check your connection', 'error');
    }
  }, [authFetch, refetch]);

  const handleEventCreated = useCallback(() => {
    setShowCreateModal(false);
    refetch();
  }, [refetch]);

  // Guests browse freely (public listing); only RSVP/create need account.

  const totalPages = pagination?.totalPages || 0;

  return (
    <>
      <div className="bg-mesh">
        <div className="orb orb-1"></div>
        <div className="orb orb-2"></div>
        <div className="orb orb-3"></div>
      </div>

      {token ? <Navbar /> : (
        <nav className="navbar navbar-solid">
          <div className="nav-container">
            <Link to="/" className="logo"><i className="fas fa-users" aria-hidden="true" /><span>HobbyBuddy</span></Link>
            <span style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
              <Link to="/quiz" style={{ fontWeight: 800 }}>Quiz hobby</Link>
              <Link to="/login" style={{ fontWeight: 800 }}>Accedi</Link>
            </span>
          </div>
        </nav>
      )}

      <div className="hb-page-wide">

        {/* ── Header ── */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 28, flexWrap: 'wrap', gap: 12 }}>
          <div>
<p className="hb-eyebrow">Events</p>
            <h1 className="hb-h1">Attività da fare insieme</h1>
            <p style={{ margin: 0, fontSize: '0.92rem', color: 'var(--color-text-muted)' }}>
              {city ? `Cose da fare insieme a ${city}, più un po' di cultura` : 'Cose da fare insieme vicino a te'}
            </p>
          </div>
          {token ? (
            <button className="btn-primary" onClick={() => setShowCreateModal(true)} style={{ minWidth: 160 }}>
              <i className="fas fa-plus"></i> Proponi attività
            </button>
          ) : (
            <Link to="/quiz" className="btn-primary" style={{ minWidth: 160, textAlign: 'center', textDecoration: 'none', padding: '12px 18px' }}>
              Inizia dai tuoi hobby (1 minuto)
            </Link>
          )}
        </div>

        {/* ── Location bar ── */}
        <div className="location-bar">
          <div className="location-pill">
            <i className="fas fa-map-marker-alt" style={{ color: 'var(--color-accent-amber)' }}></i>
            {showCityInput ? (
              <form onSubmit={(e) => { e.preventDefault(); handleCitySubmit(); }} style={{ display: 'flex', gap: 8 }}>
                <input
                  type="text" value={pendingCity} onChange={(e) => setPendingCity(e.target.value)}
                  placeholder="Enter your city..." autoFocus
                  style={{
                    background: 'transparent', border: 'none', outline: 'none',
                    color: 'var(--color-text)', fontSize: '0.9rem', width: 160,
                  }}
                />
                <button type="submit" className="btn-primary" style={{ padding: '4px 12px', fontSize: '0.8rem' }}>Set</button>
                <button type="button" onClick={() => setShowCityInput(false)} className="btn-secondary" style={{ padding: '4px 12px', fontSize: '0.8rem' }}>Cancel</button>
              </form>
            ) : (
              <span onClick={() => { setShowCityInput(true); setPendingCity(city || ''); }}
                style={{ cursor: 'pointer', fontSize: '0.9rem', fontWeight: 600 }}>
                {city || 'Set your city'}
              </span>
            )}
          </div> {/* .location-pill */}
          {geoStatus === 'idle' && !city && (
            <button className="btn-secondary" onClick={requestGeolocation} style={{ padding: '6px 14px', fontSize: '0.8rem' }}>
              <i className="fas fa-crosshairs"></i> Use my location
            </button>
          )}
        </div>

        {/* ── Upcoming / Past ── Main list is upcoming only; finished
            events live in their own section, never mixed in. */}
        <div role="tablist" aria-label="Event timing" style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          {[['upcoming', 'Upcoming'], ['past', 'Past']].map(([value, label]) => (
            <button
              key={value}
              role="tab"
              aria-selected={(filters.when || 'upcoming') === value}
              className={(filters.when || 'upcoming') === value ? 'btn-primary' : 'btn-secondary'}
              style={{ padding: '8px 18px', fontSize: '0.88rem' }}
              onClick={() => handleFilterChange('when', value)}
            >
              {label}
            </button>
          ))}
        </div>

        {/* ── Filters ── */}
        <EventFilters filters={filters} onChange={handleFilterChange} onApply={handleApplyFilters} />

        {/* ── Fallback ── */}
        {fallback && (
          <EmptyState
            image={fallback.action === 'no_events' ? 'https://d8j0ntlcm91z4.cloudfront.net/user_3F8g8wgqGblsT9ojkykW6TOorbT/hf_20260619_154708_5b9d1342-bd64-412d-8aa7-5032c79e6283.png' : null}
            title={fallback.message}
            body={fallback.action === 'no_events' ? 'Be the first to host something here.' : null}
            action={
              fallback.action === 'create_event' ? { label: 'Create an event', onClick: () => setShowCreateModal(true) }
              : fallback.action === 'set_city' ? { label: 'Set your city', onClick: () => setShowCityInput(true) }
              : null
            }
          />
        )}

        {/* ── Events grid ── */}
        {loading ? (
          <div className="hb-people-grid" aria-label="Loading events">
            {[0,1,2,3].map(i => <div key={i} className="hb-skeleton" style={{ height: 280 }} />)}
          </div>
        ) : events.length > 0 ? (
          <>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
              gap: 16,
            }}>
              {events.map((event) => (
                <EventCard
                  key={event.id || `evt-${event.title}-${event.date || ''}`}
                  event={event}
                  onJoin={handleJoinEvent}
                  onLeave={handleLeaveEvent}
                />
              ))}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 32 }}>
                {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => (
                  <button
                    key={i}
                    onClick={() => goToPage(i)}
                    className={pagination.page === i ? 'btn-primary' : 'btn-secondary'}
                    style={{ padding: '6px 14px', fontSize: '0.8rem', minWidth: 40 }}
                  >
                    {i + 1}
                  </button>
                ))}
              </div>
            )}
          </>
        ) : !fallback ? (
          <EmptyState
            image="https://d8j0ntlcm91z4.cloudfront.net/user_3F8g8wgqGblsT9ojkykW6TOorbT/hf_20260619_154708_5b9d1342-bd64-412d-8aa7-5032c79e6283.png"
            title={(filters.when || 'upcoming') === 'past' ? 'No past events' : 'No upcoming events yet'}
            body={(filters.when || 'upcoming') === 'past'
              ? 'Events you host or join will show up here after they happen.'
              : 'Be the first to host something here — create an event and invite your people.'}
            action={(filters.when || 'upcoming') === 'past'
              ? { label: 'See upcoming events', onClick: () => handleFilterChange('when', 'upcoming') }
              : { label: 'Create an event', onClick: () => setShowCreateModal(true) }}
          />
        ) : null}
      </div>

      <VenueClaimForm />

      {/* ── Create event modal ── */}
      {showCreateModal && (
        <CreateEventModal
          city={city}
          onClose={() => setShowCreateModal(false)}
          onCreated={handleEventCreated}
        />
      )}
    </>
  );
}
