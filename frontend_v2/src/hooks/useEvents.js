import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/useAuth';
import { API_BASE_URL } from '../utils/constants';

/**
 * Events data hook — fetches paginated event listing with filters.
 *
 * Supports: city, hobby, source (internal/external/all), pagination.
 *
 * Honest data only: when the API has no events for the area (or the call
 * fails), the page shows the API's fallback / an honest empty state — never
 * invented sample events. Demo fallback data used to be substituted here,
 * which misled users (the banner said "No events in Rome yet" while sample
 * events were listed below it).
 */
export default function useEvents(city, buildParams, initialFilters = {}) {
  const { authFetch } = useAuth();
  const [events, setEvents] = useState([]);
  const [pagination, setPagination] = useState({ page: 0, size: 12, totalElements: 0, totalPages: 0 });
  const [filters, setFilters] = useState({ source: 'all', hobby: '', when: 'upcoming', kind: 'all', ...initialFilters });
  const [fallback, setFallback] = useState(null);
  const [location, setLocation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchEvents = useCallback(async (page = 0) => {
    setLoading(true);
    setError(null);
    try {
      const params = buildParams({
        source: filters.source,
        hobby: filters.hobby || '',
        when: filters.when || 'upcoming',
        kind: filters.kind && filters.kind !== 'all' ? filters.kind : '',
        page,
        size: pagination.size,
      });
      const res = await authFetch(`${API_BASE_URL}/api/events?${params}`);
      if (!res.ok) {
        throw new Error('Failed to load events');
      }
      const json = await res.json();
      setEvents(json.events || []);
      setPagination(json.pagination || { page: 0, size: 12, totalElements: 0, totalPages: 0 });
      setFallback(json.fallback || null);
      setLocation(json.location || null);
    } catch (err) {
      setError(err?.message || 'Failed to load events');
      setEvents([]);
      setPagination({ page: 0, size: 12, totalElements: 0, totalPages: 0 });
      setFallback(null);
      setLocation(null);
    } finally {
      setLoading(false);
    }
  }, [authFetch, buildParams, filters, pagination.size]);

  useEffect(() => {
    const timer = setTimeout(() => fetchEvents(0), 0);
    return () => clearTimeout(timer);
  }, [fetchEvents]);

  const setFilter = useCallback((key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }));
  }, []);

  const goToPage = useCallback((page) => {
    fetchEvents(page);
  }, [fetchEvents]);

  return {
    events,
    pagination,
    filters,
    fallback,
    location,
    loading,
    error,
    setFilter,
    goToPage,
    refetch: fetchEvents,
  };
}
