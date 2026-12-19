import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { API_BASE_URL } from '../utils/constants';
import { showToast } from '../utils/toast';
import Skeleton from '../Skeleton';
import EmptyState from '../components/ui/EmptyState';
import Navbar from '../components/ui/Navbar';
import { copyInviteLink } from '../utils/share';
import WeeklyStreak from '../components/WeeklyStreak';
import styles from '../styles/dashboard.module.css';

/**
 * Dashboard — home base: welcome, top matches, community feed.
 *
 * Discover and Events live on their own dedicated pages.
 * This page keeps things glanceable and action-oriented.
 */
export default function Dashboard() {
  const { token, authFetch } = useAuth();
  const navigate = useNavigate();
  const [confirmedMatches, setConfirmedMatches] = useState([]);
  const [posts, setPosts] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [feedLoading, setFeedLoading] = useState(true);
  const [feedLoadingMore, setFeedLoadingMore] = useState(false);
  const [feedError, setFeedError] = useState(false);
  const [openCommentsId, setOpenCommentsId] = useState(null);
  const [comments, setComments] = useState({}); // postId -> { items, loading, error, posting, postError }
  const [likingIds, setLikingIds] = useState(() => new Set());
  const [userName, setUserName] = useState('');
  const [userArchetype, setUserArchetype] = useState('');
  const [people, setPeople] = useState([]);
  const [composerText, setComposerText] = useState('');
  // Onboarding banner: shown until the user completes or skips the 3-step
  // onboarding (/welcome-tour). Never blocks existing users.
  const [showOnboarding, setShowOnboarding] = useState(
    () => localStorage.getItem('hb_onboarding_done') !== '1'
  );

  const dismissOnboarding = () => {
    localStorage.setItem('hb_onboarding_done', '1');
    setShowOnboarding(false);
  };
  const postContentRef = useRef(null);
  const PAGE_SIZE = 10;

  const fetchCurrentUser = useCallback(async () => {
    try {
      const userId = localStorage.getItem('userId');
      const res = await authFetch(`${API_BASE_URL}/api/users/${userId}`);
      if (res.ok) {
        const data = await res.json();
        setUserName(data.name || 'Buddy');
        setUserArchetype(data.archetype || '');
      } else {
        // Never invent an identity: fall back to the stored name only.
        setUserName(localStorage.getItem('userName') || 'Buddy');
        setUserArchetype('');
      }
    } catch {
      setUserName(localStorage.getItem('userName') || 'Buddy');
      setUserArchetype('');
    }
  }, [authFetch]);

  const loadFeed = useCallback(async () => {
    setFeedLoading(true);
    setFeedError(false);
    try {
      const res = await authFetch(`${API_BASE_URL}/api/posts?limit=${PAGE_SIZE}&offset=0`);
      if (!res.ok) throw new Error();
      const data = await res.json();
      setPosts(data.posts || []);
      setHasMore(data.hasMore || false);
    } catch {
      // Honest error state (with retry) instead of invented sample posts.
      setPosts([]);
      setFeedError(true);
    } finally {
      setFeedLoading(false);
    }
  }, [authFetch]);

  const loadMorePosts = async () => {
    setFeedLoadingMore(true);
    try {
      const res = await authFetch(`${API_BASE_URL}/api/posts?limit=${PAGE_SIZE}&offset=${posts.length}`);
      if (!res.ok) throw new Error();
      const data = await res.json();
      setPosts(prev => [...prev, ...(data.posts || [])]);
      setHasMore(data.hasMore || false);
    } catch (err) {
      console.error('Failed to load more posts:', err);
      showToast('Could not load more posts', 'error');
    } finally {
      setFeedLoadingMore(false);
    }
  };

  // Tracks confirmed matches across refetches so a newly confirmed match
  // can trigger a visible toast (first load never toasts).
  const prevMatchCountRef = useRef(null);

  /** Fetch confirmed matches for the "Your matches" section */
  const fetchConfirmedMatches = useCallback(async () => {
    let confirmed = [];
    try {
      const res = await authFetch(`${API_BASE_URL}/api/match-requests`);
      if (res.ok) {
        const data = await res.json();
        confirmed = (data.matchRequests || []).filter(m => m.status === 'CONFIRMED');
      }
    } catch {
      confirmed = [];
    }
    // No demo fallback: an empty list honestly renders "No confirmed
    // matches yet". Sample matches used to be shown here with ids that
    // collide with real accounts.
    const next = confirmed;
    const prev = prevMatchCountRef.current;
    if (prev !== null && next.length > prev) {
      const fresh = next[next.length - 1];
      showToast(`🎉 New match confirmed${fresh?.buddyName ? ` with ${fresh.buddyName}` : ''}! Say hello 👋`, 'success');
    }
    prevMatchCountRef.current = next.length;
    setConfirmedMatches(next);
  }, [authFetch]);

  useEffect(() => {
    if (!token) { navigate('/login'); return; }
    const timer = setTimeout(() => {
      fetchCurrentUser();
      loadFeed();
      fetchConfirmedMatches();
      authFetch(`${API_BASE_URL}/api/discover?limit=8`)
        .then(r => (r.ok ? r.json() : null))
        .then(d => setPeople(d?.people || []))
        .catch(() => setPeople([]));
    }, 0);
    return () => clearTimeout(timer);
  }, [token, navigate, fetchCurrentUser, loadFeed, fetchConfirmedMatches, authFetch]);

  const handlePublishPost = async () => {
    const content = (composerText || postContentRef.current?.value || '').trim();
    if (!content) { showToast('Write something first!', 'error'); return; }
    try {
      const res = await authFetch(`${API_BASE_URL}/api/posts`, {
        method: 'POST',
        body: JSON.stringify({ content }),
      });
      if (res.ok) {
        const newPost = await res.json();
        if (postContentRef.current) postContentRef.current.value = '';
        setComposerText('');
        setPosts(prev => [newPost, ...prev]);
        showToast('Post published!', 'success');
      } else {
        showToast('Failed to publish', 'error');
      }
    } catch {
      showToast('Failed to publish', 'error');
    }
  };

  const toggleLike = async (post) => {
    setLikingIds(prev => new Set(prev).add(post.id));
    try {
      const res = await authFetch(`${API_BASE_URL}/api/posts/${post.id}/like`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setPosts(prev => prev.map(p =>
          p.id === post.id ? { ...p, likesCount: data.likesCount, viewerHasLiked: data.viewerHasLiked } : p));
      } else {
        showToast('Could not update like', 'error');
      }
    } catch {
      showToast('Could not update like', 'error');
    } finally {
      setLikingIds(prev => {
        const next = new Set(prev);
        next.delete(post.id);
        return next;
      });
    }
  };

  const toggleComments = (post) => {
    if (openCommentsId === post.id) {
      setOpenCommentsId(null);
      return;
    }
    setOpenCommentsId(post.id);
    if (!comments[post.id]) loadComments(post.id);
  };

  const loadComments = async (postId) => {
    setComments(prev => ({
      ...prev,
      [postId]: { items: [], loading: true, error: false, posting: false, postError: null },
    }));
    try {
      const res = await authFetch(`${API_BASE_URL}/api/posts/${postId}/comments`);
      if (!res.ok) throw new Error();
      const items = await res.json();
      setComments(prev => ({
        ...prev,
        [postId]: { items, loading: false, error: false, posting: false, postError: null },
      }));
    } catch (err) {
      console.error('Failed to load comments:', err);
      setComments(prev => ({
        ...prev,
        [postId]: { ...(prev[postId] || { items: [] }), loading: false, error: true },
      }));
    }
  };

  const submitComment = async (postId, text) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setComments(prev => ({
      ...prev,
      [postId]: { ...(prev[postId] || { items: [] }), posting: true, postError: null },
    }));
    try {
      const res = await authFetch(`${API_BASE_URL}/api/posts/${postId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ content: trimmed }),
      });
      if (res.ok) {
        const c = await res.json();
        setComments(prev => {
          const cur = prev[postId] || { items: [] };
          return { ...prev, [postId]: { ...cur, items: [...cur.items, c], posting: false, postError: null } };
        });
        setPosts(prev => prev.map(p =>
          p.id === postId ? { ...p, commentsCount: (p.commentsCount || 0) + 1 } : p));
      } else {
        throw new Error();
      }
    } catch {
      setComments(prev => ({
        ...prev,
        [postId]: { ...(prev[postId] || { items: [] }), posting: false, postError: 'Failed to post comment' },
      }));
    }
  };

  if (feedLoading) {
    return (
      <>
        <div className="bg-mesh"><div className="orb orb-1"></div><div className="orb orb-2"></div><div className="orb orb-3"></div></div>
        <Navbar />
        <div className={styles.loadingContainer}>
          <Skeleton width="240px" height="1.5rem" />
        </div>
      </>
    );
  }

  return (
    <>
      <div className="bg-mesh">
        <div className="orb orb-1"></div>
        <div className="orb orb-2"></div>
        <div className="orb orb-3"></div>
      </div>

      <Navbar />

      <div className={styles.dashboardContainer}>

        {/* ── Welcome (compact) ─────────────────── */}
        <div className={styles.welcomeSection}>
          <p className="hb-eyebrow">Your people are here</p>
          <h1 className={styles.welcomeTitle}>Hey {userName}</h1>
          {userArchetype ? (
            <p className={styles.welcomeArchetype}>You're a <strong>{userArchetype}</strong> — here's who's around.</p>
          ) : (
            <p className={styles.welcomeArchetype}>Meet people who share your hobbies and your energy.</p>
          )}
        </div>

        {/* ── People rail: faces first ─────────── */}
        <div className="hb-section-head">
          <h2>People near you</h2>
          <Link to="/discover" className="hb-section-link">See all →</Link>
        </div>
        {people.length > 0 ? (
          <div className="hb-rail" aria-label="People near you">
            {people.map(person => {
              let photo='';
              try { const arr=JSON.parse(person.photosJson||'[]'); photo=arr.find(x=>typeof x==='string'&&x.trim())||''; } catch { photo=''; }
              const why = person.matchLabel || (person.sameCity && person.city ? `Both in ${person.city}` : person.archetype || '');
              return (
                <Link key={person.id} to={`/profile/${person.id}`} className="hb-rail-card">
                  <div className="hb-rail-avatar" aria-hidden="true">
                    {photo ? <img src={photo} alt="" /> : (person.name?.[0]?.toUpperCase() || '?')}
                  </div>
                  <div className="hb-rail-name">{person.name}</div>
                  <div className="hb-rail-meta">{[person.archetype, person.city].filter(Boolean).join(' · ')}</div>
                  {why && <span className="hb-rail-why">{why}</span>}
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="hb-empty">
            <strong>Your people are one tap away</strong>
            Add your city and hobbies, then browse who's nearby.
            <div style={{ marginTop: 14 }}>
              <Link to="/discover" className="hb-post-btn" style={{ textDecoration: 'none', display: 'inline-block' }}>Discover people</Link>
            </div>
          </div>
        )}

{/* ── Feed ─────────────────────────────── */}
        <div className={styles.feedSection}>
          <div className="hb-section-head">
            <h2>What's happening</h2>
            <Link to="/events" className="hb-section-link">Events →</Link>
          </div>

          {/* Post composer */}
          <div className="hb-composer">
            <div className="hb-composer-row">
              <div className="hb-composer-avatar" aria-hidden="true">{userName?.[0]?.toUpperCase() || '?'}</div>
              <label htmlFor="post-composer" className="sr-only">Write a post</label>
              <textarea
                id="post-composer"
                ref={postContentRef}
                value={composerText}
                onChange={e => setComposerText(e.target.value)}
                placeholder={`Share something, ${userName || 'buddy'}…`}
                rows={2}
                aria-label="Write a post"
              />
            </div>
            <div className="hb-prompt-chips" aria-label="Post ideas">
              {['Looking for a hiking buddy this Saturday', 'Share a small win from your week', 'Anyone up for coffee and a walk?'].map(prompt => (
                <button key={prompt} type="button" className="hb-prompt-chip" onClick={() => setComposerText(prompt)}>
                  {prompt}
                </button>
              ))}
            </div>
            <div className="hb-composer-foot">
              <button className="hb-post-btn" onClick={handlePublishPost}>
                <i className="fas fa-paper-plane"></i> Post
              </button>
            </div>
          </div>

{/* Posts */}
          {feedError ? (
            <div className={styles.feedError}>
              <p>We couldn't load the community feed.</p>
              <button className={styles.loadMoreBtn} onClick={loadFeed}>Try again</button>
            </div>
          ) : posts.length === 0 ? (
            <div className="hb-empty">
              <strong>Quiet here — for now</strong>
              Start it: ask for a buddy for your next plan, or share a small win.
              <div className="hb-prompt-chips" style={{ justifyContent: 'center' }}>
                <button type="button" className="hb-prompt-chip" onClick={() => setComposerText('Looking for a buddy this weekend — who is in?')}>Find a weekend buddy</button>
                <Link to="/events" className="hb-prompt-chip" style={{ textDecoration: 'none' }}>Browse events</Link>
              </div>
            </div>
          ) : (
            posts.map(post => (
              <div key={post.id} className={`card ${styles.postCard}`}>
                {post.author?.name && (
                  <div className={styles.postAuthorRow}>
                    <div className={styles.postAuthorAvatar} aria-hidden="true">
                      {post.author.name[0]?.toUpperCase()}
                    </div>
                    <span className={styles.postAuthorName}>{post.author.name}</span>
                    {post.author.archetype && (
                      <span className={styles.postAuthorTag}>{post.author.archetype}</span>
                    )}
                  </div>
                )}

                <p className={styles.postContent}>{post.content}</p>

                <div className={styles.postActionsRow}>
                  <span className={styles.postDate}>
                    {new Date(post.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </span>

                  <div className={styles.postActions}>
                    <button
                      type="button"
                      className={`${styles.actionBtn} ${post.viewerHasLiked ? styles.actionBtnActive : ''}`}
                      onClick={() => toggleLike(post)}
                      disabled={likingIds.has(post.id)}
                      aria-pressed={post.viewerHasLiked}
                      aria-label={post.viewerHasLiked ? 'Unlike this post' : 'Like this post'}
                    >
                      <i className={`${post.viewerHasLiked ? 'fas' : 'far'} fa-heart`} aria-hidden="true" />
                      <span>{post.likesCount || 0}</span>
                    </button>

                    <button
                      type="button"
                      className={styles.actionBtn}
                      onClick={() => toggleComments(post)}
                      aria-expanded={openCommentsId === post.id}
                    >
                      <i className="far fa-comment" aria-hidden="true" />
                      <span>{post.commentsCount || 0}</span>
                    </button>
                  </div>
                </div>

                {openCommentsId === post.id && (
                  <CommentSection
                    state={comments[post.id]}
                    onRetry={() => loadComments(post.id)}
                    onSubmit={(text) => submitComment(post.id, text)}
                  />
                )}
              </div>
            ))
          )}

          {hasMore && !feedError && (
            <div className={styles.loadMoreWrap}>
              <button
                className={styles.loadMoreBtn}
                onClick={loadMorePosts}
                disabled={feedLoadingMore}
              >
                {feedLoadingMore ? 'Loading…' : 'Load more'}
              </button>
            </div>
          )}
        </div>

        {/* ── Matches strip ────────────────────── */}
        {confirmedMatches.length > 0 && (
          <>
            <div className="hb-section-head">
              <h2>Your matches</h2>
              <Link to="/matches" className="hb-section-link">View all →</Link>
            </div>
            <div className={styles.matchesStrip}>
              {confirmedMatches.map(m => (
                <Link key={m.id} to={`/messages?with=${m.buddyId}`} className={styles.matchCard} aria-label={`Chat with ${m.buddyName}, ${m.buddyArchetype}`}>
                  <div className={styles.matchAvatar} aria-hidden="true">{m.buddyName?.[0]?.toUpperCase() || '?'}</div>
                  <h4 className={styles.matchName}>{m.buddyName}</h4>
                  <p className={styles.matchArchetype}>{m.buddyArchetype}</p>
                  <span className={styles.matchBadge}>Chat now</span>
                </Link>
              ))}
            </div>
          </>
        )}

        {/* ── Setup, collapsed below the social content ── */}
        <details className="hb-setup">
          <summary>
            <span>Finish setting up</span>
            <i className="fas fa-chevron-down" aria-hidden="true"></i>
          </summary>
          <div className="hb-setup-body">
            {!userArchetype && (
              <p style={{ margin: 0 }}>Take the personality quiz so we can introduce you to people who click. <Link to="/quiz">Start quiz →</Link></p>
            )}
            {showOnboarding && (
              <p style={{ margin: 0 }}>
                Three quick steps: profile, hobbies, first matches. <Link to="/welcome-tour">Start the tour →</Link>{' '}
                <button type="button" onClick={dismissOnboarding} style={{ background: 'none', border: 'none', color: 'var(--hb-muted)', fontWeight: 700, cursor: 'pointer', padding: 0 }}>Skip</button>
              </p>
            )}
            <WeeklyStreak />
            <p style={{ margin: 0 }}>
              Curious about your friends' vibes?{' '}
              <button
                type="button"
                style={{ background: 'none', border: 'none', color: 'var(--hb-warm)', fontWeight: 800, cursor: 'pointer', padding: 0 }}
                onClick={async () => {
                  try { await copyInviteLink(); showToast('Invite link copied!', 'success'); }
                  catch { showToast('Failed to copy link', 'error'); }
                }}
              >Copy the quiz invite link</button>
              {' '}or <Link to="/invite">track invites →</Link>
            </p>
          </div>
        </details>
      </div>
    </>
  );
}

/** Comments drawer for a single post: list + composer, with loading/error states. */
function CommentSection({ state, onRetry, onSubmit }) {
  const [text, setText] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!text.trim() || state?.posting) return;
    onSubmit(text);
    setText('');
  };

  return (
    <div className={styles.commentSection}>
      {state?.loading ? (
        <div className={styles.commentLoading}><div className={styles.loadingSpinner} /></div>
      ) : state?.error ? (
        <div className={styles.commentError}>
          <p>Couldn't load comments.</p>
          <button className={styles.commentRetry} onClick={onRetry}>Try again</button>
        </div>
      ) : (
        <>
          {state?.items?.length > 0 ? (
            <ul className={styles.commentList}>
              {state.items.map(c => (
                <li key={c.id} className={styles.commentItem}>
                  <div className={styles.commentAvatar} aria-hidden="true">
                    {c.authorName?.[0]?.toUpperCase() || '?'}
                  </div>
                  <div className={styles.commentBody}>
                    <div className={styles.commentMeta}>
                      <span className={styles.commentAuthor}>{c.authorName}</span>
                      {c.authorArchetype && (
                        <span className={styles.commentTag}>{c.authorArchetype}</span>
                      )}
                    </div>
                    <p className={styles.commentText}>{c.content}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.commentEmpty}>No comments yet — start the conversation.</p>
          )}

          <form className={styles.commentComposer} onSubmit={handleSubmit}>
            <input
              className={styles.commentInput}
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Write a comment…"
              aria-label="Write a comment"
              disabled={state?.posting}
            />
            <button
              type="submit"
              className={styles.commentSubmit}
              disabled={!text.trim() || state?.posting}
            >
              {state?.posting ? 'Posting…' : 'Send'}
            </button>
          </form>
          {state?.postError && <p className={styles.commentPostError}>{state.postError}</p>}
        </>
      )}
    </div>
  );
}
