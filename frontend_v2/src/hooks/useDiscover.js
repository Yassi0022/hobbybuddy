import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/useAuth';
import { API_BASE_URL } from '../utils/constants';
import { DEMO_PEOPLE } from '../utils/demoData';

/**
 * Discover data hook — fetches people, event teasers, and suggestions.
 *
 * Handles loading, error, and fallback states.
 * Re-fetches when city or auth token changes.
 */
export default function useDiscover(city, buildParams) {
  const { authFetch } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchDiscover = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = buildParams({ limit: 10 });
      const res = await authFetch(`${API_BASE_URL}/api/discover?${params}`);
      if (!res.ok) {
        throw new Error('Failed to load discover');
      }
      const json = await res.json();
      if (json.people && json.people.length > 0) {
        setData(json);
      } else {
        setData({ ...json, people: DEMO_PEOPLE });
      }
    } catch (err) {
      setError(err?.message || 'Failed to load discover');
      setData({ people: DEMO_PEOPLE, eventTeasers: [], suggestions: null });
    } finally {
      setLoading(false);
    }
  }, [authFetch, buildParams]);

  useEffect(() => {
    const timer = setTimeout(() => fetchDiscover(), 0);
    return () => clearTimeout(timer);
  }, [fetchDiscover]);

  return {
    people: data?.people && data.people.length > 0 ? data.people : DEMO_PEOPLE,
    eventTeasers: data?.eventTeasers || [],
    suggestions: data?.suggestions || null,
    location: data?.location || null,
    fallback: data?.fallback || null,
    loading,
    error,
    refetch: fetchDiscover,
  };
}
