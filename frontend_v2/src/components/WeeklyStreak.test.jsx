import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import WeeklyStreak from './WeeklyStreak';

function dayKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

describe('WeeklyStreak', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('falls back to local data, labelled "on this device", when the server is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    localStorage.setItem('hb_token', 'mock-token');

    render(<WeeklyStreak />);

    await waitFor(() => {
      expect(screen.getByText(/on this device/)).toBeInTheDocument();
    });
    // Today is always counted as active in the local fallback.
    expect(screen.getByText(/1 of 7 days/)).toBeInTheDocument();
    for (const label of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });

  it('uses the server streak, labelled "synced across devices", when the server answers', async () => {
    const now = new Date();
    const today = dayKey(now);
    // A second active day inside the same Mon-Sun week (Monday), if it is not today.
    const monday = new Date(now);
    monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    const mondayKey = dayKey(monday);
    const serverDays = mondayKey === today ? [today] : [mondayKey, today];
    localStorage.setItem('hb_token', 'mock-token');
    vi.stubGlobal('fetch', vi.fn().mockImplementation((url) => {
      if (String(url).endsWith('/api/activity/ping')) {
        return Promise.resolve({ ok: true, json: async () => ({ recorded: true }) });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          currentStreak: 3,
          longestStreak: 5,
          activeDaysThisWeek: serverDays,
          source: 'server',
        }),
      });
    }));

    render(<WeeklyStreak />);

    await waitFor(() => {
      expect(screen.getByText(/synced across devices/)).toBeInTheDocument();
    });
    expect(screen.getByText(/3-day streak/)).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`${serverDays.length} of 7 days`))).toBeInTheDocument();
  });

  it('does not call the server when there is no token', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('offline'));
    vi.stubGlobal('fetch', fetchMock);
    localStorage.removeItem('hb_token');

    render(<WeeklyStreak />);

    await waitFor(() => {
      expect(screen.getByText(/on this device/)).toBeInTheDocument();
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
