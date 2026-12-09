import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import InviteFriends from './InviteFriends';

const statsResponse = {
  referralCount: 1,
  invitesSent: 2,
  invitesJoined: 1,
  invitesPending: 1,
};

const authFetch = vi.fn(async (url) => {
  if (String(url).includes('/api/invites/stats')) {
    return { ok: true, json: async () => statsResponse };
  }
  if (String(url).includes('/api/invites')) {
    return {
      ok: true,
      json: async () => ({
        inviteLink: 'https://hobbybuddy.vercel.app/register?ref=token123',
        token: 'token123',
        expiresAt: '2026-12-16T00:00:00Z',
      }),
    };
  }
  return { ok: false, json: async () => ({}) };
});

vi.mock('../context/useAuth', () => ({
  useAuth: () => ({ authFetch }),
}));

describe('InviteFriends', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('userId', '7');
    vi.clearAllMocks();
    Object.defineProperty(window.navigator, 'clipboard', {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });
  });

  it('renders the invite page with a fallback link containing the user id', () => {
    render(
      <MemoryRouter>
        <InviteFriends />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Invite Your Friends' })).toBeInTheDocument();
    expect(screen.getByLabelText('Invite link')).toHaveValue(
      'http://localhost:3000/register?ref=7',
    );
    expect(screen.getByRole('button', { name: /Copy Link/ })).toBeInTheDocument();
  });

  it('loads server stats and shows the first milestone as reached', async () => {
    render(
      <MemoryRouter>
        <InviteFriends />
      </MemoryRouter>,
    );
    // joinedCount = 1 from the server -> the "1 invite" milestone is done.
    await waitFor(() => {
      expect(authFetch).toHaveBeenCalledWith(expect.stringContaining('/api/invites/stats'));
    });
    await waitFor(() => {
      expect(screen.getByText(/First invite sent/)).toBeInTheDocument();
    });
  });

  it('generates a server one-time link on demand', async () => {
    render(
      <MemoryRouter>
        <InviteFriends />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Generate my personal invite link/ }));
    await waitFor(() => {
      expect(screen.getByText(/One-time link ready/)).toBeInTheDocument();
    });
    expect(screen.getByLabelText('Invite link')).toHaveValue(
      'https://hobbybuddy.vercel.app/register?ref=token123',
    );
  });

  it('copies the link and shows "Copied!"', async () => {
    render(
      <MemoryRouter>
        <InviteFriends />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Copy Link/ }));
    await waitFor(() => {
      expect(screen.getByText('Copied!')).toBeInTheDocument();
    });
  });
});
