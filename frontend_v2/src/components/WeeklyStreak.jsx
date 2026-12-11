import { useMemo, useState, useEffect } from 'react';
import { API_BASE_URL } from '../utils/constants';

const STORAGE_KEY = 'hb_active_days';
const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Local date key YYYY-MM-DD (local timezone, not UTC). */
function dayKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function readActiveDays() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((d) => typeof d === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * WeeklyStreak — shows which days of the current week the user has been
 * active.
 *
 * SERVER FIRST (Tranche 2): tries GET /api/activity/streak (after a
 * POST /api/activity/ping that records today). When the server answers,
 * the days shown are the server's — synced across devices — and the copy
 * says so. Only when the server is unreachable does it fall back to
 * localStorage on THIS device, labelled honestly. The two counts are
 * never mixed.
 */
export default function WeeklyStreak() {
  const [serverStreak, setServerStreak] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const token = localStorage.getItem('hb_token');
    if (!token) return undefined;
    const headers = { Authorization: `Bearer ${token}` };
    (async () => {
      try {
        // Send the USER's local date with both calls: the server runs on
        // UTC, so at 00:36 CET on a Saturday it is still Friday in UTC and
        // the streak used to mark Friday active while the user's Saturday
        // stayed inactive. dayKey() is local-timezone based (see below).
        const todayKey = dayKey(new Date());
        // Record today first (idempotent), then read the server streak.
        await fetch(`${API_BASE_URL}/api/activity/ping`, {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ date: todayKey }),
        });
        const res = await fetch(`${API_BASE_URL}/api/activity/streak?date=${todayKey}`, { headers });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data && data.source === 'server' && Array.isArray(data.activeDaysThisWeek)) {
          setServerStreak(data);
        }
      } catch {
        /* backend unreachable — local fallback below */
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Today counts as an active day: the lazy initializer reads the stored
  // days, adds today if missing, and persists — so no effect/setState
  // dance is needed on mount.
  const [localDays] = useState(() => {
    const days = readActiveDays();
    const today = dayKey(new Date());
    if (days.includes(today)) return days;
    const next = [...days, today].slice(-60); // keep the last 60 days
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable (private mode) — streak just won't persist */
    }
    return next;
  });

  // Server days win when available; local days are only the fallback.
  const activeDays = serverStreak ? serverStreak.activeDaysThisWeek : localDays;
  const sourceLabel = serverStreak ? 'synced across devices' : 'on this device';

  const weekDays = useMemo(() => {
    const now = new Date();
    // Monday as the first day of the week
    const monday = new Date(now);
    const offset = (now.getDay() + 6) % 7;
    monday.setDate(now.getDate() - offset);
    return DAY_LABELS.map((label, i) => {
      const date = new Date(monday);
      date.setDate(monday.getDate() + i);
      const key = dayKey(date);
      return {
        label,
        key,
        isToday: key === dayKey(now),
        isFuture: date > now,
        active: activeDays.includes(key),
      };
    });
  }, [activeDays]);

  const activeThisWeek = weekDays.filter((d) => d.active).length;

  const message =
    activeThisWeek === 0
      ? 'Today counts — you showed up. That’s how friendships start.'
      : activeThisWeek === 1
        ? 'Nice — 1 active day this week. Small steps, real people.'
        : activeThisWeek >= 5
          ? `🔥 ${activeThisWeek} active days this week — you’re on a roll!`
          : `${activeThisWeek} active days this week — keep the momentum going.`;

  return (
    <section
      aria-label="Your week on HobbyBuddy"
      style={{
        background: 'var(--color-surface)',
        border: '1px solid var(--color-border)',
        borderRadius: 16,
        padding: '16px 18px',
        marginTop: 16,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800 }}>Your week</h2>
        <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
          {activeThisWeek} of 7 days · {sourceLabel}
          {serverStreak && serverStreak.currentStreak >= 2 ? ` · 🔥 ${serverStreak.currentStreak}-day streak` : ''}
        </span>
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 12 }} role="list" aria-label="Days active this week">
        {weekDays.map((d) => (
          <div
            key={d.key}
            role="listitem"
            aria-label={`${d.label}: ${d.active ? 'active' : d.isFuture ? 'upcoming' : 'not active'}`}
            style={{ flex: 1, textAlign: 'center' }}
          >
            <div
              style={{
                height: 44,
                borderRadius: 12,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.05rem',
                background: d.active
                  ? 'var(--color-accent-warm)'
                  : d.isToday
                    ? 'rgba(194, 65, 12, 0.08)'
                    : 'var(--color-surface-hover, #fafaf9)',
                color: d.active ? '#fff' : 'var(--color-text-muted)',
                border: d.isToday && !d.active ? '1.5px dashed var(--color-accent-warm)' : '1px solid var(--color-border)',
              }}
            >
              {d.active ? '✓' : d.isToday ? '•' : ''}
            </div>
            <div
              style={{
                fontSize: '0.68rem',
                fontWeight: d.isToday ? 800 : 600,
                color: d.isToday ? 'var(--color-accent-warm)' : 'var(--color-text-muted)',
                marginTop: 6,
              }}
            >
              {d.label}
            </div>
          </div>
        ))}
      </div>

      <p style={{ margin: '12px 0 0', fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
        {message}
      </p>
    </section>
  );
}
