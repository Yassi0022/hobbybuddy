import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';
import { API_BASE_URL } from '../../utils/constants';
import { showToast } from '../../utils/toast';

const REASONS = [
  ['harassment', 'Harassment or bullying'],
  ['unsafe_behaviour', 'Unsafe behaviour'],
  ['fake_profile', 'Fake profile'],
  ['spam', 'Spam or scam'],
  ['other', 'Something else'],
];

/**
 * Block / report actions for another person's profile.
 * Blocking hides you from each other everywhere (Discover, matches,
 * messages). Reporting saves a moderation report; it does not notify them.
 */
export default function SafetyActions({ userId, userName, blockedByMe, onBlockedChange }) {
  const { authFetch } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [reason, setReason] = useState('harassment');
  const [details, setDetails] = useState('');

  const toggleBlock = async () => {
    if (!blockedByMe && !window.confirm(
      `Block ${userName || 'this person'}? You will no longer see each other in Discover, matches or messages.`)) {
      return;
    }
    setBusy(true);
    try {
      const res = await authFetch(`${API_BASE_URL}/api/safety/block/${userId}`, {
        method: blockedByMe ? 'DELETE' : 'POST',
      });
      if (!res.ok) throw new Error('block failed');
      showToast(blockedByMe ? 'Unblocked' : 'Blocked — you will no longer see each other', 'success');
      if (onBlockedChange) onBlockedChange(!blockedByMe);
      if (!blockedByMe) navigate('/discover');
    } catch {
      showToast('Could not update the block — please try again', 'error');
    } finally {
      setBusy(false);
    }
  };

  const submitReport = async () => {
    setBusy(true);
    try {
      const res = await authFetch(`${API_BASE_URL}/api/safety/report/${userId}`, {
        method: 'POST',
        body: JSON.stringify({ reason, details }),
      });
      if (!res.ok) throw new Error('report failed');
      showToast('Report sent. Thank you — we will review it.', 'success');
      setShowReport(false);
      setDetails('');
    } catch {
      showToast('Could not send the report — please try again', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ marginTop: 20, textAlign: 'center' }}>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
        <button type="button" className="btn-secondary" disabled={busy} onClick={toggleBlock}
          style={{ padding: '8px 16px', fontSize: '0.85rem' }}>
          <i className="fas fa-ban" style={{ marginRight: 6 }}></i>
          {blockedByMe ? 'Unblock' : 'Block'}
        </button>
        {!blockedByMe && (
          <button type="button" className="btn-secondary" disabled={busy}
            onClick={() => setShowReport((v) => !v)}
            style={{ padding: '8px 16px', fontSize: '0.85rem' }}>
            <i className="fas fa-flag" style={{ marginRight: 6 }}></i>
            Report
          </button>
        )}
      </div>

      {showReport && (
        <div className="auth-card" style={{ marginTop: 14, textAlign: 'left' }}>
          <h3 style={{ fontSize: '1rem', marginBottom: 6 }}>Report {userName || 'this person'}</h3>
          <p style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginBottom: 12 }}>
            They will not be told who reported them. If you feel unsafe, block them too.
          </p>
          <div className="form-group">
            <label htmlFor="report-reason">Reason</label>
            <select id="report-reason" value={reason} onChange={(e) => setReason(e.target.value)}
              style={{ width: '100%', padding: '10px 12px', borderRadius: 10, fontSize: '1rem' }}>
              {REASONS.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="report-details">Details (optional)</label>
            <textarea id="report-details" value={details} maxLength={1000} rows={3}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="What happened?"
              style={{ width: '100%', padding: '10px 12px', borderRadius: 10, fontSize: '1rem', boxSizing: 'border-box' }} />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn-primary" disabled={busy} onClick={submitReport}>
              Send report
            </button>
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => setShowReport(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
