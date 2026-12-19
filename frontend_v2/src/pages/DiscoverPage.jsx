import { useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import useLocation from '../hooks/useLocation';
import useDiscover from '../hooks/useDiscover';
import PeopleCard from '../components/discover/PeopleCard';
import EventTeaserCard from '../components/discover/EventTeaserCard';
import SuggestionsPanel from '../components/discover/SuggestionsPanel';
import FallbackState from '../components/discover/FallbackState';
import Navbar from '../components/ui/Navbar';
import { showToast } from '../utils/toast';
import { API_BASE_URL } from '../utils/constants';

/**
 * Discover page — social discovery surface.
 *
 * Shows:
 * - Location bar (city selector + geolocation)
 * - Smart suggestions panel
 * - Nearby compatible people (ranked cards)
 * - Event teasers (link to full Events page)
 * - Fallback states when area is sparse
 */
export default function DiscoverPage() {
  const { token } = useAuth();
  const navigate = useNavigate();
  const {
    city, geoStatus, setManualCity, requestGeolocation, buildParams, hasLocation,
    exploreAll, exploreAllUsers, clearExploreAll,
  } = useLocation();
  const {
    people, eventTeasers, suggestions, location, fallback, loading, refetch,
  } = useDiscover(city, buildParams);

  const [showCityInput, setShowCityInput] = useState(false);
  const [pendingCity, setPendingCity] = useState('');

  const handleCitySubmit = () => {
    const trimmed = pendingCity.trim();
    if (trimmed) {
      setManualCity(trimmed);
      setShowCityInput(false);
      setPendingCity('');
    }
  };

  const handleSetCity = useCallback(() => {
    setShowCityInput(true);
    setPendingCity(city || '');
  }, [city]);

  const handleExploreAll = useCallback(() => {
    // Real "explore all": send all=true so the backend skips the city
    // filter (and the profile-city fallback) instead of just clearing the
    // manual city and silently falling back to the profile city.
    exploreAllUsers();
    refetch();
  }, [exploreAllUsers, refetch]);

  const handleBackToNearby = useCallback(() => {
    clearExploreAll();
    refetch();
  }, [clearExploreAll, refetch]);

  const handleOpenProfile = useCallback((personId) => {
    navigate(`/profile/${personId}`);
  }, [navigate]);

  const handleConnect = useCallback(async (candidateId) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/match-requests/${candidateId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('hb_token') || ''}`,
        },
      });
      if (res.ok) {
        showToast('Match request sent!', 'success');
        refetch(); // refresh to remove the person from the list
      } else if (res.status === 409) {
        showToast('You already sent a request to this person.', 'error');
      } else {
        // Honest failure: never toast success when the server rejected it
        // (the old code did, so a failed Connect looked sent).
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Could not send the match request', 'error');
      }
    } catch {
      showToast('Could not send the match request — check your connection', 'error');
    }
  }, [refetch]);

  if (!token) {
    navigate('/login');
    return null;
  }

  return (
    <>
      <div className="bg-mesh">
        <div className="orb orb-1"></div>
        <div className="orb orb-2"></div>
        <div className="orb orb-3"></div>
      </div>

      <Navbar />

      <div className="hb-page-wide">
        <p className="hb-eyebrow">Discover</p>
        <h1 className="hb-h1">Find your people</h1>
        <p className="hb-sub" style={{ marginBottom: 16 }}>{city ? `People in ${city} who share your hobbies and energy.` : 'People who share your hobbies and energy.'}</p>

        {/* ── Location bar ── */}
        <div className="location-bar">
          <div className="location-pill">
            <i className="fas fa-map-marker-alt" style={{ color: 'var(--color-accent-warm)' }}></i>
            {showCityInput ? (
              <form onSubmit={(e) => { e.preventDefault(); handleCitySubmit(); }} style={{ display: 'flex', gap: 8 }}>
                <input
                  type="text"
                  value={pendingCity}
                  onChange={(e) => setPendingCity(e.target.value)}
                  placeholder="Enter your city..."
                  autoFocus
                  style={{
                    background: 'transparent', border: 'none', outline: 'none',
                    color: 'var(--color-text)', fontSize: '0.9rem', width: 160,
                  }}
                />
                <button type="submit" className="btn-primary" style={{ padding: '4px 12px', fontSize: '0.8rem' }}>Set</button>
                <button type="button" onClick={() => setShowCityInput(false)} className="btn-secondary" style={{ padding: '4px 12px', fontSize: '0.8rem' }}>Cancel</button>
              </form>
            ) : (
              <span
                onClick={handleSetCity}
                style={{ cursor: 'pointer', fontSize: '0.9rem', fontWeight: 600 }}
              >
                {exploreAll ? 'Everywhere' : city || 'Set your city'}
              </span>
            )}
          </div> {/* .location-pill */}

          {geoStatus === 'idle' && !city && (
            <button className="btn-secondary" onClick={requestGeolocation} style={{ padding: '6px 14px', fontSize: '0.8rem' }}>
              <i className="fas fa-crosshairs"></i> Use my location
            </button>
          )}

          {geoStatus === 'requesting' && (
            <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
              <i className="fas fa-spinner fa-spin"></i> Detecting...
            </span>
          )}

          {hasLocation && !exploreAll && (
            <button className="btn-secondary" onClick={handleExploreAll} style={{ padding: '6px 14px', fontSize: '0.8rem' }}>
              <i className="fas fa-globe"></i> Explore all
            </button>
          )}

          {exploreAll && (
            <button className="btn-secondary" onClick={handleBackToNearby} style={{ padding: '6px 14px', fontSize: '0.8rem' }}>
              <i className="fas fa-map-marker-alt"></i> Back to nearby
            </button>
          )}
        </div> {/* .location-bar */}

        {/* ── Fallback state ── */}
        {fallback && people.length === 0 && (
          <FallbackState
            fallback={fallback}
            onSetCity={handleSetCity}
            onExploreAll={handleExploreAll}
          />
        )}

        {/* ── People section ── */}
        <div style={{ marginBottom: 40 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, letterSpacing: '-0.02em' }}>
              {exploreAll ? 'Everyone on HobbyBuddy' : city ? `People in ${city}` : 'People near you'}
            </h2>
            {!loading && people.length > 0 && (
              <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
                {people.length} {people.length === 1 ? 'person' : 'people'}
              </span>
            )}
          </div>

          {loading ? (
            <div className="hb-people-grid" aria-label="Loading people">
              {[0,1,2,3].map(i => <div key={i} className="hb-skeleton" style={{ height: 260 }} />)}
            </div>
          ) : people.length > 0 ? (
<div className="hb-people-grid">
              {people.map((person) => (
                <PeopleCard key={person.id} person={person} onConnect={handleConnect} onOpen={handleOpenProfile} />
              ))}
            </div>
          ) : !fallback ? (
            <FallbackState
              fallback={{ type: 'sparse_area', message: `No one found yet${city ? ` in ${city}` : ''}.`, action: 'explore_all', actionLabel: 'Explore everyone', image: 'https://d8j0ntlcm91z4.cloudfront.net/user_3F8g8wgqGblsT9ojkykW6TOorbT/hf_20260619_154708_5b9d1342-bd64-412d-8aa7-5032c79e6283.png' }}
              onSetCity={handleSetCity}
              onExploreAll={handleExploreAll}
            />
          ) : null}
        </div>

                {/* ── Suggestions ── */}
        <SuggestionsPanel suggestions={suggestions} location={location} />

        {/* ── Event teasers ── */}
        {eventTeasers && eventTeasers.length > 0 && (
          <div style={{ marginBottom: 40 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, letterSpacing: '-0.02em' }}>
                🎟️ Events near {city || 'you'}
              </h2>
              <Link to="/events" className="btn-secondary" style={{ padding: '6px 14px', fontSize: '0.8rem' }}>
                View all events →
              </Link>
            </div>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
              gap: 12,
            }}>
              {eventTeasers.map((event, i) => (
                <EventTeaserCard key={event.id || `teaser-${i}`} event={event} />
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
