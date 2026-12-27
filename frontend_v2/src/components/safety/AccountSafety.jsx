import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';
import { API_BASE_URL } from '../../utils/constants';
import { showToast } from '../../utils/toast';

/**
 * Privacy & safety section on your own profile: blocked people,
 * download my data (JSON), delete my account (password + typed DELETE).
 */
export default function AccountSafety() {
  const { authFetch, logout } = useAuth();
  const navigate = useNavigate();
  const [blocks, setBlocks] = useState([]);
  const [busy, setBusy] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');

  const loadBlocks = useCallback(async () => {
    try {
      const res = await authFetch(`${API_BASE_URL}/api/safety/blocks`);
      if (res.ok) {
        const data = await res.json();
        setBlocks(data.blocks || []);
      }
    } catch {
      // section still works for export/delete
    }
  }, [authFetch]);

  useEffect(() => {
    const timer = setTimeout(() => loadBlocks(), 0);
    return () => clearTimeout(timer);
  }, [loadBlocks]);

  const unblock = async (userId) => {
    setBusy(true);
    try {
      const res = await authFetch(`${API_BASE_URL}/api/safety/block/${userId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('unblock failed');
      setBlocks((prev) => prev.filter((b) => b.userId !== userId));
      showToast('Unblocked', 'success');
    } catch {
      showToast('Could not unblock — please try again', 'error');
    } finally {
      setBusy(false);
    }
  };

  const exportData = async () => {
    setBusy(true);
    try {
      const res = await authFetch(`${API_BASE_URL}/api/safety/me/export`);
      if (!res.ok) throw new Error('export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'hobbybuddy-my-data.json';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Your data download has started', 'success');
    } catch {
      showToast('Could not export your data — please try again', 'error');
    } finally {
      setBusy(false);
    }
  };

  const deleteAccount = async () => {
    setBusy(true);
    try {
      const res = await authFetch(`${API_BASE_URL}/api/safety/me`, {
        method: 'DELETE',
        body: JSON.stringify({ password, confirmation }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Could not delete your account', 'error');
        return;
      }
      showToast('Your account has been deleted', 'success');
      logout();
      navigate('/');
    } catch {
      showToast('Could not delete your account — please try again', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-card" style={{ marginTop: 24, marginBottom: 40 }}>
      <h3 style={{ marginBottom: 8, fontSize: '1.1rem' }}>
        <i className="fas fa-shield-halved" style={{ color: 'var(--color-accent-warm)', marginRight: 10 }}></i>
        Privacy &amp; safety
      </h3>

      <p style={{ fontSize: '0.88rem', fontWeight: 700, marginBottom: 6 }}>Blocked people</p>
      {blocks.length === 0 ? (
        <p style={{ fontSize: '0.88rem', color: 'var(--color-text-muted)', marginBottom: 16 }}>
          You have not blocked anyone. You can block or report someone from their profile.
        </p>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 16px' }}>
          {blocks.map((b) => (
            <li key={b.userId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--color-border)' }}>
              <span>{b.name || `User ${b.userId}`}</span>
              <button type="button" className="btn-secondary" disabled={busy}
                onClick={() => unblock(b.userId)} style={{ padding: '6px 14px', fontSize: '0.82rem' }}>
                Unblock
              </button>
            </li>
          ))}
        </ul>
      )}

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button type="button" className="btn-secondary" disabled={busy} onClick={exportData}>
          <i className="fas fa-download" style={{ marginRight: 6 }}></i>
          Download my data (JSON)
        </button>
        <button type="button" className="btn-secondary" disabled={busy}
          onClick={() => setShowDelete((v) => !v)}
          style={{ color: '#b91c1c', borderColor: '#fecaca' }}>
          <i className="fas fa-trash" style={{ marginRight: 6 }}></i>
          Delete my account
        </button>
      </div>

      {showDelete && (
        <div style={{ marginTop: 16, padding: 16, border: '1px solid #fecaca', borderRadius: 12, background: '#fef2f2' }}>
          <p style={{ fontSize: '0.9rem', marginBottom: 12 }}>
            This permanently deletes your profile, matches, messages, posts and events.
            It cannot be undone. Consider downloading your data first.
          </p>
          <div className="form-group">
            <label htmlFor="delete-password">Your password</label>
            <input id="delete-password" type="password" autoComplete="current-password"
              value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div className="form-group">
            <label htmlFor="delete-confirmation">Type DELETE to confirm</label>
            <input id="delete-confirmation" type="text" autoComplete="off"
              value={confirmation} onChange={(e) => setConfirmation(e.target.value)} />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" disabled={busy || !password || confirmation !== 'DELETE'}
              onClick={deleteAccount}
              style={{
                padding: '10px 18px', borderRadius: 10, border: 'none', fontWeight: 700,
                background: '#b91c1c', color: '#fff',
                opacity: busy || !password || confirmation !== 'DELETE' ? 0.5 : 1,
                cursor: busy || !password || confirmation !== 'DELETE' ? 'not-allowed' : 'pointer',
              }}>
              Permanently delete my account
            </button>
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => setShowDelete(false)}>
              Keep my account
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
