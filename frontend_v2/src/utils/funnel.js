import { API_BASE_URL } from './constants';

/**
 * Privacy-safe funnel measurement: visit -> quiz_start -> quiz_complete ->
 * registration_complete. Sends only the event name, the path (no query
 * string) and a random per-session id; the backend stores a SHA-256 hash
 * of that id — no IP, email or account id. Fire-and-forget: measurement
 * must never slow down or break the funnel it measures.
 *
 * Landing/SEO/share batch: call trackFunnel('landing_visit') on landing
 * view and trackFunnel('share_click') on share actions. New event names
 * must also be added to the backend allowlist (FunnelController).
 */
const SESSION_KEY = 'hobbybuddy_funnel_session';

function sessionId() {
  try {
    let id = sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id = (window.crypto?.randomUUID?.()
        || `s-${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`);
      sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return `s-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

export function trackFunnel(event) {
  try {
    const body = JSON.stringify({
      event,
      sessionId: sessionId(),
      path: window.location.pathname,
    });
    fetch(`${API_BASE_URL}/api/funnel/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {});
    if (window.plausible) window.plausible(event);
  } catch {
    // measurement is best-effort only
  }
}
