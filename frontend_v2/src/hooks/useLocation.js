import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/useAuth';
import { API_BASE_URL } from '../utils/constants';

const CITY_STORAGE_KEY = 'hb_user_city';
const GEO_STORAGE_KEY = 'hb_geo_tried';
const LAT_STORAGE_KEY = 'hb_lat';
const LNG_STORAGE_KEY = 'hb_lng';

/**
 * Shared location hook for Discover and Events pages.
 *
 * Location resolution chain:
 *   1. Explicitly set city (manual input, persisted to localStorage)
 *   2. City saved in the user profile (fetched once on mount)
 *   3. Browser geolocation (one-time consent, persisted coords)
 *   4. null (triggers "set your city" fallback in UI)
 *
 * The profile city used to be skipped entirely, so the pill kept saying
 * "Set your city" even after the user had saved Roma in their profile —
 * while the backend was already filtering by that profile city.
 *
 * Provides geolocation consent flow: requests permission once per session,
 * stores result, and lets the user override with manual city input anytime.
 */
export default function useLocation() {
  const { authFetch, token } = useAuth();
  // The manual city (typed by the user, persisted) and the profile city
  // (fetched once on mount) are kept SEPARATE. The old code stored a
  // single `city` that "explore all" wiped — including the persisted
  // manual city — and "Back to nearby" never restored it, so the pill
  // fell back to "Set your city" while the backend silently filtered by
  // the profile city. Now the effective city is derived, and entering or
  // leaving explore-all mode cannot lose either source.
  const [manualCity, setManualCityState] = useState(() => localStorage.getItem(CITY_STORAGE_KEY) || '');
  const [profileCity, setProfileCity] = useState('');
  const [lat, setLat] = useState(() => localStorage.getItem(LAT_STORAGE_KEY) || null);
  const [lng, setLng] = useState(() => localStorage.getItem(LNG_STORAGE_KEY) || null);
  const [geoStatus, setGeoStatus] = useState(() => {
    if (localStorage.getItem(GEO_STORAGE_KEY)) return 'done';
    return 'idle'; // 'idle' | 'requesting' | 'done' | 'denied'
  });
  // "Explore all" mode: ignore every location filter and ask the backend
  // for everyone (all=true). Clearing the manual city alone did NOT do
  // this — the backend fell back to the profile city, or returned empty
  // people + a noLocation fallback when there was no profile city.
  const [exploreAll, setExploreAll] = useState(false);

  // Effective city for the pill and the API: explore-all ignores location
  // entirely; otherwise the manual city wins, then the profile city.
  const city = exploreAll ? '' : (manualCity || profileCity);

  // Pick up the city saved in the profile. A manual city always wins and
  // is never overwritten by the profile.
  useEffect(() => {
    // Guests browse public events without an account: never call the
    // authenticated profile endpoint for them (its 401 would bounce a
    // guest to /login and kill the value-before-account funnel).
    if (!token) return undefined;
    let cancelled = false;
    authFetch(`${API_BASE_URL}/api/users/me`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.city) setProfileCity(data.city);
      })
      .catch(() => { /* no profile city: the pill stays "Set your city" */ });
    return () => { cancelled = true; };
  }, [authFetch, token]);

  // Try geolocation once per session (non-blocking)
  const requestGeolocation = useCallback(() => {
    if (localStorage.getItem(GEO_STORAGE_KEY)) return;
    if (!navigator.geolocation) {
      localStorage.setItem(GEO_STORAGE_KEY, '1');
      setGeoStatus('denied');
      return;
    }
    setGeoStatus('requesting');
    localStorage.setItem(GEO_STORAGE_KEY, '1');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const la = pos.coords.latitude;
        const ln = pos.coords.longitude;
        localStorage.setItem(LAT_STORAGE_KEY, la);
        localStorage.setItem(LNG_STORAGE_KEY, ln);
        setLat(String(la));
        setLng(String(ln));
        setGeoStatus('done');
      },
      () => {
        setGeoStatus('denied');
      },
      { timeout: 8000, enableHighAccuracy: false }
    );
  }, []);

  // Manual city override — picking a city leaves "explore all" mode.
  const setManualCity = useCallback((newCity) => {
    const trimmed = newCity.trim();
    setExploreAll(false);
    setManualCityState(trimmed);
    if (trimmed) {
      localStorage.setItem(CITY_STORAGE_KEY, trimmed);
    } else {
      localStorage.removeItem(CITY_STORAGE_KEY);
    }
  }, []);

  // Enter "explore all" mode: only the mode flips — the manual and profile
  // cities stay stored, so "Back to nearby" restores the pill at once.
  // The old code cleared the city and its storage key here, and nothing
  // ever put them back.
  const exploreAllUsers = useCallback(() => {
    setExploreAll(true);
  }, []);

  const clearExploreAll = useCallback(() => {
    setExploreAll(false);
  }, []);

  // Build query params for API calls
  const buildParams = useCallback((extra = {}) => {
    const params = new URLSearchParams();
    if (exploreAll) {
      params.set('all', 'true');
    } else {
      if (city) params.set('city', city);
      if (lat) params.set('lat', lat);
      if (lng) params.set('lng', lng);
    }
    Object.entries(extra).forEach(([k, v]) => {
      if (v !== null && v !== undefined && v !== '') params.set(k, v);
    });
    return params.toString();
  }, [city, lat, lng, exploreAll]);

  return {
    city,
    lat,
    lng,
    geoStatus,
    setManualCity,
    requestGeolocation,
    buildParams,
    hasLocation: !!(city || (lat && lng)),
    exploreAll,
    exploreAllUsers,
    clearExploreAll,
  };
}
