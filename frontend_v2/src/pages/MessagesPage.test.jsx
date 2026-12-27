import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MessagesPage from './MessagesPage';

// No real WebSocket in tests: the STOMP client is a no-op stub.
vi.mock('@stomp/stompjs', () => ({
  Client: class {
    activate() {}
    deactivate() {}
    subscribe() {}
    publish() {}
    get connected() { return false; }
  },
}));
vi.mock('sockjs-client', () => ({ default: class {} }));

const serverConversations = [
  {
    partnerId: 2,
    partnerName: 'Giulia Colombo',
    partnerArchetype: 'The Visionary',
    partnerCity: 'Milano',
    lastMessage: {
      content: 'Are you bringing your 35mm lens Saturday?',
      timestamp: new Date().toISOString(),
      senderId: 2,
      messageType: 'TEXT',
    },
    lastMessageAt: new Date().toISOString(),
    unreadCount: 2,
  },
  {
    partnerId: 3,
    partnerName: 'Matteo Ferrari',
    partnerArchetype: 'The Analyst',
    partnerCity: 'Milano',
    lastMessage: {
      content: '',
      timestamp: new Date().toISOString(),
      senderId: 3,
      messageType: 'IMAGE',
      attachmentName: 'synth.jpg',
    },
    lastMessageAt: new Date().toISOString(),
    unreadCount: 0,
  },
];

const threadMessages = [
  { id: 1, senderId: 2, receiverId: 1, content: 'Hey there!', timestamp: new Date().toISOString(), messageType: 'TEXT' },
  { id: 2, senderId: 1, receiverId: 2, content: 'Hey Giulia!', timestamp: new Date().toISOString(), messageType: 'TEXT', readAt: new Date().toISOString() },
];

const defaultAuthFetch = async (url) => {
  const u = String(url);
  if (u.includes('/api/messages/conversations')) {
    return { ok: true, json: async () => serverConversations };
  }
  if (u.includes('/api/messages/1/2/read')) {
    return { ok: true, json: async () => ({ marked: 1 }) };
  }
  if (u.includes('/api/messages/1/2')) {
    return { ok: true, json: async () => threadMessages };
  }
  return { ok: false, status: 404, json: async () => ({}) };
};
const authFetch = vi.fn(defaultAuthFetch);

vi.mock('../context/useAuth', () => ({
  useAuth: () => ({ token: 'mock-token', authFetch }),
}));

describe('MessagesPage — inbox', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('userId', '1');
    vi.clearAllMocks();
    authFetch.mockImplementation(defaultAuthFetch);
  });

  it('lists server conversations with preview, unread badge and attachment preview', async () => {
    render(
      <MemoryRouter initialEntries={['/messages']}>
        <MessagesPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Giulia Colombo')).toBeInTheDocument();
    });
    expect(screen.getByText(/Are you bringing your 35mm lens/)).toBeInTheDocument();
    // Unread badge for Giulia (2 unread), none for Matteo.
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('Matteo Ferrari')).toBeInTheDocument();
    expect(screen.getByText(/📷 Photo/)).toBeInTheDocument();
    // Demo data must NOT be shown when the server answers.
    expect(screen.queryByText('Sara Bianchi')).not.toBeInTheDocument();
  });

  it('shows an honest error state (not demo conversations) when the server fails', async () => {
    // Navbar badge check also calls conversations: fail that endpoint
    // persistently for this test instead of a single mock call.
    authFetch.mockImplementation(async (url) => (
      String(url).includes('/api/messages/conversations')
        ? { ok: false, status: 503, json: async () => ({}) }
        : { ok: false, status: 404, json: async () => ({}) }
    ));
    render(
      <MemoryRouter initialEntries={['/messages']}>
        <MessagesPage />
      </MemoryRouter>,
    );
    await waitFor(() => {
      expect(screen.getByText('Couldn’t load messages')).toBeInTheDocument();
    });
    expect(screen.getByText('Retry')).toBeInTheDocument();
  });
});

describe('MessagesPage — thread with read receipts', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('userId', '1');
    vi.clearAllMocks();
    authFetch.mockImplementation(defaultAuthFetch);
  });

  it('shows read ticks on own messages and marks the thread as read on open', async () => {
    // MessagesPage reads the partner id from window.location.search, not
    // from the router, so the test URL must be set explicitly.
    window.history.pushState({}, '', '/messages?with=2');
    render(
      <MemoryRouter initialEntries={['/messages?with=2']}>
        <MessagesPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Hey there!')).toBeInTheDocument();
    });
    expect(screen.getByText('Hey Giulia!')).toBeInTheDocument();
    // Own message was read by the partner -> double tick.
    expect(screen.getByText('✓✓')).toBeInTheDocument();
    // Opening the thread calls the bulk read endpoint.
    await waitFor(() => {
      expect(authFetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/messages/1/2/read'),
        expect.objectContaining({ method: 'POST' }),
      );
    });
  });
});
