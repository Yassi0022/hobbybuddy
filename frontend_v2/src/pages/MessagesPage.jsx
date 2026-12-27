import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { API_BASE_URL, WS_BASE_URL } from '../utils/constants';
import { showToast } from '../utils/toast';
import EmptyState from '../components/ui/EmptyState';
import Navbar from '../components/ui/Navbar';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';

const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB, same limit as the backend
const ALLOWED_ATTACHMENT_TYPES = ['image/', 'application/pdf'];
// Give up on the first WS connect after 10s without onConnect — without a
// timeout a dead socket left "Connecting…" on screen forever.
const WS_CONNECT_TIMEOUT_MS = 10000;

function isAllowedAttachment(file) {
  if (!file || !file.type) return false;
  return ALLOWED_ATTACHMENT_TYPES.some((prefix) => file.type.startsWith(prefix));
}

function formatFileSize(bytes) {
  if (bytes == null) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function attachmentPreview(msg) {
  if (msg.messageType === 'IMAGE') return '📷 Photo';
  if (msg.messageType === 'FILE') return `📎 ${msg.attachmentName || 'File'}`;
  return msg.content || '';
}
/**
 * MessagesPage — inbox + chat view for confirmed matches.
 *
 * Route: /messages            -> inbox (conversation list)
 *        /messages?with=<id>   -> thread with that partner
 *
 * Conversations are loaded via GET /api/messages/conversations.
 * A thread is loaded via REST (GET /api/messages/{user1}/{user2}), then
 * upgraded to WebSocket/STOMP for real-time incoming messages.
 * Sending prefers STOMP publish (/app/chat.send) when the WS connection
 * is active, falling back to REST (POST /api/messages).
 *
 * Both REST and WS enforce a CONFIRMED match server-side; without one the
 * backend returns 403 and the UI shows the unauthorized state.
 */
export default function MessagesPage() {
  const { token, authFetch } = useAuth();
  const navigate = useNavigate();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [unauthorized, setUnauthorized] = useState(false);
  const [buddyId, setBuddyId] = useState(null);
  const [wsConnected, setWsConnected] = useState(false);
  // WebSocket status: 'idle' | 'connecting' | 'connected' | 'failed'.
  // wsConnected used to start false and only flip true in onConnect, with
  // no timeout, failure or retry state — a dead socket left "Connecting…"
  // on screen forever. A connect that doesn't complete within
  // WS_CONNECT_TIMEOUT_MS is treated as failed and offers a retry.
  const [wsStatus, setWsStatus] = useState('idle');
  const [attaching, setAttaching] = useState(false);
  const [suggestion, setSuggestion] = useState(null);
  const wsTimeoutRef = useRef(null);

  // Inbox state
  const [conversations, setConversations] = useState([]);
  const [convLoading, setConvLoading] = useState(true);
  const [convError, setConvError] = useState(null);

  const wsClientRef = useRef(null);
  const messagesEndRef = useRef(null);
  const msgListRef = useRef(null);
  const fileInputRef = useRef(null);
  const buddyIdRef = useRef(null);
  // userId in state for rendering (refs must never be read during render);
  // userIdRef mirrors it for WebSocket callbacks that run outside render.
  const [userId, setUserId] = useState(() => localStorage.getItem('userId'));
  const userIdRef = useRef(userId);

  // ── Scroll helper: only auto-scroll if user is near the bottom ──
  const scrollToBottom = useCallback((force = false) => {
    const el = msgListRef.current;
    if (!el) return;
    if (force || el.scrollHeight - el.scrollTop - el.clientHeight < 120) {
      requestAnimationFrame(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      });
    }
  }, []);

  // ── Mark a whole conversation as read (called when a thread opens) ──
  const markConversationAsRead = useCallback(async (partnerId) => {
    const currentUserId = userIdRef.current;
    if (!currentUserId || !partnerId) return;
    try {
      await authFetch(`${API_BASE_URL}/api/messages/${currentUserId}/${partnerId}/read`, { method: 'POST' });
      // Refresh the inbox badge counts after marking read.
      setConversations((prev) => prev.map((c) => (
        String(c.partnerId) === String(partnerId) ? { ...c, unreadCount: 0 } : c
      )));
    } catch {
      /* read receipts are best-effort — the chat still works without them */
    }
  }, [authFetch]);

  // ── Mark a single incoming message as read (real-time, via WebSocket) ──
  const markMessageAsRead = useCallback(async (messageId) => {
    if (!messageId || String(messageId).startsWith('local-')) return;
    try {
      const res = await authFetch(`${API_BASE_URL}/api/messages/${messageId}/read`, { method: 'POST' });
      if (res.ok) {
        const updated = await res.json();
        setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      }
    } catch {
      /* best-effort */
    }
  }, [authFetch]);

  // ── Load inbox ──
  // The inbox is the union of (a) conversations from
  // GET /api/messages/conversations and (b) confirmed matches with no
  // messages yet. The conversations endpoint only returns people you have
  // already messaged, so a confirmed match with zero messages could never
  // appear. The backend may also include such matches in a `matches`
  // field on the conversations response; otherwise they are merged
  // client-side from the confirmed /api/match-requests list.
  const loadConversations = useCallback(async () => {
    setConvLoading(true);
    setConvError(null);
    // A conversation with no last message cannot have unread messages —
    // normalize defensively so an empty thread never shows a badge.
    const normalize = (list) => (list || []).map((c) => ({
      ...c,
      unreadCount: c.lastMessage ? Number(c.unreadCount || 0) : 0,
    }));
    // Merge message-less confirmed matches into the inbox as entries with
    // no last message ("Start the conversation"); dedupe by partner id and
    // never overwrite a real conversation's preview/unread count.
    const mergeMessageLessMatches = (convs, matches) => {
      const byPartner = new Map(convs.map((c) => [String(c.partnerId), c]));
      (matches || []).forEach((m) => {
        const partnerId = m.partnerId ?? m.buddyId;
        if (partnerId == null || byPartner.has(String(partnerId))) return;
        const entry = {
          partnerId,
          partnerName: m.partnerName ?? m.buddyName ?? 'Buddy',
          partnerArchetype: m.partnerArchetype ?? m.buddyArchetype ?? null,
          partnerCity: m.partnerCity ?? m.buddyCity ?? null,
          lastMessage: null,
          lastMessageAt: null,
          unreadCount: 0,
        };
        byPartner.set(String(partnerId), entry);
      });
      return Array.from(byPartner.values());
    };
    try {
      const res = await authFetch(`${API_BASE_URL}/api/messages/conversations`);
      if (res.ok) {
        const data = await res.json();
        let convs = normalize(data?.conversations ?? data ?? []);
        // Prefer the backend-provided matches list when present…
        const embeddedMatches = data?.matches;
        if (Array.isArray(embeddedMatches)) {
          convs = mergeMessageLessMatches(convs, embeddedMatches);
        } else {
          // …otherwise merge confirmed matches client-side. Best-effort:
          // a failed lookup leaves the inbox as the conversations list.
          try {
            const reqRes = await authFetch(`${API_BASE_URL}/api/match-requests`);
            if (reqRes.ok) {
              const reqData = await reqRes.json();
              const confirmed = (reqData.matchRequests || []).filter(
                (r) => r.status === 'CONFIRMED' || r.status === 'DONE'
              );
              convs = mergeMessageLessMatches(convs, confirmed);
            }
          } catch { /* inbox without message-less matches is still usable */ }
        }
        setConversations(convs);
      } else {
        setConversations([]);
        setConvError('load');
      }
    } catch {
      setConversations([]);
      setConvError('load');
    } finally {
      setConvLoading(false);
    }
  }, [authFetch]);

  // ── WebSocket/STOMP connection for real-time incoming messages ──
  const connectWebSocket = useCallback(() => {
    if (!token) return;
    const wsUserId = userIdRef.current;
    if (!wsUserId) return;
    if (wsClientRef.current?.connected) return;

    // The JWT is delivered as a `?token=` query parameter on the SockJS URL.
    // SockJS transports cannot set custom WebSocket headers, so the WS handshake
    // (WebSocketConfig.determineUser) reads the token from the URL to bind the
    // authenticated Principal to the whole session.
    const wsUrl = WS_BASE_URL
      ? `${WS_BASE_URL}/ws-chat?token=${encodeURIComponent(token)}`
      : `/ws-chat?token=${encodeURIComponent(token)}`;

    // Give up after WS_CONNECT_TIMEOUT_MS without onConnect: without this
    // the header showed "Connecting…" forever on a dead/unreachable socket.
    if (wsTimeoutRef.current) clearTimeout(wsTimeoutRef.current);
    setWsStatus('connecting');
    wsTimeoutRef.current = setTimeout(() => {
      if (!wsClientRef.current?.connected) {
        setWsStatus('failed');
        setWsConnected(false);
        try { wsClientRef.current?.deactivate(); } catch { /* ignore */ }
      }
    }, WS_CONNECT_TIMEOUT_MS);

    try {
      if (wsClientRef.current) {
        try { wsClientRef.current.deactivate(); } catch { /* ignore */ }
        wsClientRef.current = null;
      }

      const client = new Client({
        webSocketFactory: () => new SockJS(wsUrl),
        connectHeaders: { Authorization: `Bearer ${token}` },
        reconnectDelay: 5000,
        heartbeatIncoming: 10000,
        heartbeatOutgoing: 10000,
        onConnect: () => {
          if (wsTimeoutRef.current) { clearTimeout(wsTimeoutRef.current); wsTimeoutRef.current = null; }
          setWsConnected(true);
          setWsStatus('connected');
          client.subscribe(`/topic/chat/${wsUserId}`, (frame) => {
            try {
              const msg = JSON.parse(frame.body);
              setMessages(prev => {
                if (prev.some(m => m.id === msg.id)) return prev;
                const next = [...prev, msg];
                next.sort((a, b) => {
                  const aId = typeof a.id === 'number' ? a.id : 0;
                  const bId = typeof b.id === 'number' ? b.id : 0;
                  return aId - bId;
                });
                return next;
              });
              // Incoming message in the open thread: mark it read right away
              // so the sender sees ✓✓, and clear the inbox badge.
              if (String(msg.senderId) === String(buddyIdRef.current)
                && String(msg.receiverId) === String(wsUserId)) {
                markMessageAsRead(msg.id);
                setConversations((prev) => prev.map((c) => (
                  String(c.partnerId) === String(msg.senderId) ? { ...c, unreadCount: 0 } : c
                )));
              }
            } catch (e) { console.error('[WS] parse error:', e); }
          });
          wsClientRef.current = client;
        },
        onDisconnect: () => {
          setWsConnected(false);
          // The client auto-retries (reconnectDelay), so a drop is
          // "connecting" again, not a terminal failure.
          setWsStatus('connecting');
        },
        onStompError: (e) => { console.error('[WS] STOMP error:', e); setWsConnected(false); setWsStatus('failed'); },
        onWebSocketError: (e) => { console.error('[WS] WebSocket error:', e); setWsConnected(false); setWsStatus('failed'); },
      });
      client.activate();
    } catch (e) {
      console.error('[WS] connect failed:', e);
      if (wsTimeoutRef.current) { clearTimeout(wsTimeoutRef.current); wsTimeoutRef.current = null; }
      setWsConnected(false);
      setWsStatus('failed');
    }
  }, [token, markMessageAsRead]);

  const retryWebSocket = useCallback(() => {
    if (wsClientRef.current) {
      try { wsClientRef.current.deactivate(); } catch { /* ignore */ }
      wsClientRef.current = null;
    }
    connectWebSocket();
  }, [connectWebSocket]);

  // ── Load conversation via REST, then connect WebSocket ──
  const loadConversation = useCallback(async (id) => {
    setBuddyId(id);
    buddyIdRef.current = id;
    setLoading(true);
    setError(null);
    setUnauthorized(false);
    try {
      const currentUserId = userIdRef.current;
      if (!currentUserId) { navigate('/login'); return; }
      const res = await authFetch(`${API_BASE_URL}/api/messages/${currentUserId}/${id}`);
      if (res.ok) {
        const data = await res.json();
        // An empty thread honestly shows "No messages yet. Say hello!" —
        // never a fake pre-written conversation.
        setMessages(data || []);
        // Opening the thread marks the partner's messages as read.
        markConversationAsRead(id);
      } else if (res.status === 403) {
        // No confirmed match: show the locked-chat state, not a fake thread.
        setMessages([]);
        setUnauthorized(true);
      } else {
        setMessages([]);
        setError('Could not load this conversation.');
      }
    } catch {
      setMessages([]);
      setError('Could not load this conversation — check your connection.');
    } finally {
      setLoading(false);
    }
    connectWebSocket();
  }, [authFetch, navigate, connectWebSocket, markConversationAsRead]);

  // ── Auth guard + initial ?with= param ──
  // Initial data loads are deferred a tick (same pattern as Dashboard/Profile)
  // so the effect subscribes/reads external state instead of setting state
  // synchronously in its own body.
  useEffect(() => {
    if (!token) { navigate('/login'); return; }
    const storedId = localStorage.getItem('userId');
    userIdRef.current = storedId;
    // NOTE: userId state is initialised lazily from localStorage at mount,
    // so no setState is needed here.
    const params = new URLSearchParams(window.location.search);
    const withId = params.get('with');
    const timer = setTimeout(() => {
      userIdRef.current = storedId;
      setUserId(storedId);
      loadConversations();
      if (withId) {
        setBuddyId(withId);
        loadConversation(withId);
      } else {
        setLoading(false);
      }
    }, 0);
    return () => {
      clearTimeout(timer);
      if (wsTimeoutRef.current) { clearTimeout(wsTimeoutRef.current); wsTimeoutRef.current = null; }
      if (wsClientRef.current) {
        try { wsClientRef.current.deactivate(); } catch { /* ignore */ }
        wsClientRef.current = null;
      }
    };
  }, [token, navigate, loadConversations, loadConversation]);

  // Batch3: suggested first message (shared hobby). Shown only in an
  // empty thread; tapping fills the input — the user edits and sends.
  // Nothing is ever sent automatically.
  useEffect(() => {
    if (!buddyId || messages.length > 0) return undefined;
    let cancelled = false;
    authFetch(`${API_BASE_URL}/api/messages/suggestion/${buddyId}`)
      .then(async (res) => { if (!cancelled && res.ok) setSuggestion((await res.json()).suggestion || null); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [buddyId, messages.length, authFetch]);

  // ── Scroll when messages change ──
  useEffect(() => {
    if (messages.length > 0) {
      scrollToBottom();
    }
  }, [messages.length, scrollToBottom]);

  const openConversation = (partnerId) => {
    navigate(`/messages?with=${partnerId}`);
    loadConversation(String(partnerId));
  };

  const backToInbox = () => {
    navigate('/messages');
    setBuddyId(null);
    buddyIdRef.current = null;
    setMessages([]);
    setError(null);
    setUnauthorized(false);
    setLoading(false);
    loadConversations();
  };

  // ── Send an attachment (image or PDF, max 5 MB) ──
  // The backend uploads the file to Cloudinary and returns the saved
  // IMAGE/FILE message. The file is validated locally first, then the
  // server validates it again. No file is ever "pretend-uploaded": on
  // 501 (storage not configured) the user is told plainly.
  const handleFileSelect = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !buddyId) return;
    if (!isAllowedAttachment(file)) {
      showToast('Only images and PDF files are allowed', 'error');
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      showToast('File too large — max 5 MB', 'error');
      return;
    }
    const formData = new FormData();
    formData.append('file', file);
    formData.append('receiverId', String(parseInt(buddyId)));
    setAttaching(true);
    try {
      const res = await authFetch(`${API_BASE_URL}/api/messages/attachment`, {
        method: 'POST',
        body: formData,
      });
      if (res.ok) {
        const saved = await res.json();
        setMessages((prev) => [...prev, saved]);
        showToast('Attachment sent!', 'success');
      } else if (res.status === 501) {
        showToast('Attachments aren’t set up yet — photo storage is not configured', 'error');
      } else if (res.status === 403) {
        setUnauthorized(true);
        showToast('You can only message people you’re matched with', 'error');
      } else {
        const data = await res.json().catch(() => ({}));
        showToast(data.error || 'Couldn’t send the file', 'error');
      }
    } catch {
      showToast('Couldn’t send the file — check your connection', 'error');
    } finally {
      setAttaching(false);
    }
  };

  // ── Send message — prefers STOMP when connected, falls back to REST ──
  const handleSend = async () => {
    if (!input.trim() || !buddyId) return;
    const content = input.trim();
    setInput('');
    const receiverId = parseInt(buddyId);
    const senderId = parseInt(userIdRef.current);

    if (wsConnected && wsClientRef.current?.connected) {
      try {
        wsClientRef.current.publish({
          destination: '/app/chat.send',
          body: JSON.stringify({ receiverId, content }),
        });
        setMessages(prev => [...prev, {
          id: 'local-' + Date.now(),
          senderId,
          receiverId,
          content,
          timestamp: new Date().toISOString(),
        }]);
        showToast('Message sent!', 'success');
        return;
      } catch (e) {
        console.error('[WS] publish failed, falling back to REST:', e);
      }
    }

    try {
      const res = await authFetch(`${API_BASE_URL}/api/messages`, {
        method: 'POST',
        body: JSON.stringify({ receiverId, content }),
      });
      if (res.ok) {
        const saved = await res.json();
        setMessages(prev => [...prev, saved]);
        showToast('Message sent!', 'success');
      } else if (res.status === 403) {
        setUnauthorized(true);
        showToast('You can only message people you’re matched with', 'error');
      } else {
        // Honest failure: never append a fake local message and toast
        // success when the server rejected the send.
        const data = await res.json().catch(() => ({}));
        showToast(data.error || 'Couldn’t send the message', 'error');
      }
    } catch {
      showToast('Couldn’t send the message — check your connection', 'error');
    }
  };

  if (!token) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100dvh' }}>
        <div className="spinner-border"></div>
      </div>
    );
  }

  const hasMessages = messages && messages.length > 0;

  return (
    <>
      <div className="bg-mesh">
        <div className="orb orb-1"></div>
        <div className="orb orb-2"></div>
        <div className="orb orb-3"></div>
      </div>

      <Navbar />

      <div style={{
        maxWidth: 680, margin: '0 auto', padding: '72px 16px 24px',
        display: 'flex', flexDirection: 'column', minHeight: 'calc(100dvh - 72px)',
      }}>

        {/* ══════════ INBOX (no ?with) ══════════ */}
        {!buddyId ? (
          <>
            <h1 style={{ margin: '0 0 4px', fontSize: '1.3rem', fontWeight: 800, letterSpacing: '-0.02em' }}>
              Messages
            </h1>
            <p style={{ margin: '0 0 12px', fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
              Say hello to your people — chats live here.
            </p>

            {convLoading ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '40px' }}>
                <div className="spinner-border"></div>
              </div>
            ) : convError ? (
              <EmptyState icon="⚠️" title="Couldn’t load messages" body="Please try again in a moment." action={{ label: 'Retry', onClick: loadConversations }} />
            ) : conversations.length === 0 ? (
              <div className="hb-empty">
                <strong>Quiet in here — for now</strong>
                Connect with someone in Discover, or check your matches — chats start there.
                <div className="hb-prompt-chips" style={{ justifyContent: 'center' }}>
                  <button type="button" className="hb-prompt-chip" onClick={() => navigate('/discover')}>Discover people</button>
                  <button type="button" className="hb-prompt-chip" onClick={() => navigate('/matches')}>Your matches</button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {conversations.map(conv => {
                  const last = conv.lastMessage;
                  const preview = last ? attachmentPreview(last) : '';
                  const time = last?.timestamp
                    ? new Date(last.timestamp).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
                    : '';
                  const isMe = last && String(last.senderId) === String(userId);
                  const unread = Number(conv.unreadCount || 0);
                  return (
                    <button
                      key={conv.partnerId}
                      onClick={() => openConversation(conv.partnerId)}
                      className="card"
                      aria-label={`Open conversation with ${conv.partnerName}`}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left',
                        padding: 14, background: 'var(--color-surface)', border: '1px solid var(--color-border)',
                        borderRadius: 14, cursor: 'pointer',
                      }}
                    >
                      <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'var(--color-accent-warm)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1rem', fontWeight: 800, flexShrink: 0 }}>
                        {conv.partnerName?.[0]?.toUpperCase() || '?'}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                          <span style={{ fontWeight: 700, fontSize: '0.92rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {conv.partnerName}
                            {unread > 0 && (
                              <span style={{
                                display: 'inline-block', marginLeft: 6, minWidth: 18, height: 18, lineHeight: '18px',
                                textAlign: 'center', borderRadius: 9, padding: '0 5px',
                                background: 'var(--color-accent-warm)', color: '#fff',
                                fontSize: '0.68rem', fontWeight: 800, verticalAlign: 'middle',
                              }}>
                                {unread}
                              </span>
                            )}
                          </span>
                          <span style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)', flexShrink: 0 }}>{time}</span>
                        </div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {preview ? `${isMe ? 'You: ' : ''}${preview}` : 'Start the conversation'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          /* ══════════ THREAD (?with) ══════════ */
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <button onClick={backToInbox} className="btn-secondary" aria-label="Back to messages" style={{ padding: '6px 12px', fontSize: '0.8rem' }}>
                <i className="fas fa-arrow-left"></i>
              </button>
              <h1 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, letterSpacing: '-0.02em', flex: 1 }}>
                Conversation with {conversations.find(c => String(c.partnerId) === String(buddyId))?.partnerName || 'Buddy'}
              </h1>
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.72rem', fontWeight: 600,
                color: wsConnected ? '#16a34a' : wsStatus === 'failed' ? '#dc2626' : 'var(--color-text-muted)',
              }}>
                <span style={{
                  width: 7, height: 7, borderRadius: '50%',
                  background: wsConnected ? '#16a34a' : wsStatus === 'failed' ? '#dc2626' : '#d97706',
                  boxShadow: wsConnected ? '0 0 6px rgba(22,163,74,0.4)' : 'none', flexShrink: 0,
                }}></span>
                {wsConnected ? 'Connected' : wsStatus === 'failed' ? 'Live updates unavailable' : 'Connecting…'}
              </span>
              {wsStatus === 'failed' && !wsConnected && (
                <button
                  onClick={retryWebSocket}
                  className="btn-secondary"
                  style={{ padding: '4px 10px', fontSize: '0.72rem' }}
                  title="Reconnect live updates (sending still works over REST)"
                >
                  Retry
                </button>
              )}
            </div>

            {unauthorized ? (
              <EmptyState
                icon="🔒"
                title="Can’t open this chat"
                body="You can only message people you’re matched with. Accept their request from Matches to start chatting."
                action={{ label: 'Go to Matches', href: '/matches' }}
              />
            ) : loading ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '40px' }}>
                <div className="spinner-border"></div>
              </div>
            ) : error ? (
              <div style={{ color: 'var(--color-accent-warm)', fontSize: '0.85rem', textAlign: 'center', padding: 24 }}>
                {error}
              </div>
            ) : (
              <>
                <div
                  ref={msgListRef}
                  style={{
                    background: 'var(--color-surface)', border: '1px solid var(--color-border)',
                    borderRadius: 16, padding: '14px 14px 10px', flex: 1, minHeight: 200,
                    overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 12,
                  }}
                >
                  {hasMessages ? (
                    <>
                      {messages.map(msg => {
                        const isMe = String(msg.senderId) === String(userId);
                        return (
                          <div key={msg.id} style={{ display: 'flex', flexDirection: 'column', alignItems: isMe ? 'flex-end' : 'flex-start' }}>
                            <div style={{
                              fontSize: '0.7rem', color: 'var(--color-text-muted)', marginBottom: 2, padding: '0 4px',
                            }}>
                              {isMe ? 'You' : (msg.senderName || conversations.find(c => String(c.partnerId) === String(buddyId))?.partnerName || 'Buddy')}
                            </div>
                            <div style={{
                              maxWidth: '75%', padding: '10px 14px',
                              borderRadius: isMe ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                              background: isMe ? 'var(--color-accent-warm)' : '#f1f5f9',
                              color: isMe ? '#fff' : 'var(--color-text-main)',
                              fontSize: '0.88rem', lineHeight: 1.5, wordBreak: 'break-word',
                              boxShadow: isMe ? '0 2px 8px rgba(194,65,12,0.15)' : 'none',
                            }}>
                              {msg.messageType === 'IMAGE' && msg.attachmentUrl ? (
                                <a href={msg.attachmentUrl} target="_blank" rel="noopener noreferrer">
                                  <img
                                    src={msg.attachmentUrl}
                                    alt={msg.attachmentName || 'Shared photo'}
                                    style={{ maxWidth: '100%', borderRadius: 10, display: 'block' }}
                                  />
                                </a>
                              ) : msg.messageType === 'FILE' && msg.attachmentUrl ? (
                                <a href={msg.attachmentUrl} target="_blank" rel="noopener noreferrer" download={msg.attachmentName || true} style={{ color: 'inherit', textDecoration: 'underline' }}>
                                  📎 {msg.attachmentName || 'File'}
                                  {msg.attachmentSize ? ` (${formatFileSize(msg.attachmentSize)})` : ''}
                                </a>
                              ) : (
                                msg.content
                              )}
                            </div>
                            <div style={{ fontSize: '0.65rem', color: 'var(--color-text-muted)', marginTop: 2, padding: '0 4px' }}>
                              {msg.timestamp
                                ? (!isNaN(new Date(msg.timestamp).getTime())
                                    ? new Date(msg.timestamp).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
                                    : msg.timestamp)
                                : ''}
                              {/* Read receipts: ✓ = sent, ✓✓ = read (with read time on hover) */}
                              {isMe && (
                                <span
                                  title={msg.readAt ? `Read ${new Date(msg.readAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}` : 'Sent — not read yet'}
                                  style={{ marginLeft: 6, color: msg.readAt ? '#2563eb' : 'var(--color-text-muted)', fontWeight: 700 }}
                                >
                                  {msg.readAt ? '✓✓' : '✓'}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      <div ref={messagesEndRef} />
                    </>
                  ) : (
                    <div style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>
                      <div style={{ fontSize: '2rem', marginBottom: 8 }}>🌱</div>
                      <p style={{ margin: 0 }}>No messages yet. Say hello!</p>
                      {suggestion && (
                        <button type="button" onClick={() => setInput(suggestion)}
                          style={{ marginTop: 14, maxWidth: 420, background: '#fff1e6', border: '1px solid #fed7aa', borderRadius: 16, padding: '12px 16px', cursor: 'pointer', textAlign: 'left', lineHeight: 1.5 }}>
                          <strong>Primo messaggio suggerito</strong> (tocca per usarlo, poi invii tu):
                          <div style={{ marginTop: 6 }}>{suggestion}</div>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 8, background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 14, padding: '10px' }}>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={handleFileSelect}
                    aria-label="Attach an image or PDF"
                    style={{ display: 'none' }}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={attaching}
                    aria-label="Attach an image or PDF (max 5 MB)"
                    title="Attach an image or PDF (max 5 MB)"
                    style={{ background: 'transparent', border: 'none', cursor: attaching ? 'wait' : 'pointer', fontSize: '1.05rem', padding: '4px 6px', opacity: attaching ? 0.5 : 1 }}
                  >
                    {attaching ? '⏳' : '📎'}
                  </button>
                  <input
                    type="text"
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') handleSend(); }}
                    placeholder="Type a message…"
                    style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', color: 'var(--color-text-main)', fontSize: '16px', padding: '4px 8px' }}
                  />
                  <button className="btn-primary" onClick={handleSend} disabled={!input.trim()} style={{ padding: '8px 18px', fontSize: '0.82rem' }}>
                    <i className="fas fa-paper-plane"></i> Send
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </>
  );
}
