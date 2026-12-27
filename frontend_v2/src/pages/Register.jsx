import { useState, useMemo, useCallback } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { showToast } from '../utils/toast';
import { API_BASE_URL } from '../utils/constants';
import AuthLayout from '../components/auth/AuthLayout';
import { loadGuestQuiz, hasCompletedGuestQuiz, guestQuizRegistrationFields, clearGuestQuiz } from '../utils/guestQuiz';
import { trackFunnel } from '../utils/funnel';

/**
 * Password strength rules:
 *  - Minimum 8 characters
 *  - At least one uppercase letter OR one number
 */
function validatePassword(pw) {
  if (pw.length < 8) return 'Password must be at least 8 characters';
  if (!/[A-Z0-9]/.test(pw)) return 'Include at least one uppercase letter or number';
  return null;
}

function validateEmail(email) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Enter a valid email address';
  return null;
}

/**
 * Compute a simple password strength score (0-3).
 */
function passwordStrength(pw) {
  if (!pw) return { score: 0, label: '', color: 'transparent' };
  let s = 0;
  if (pw.length >= 8) s++;
  if (/[A-Z]/.test(pw) && /[0-9]/.test(pw)) s++;
  if (pw.length >= 12 && /[^A-Za-z0-9]/.test(pw)) s++;
  if (s === 0) return { score: 1, label: 'Weak', color: '#dc2626' };
  if (s === 1) return { score: 2, label: 'Fair', color: '#d97706' };
  if (s === 2) return { score: 3, label: 'Good', color: '#16a34a' };
  return { score: 3, label: 'Strong', color: '#059669' };
}

export default function Register() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const refId = searchParams.get('ref') || sessionStorage.getItem('hobbybuddy_ref');

  const strength = useMemo(() => passwordStrength(password), [password]);
  // Guest funnel: a completed quiz is waiting on this device to be attached.
  const guestQuiz = useMemo(() => loadGuestQuiz(), []);
  const hasGuestQuiz = hasCompletedGuestQuiz(guestQuiz);

  /** Live field-level validation as user types */
  const handleEmailChange = (value) => {
    setEmail(value);
    if (value && validateEmail(value)) {
      setFieldErrors((prev) => ({ ...prev, email: validateEmail(value) }));
    } else {
      setFieldErrors((prev) => ({ ...prev, email: undefined }));
    }
  };

  const handlePasswordChange = (value) => {
    setPassword(value);
    if (value && validatePassword(value)) {
      setFieldErrors((prev) => ({ ...prev, password: validatePassword(value) }));
    } else {
      setFieldErrors((prev) => ({ ...prev, password: undefined }));
    }
  };

  const [registered, setRegistered] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState('');
  const [resendStatus, setResendStatus] = useState(null); // null | 'sending' | 'sent' | 'error'

  /** Re-send the verification email for the just-registered address. */
  const handleResendVerification = useCallback(async () => {
    if (!registeredEmail) return;
    setResendStatus('sending');
    try {
      const res = await fetch(`${API_BASE_URL}/api/users/send-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: registeredEmail }),
      });
      setResendStatus(res.ok ? 'sent' : 'error');
    } catch {
      setResendStatus('error');
    }
  }, [registeredEmail]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});

    // ── Client-side validation ──
    const errors = {};
    if (!name.trim()) errors.name = 'Name is required';
    if (!email) errors.email = 'Email is required';
    else if (validateEmail(email)) errors.email = validateEmail(email);
    if (!password) errors.password = 'Password is required';
    else if (validatePassword(password)) errors.password = validatePassword(password);

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setLoading(true);
    trackFunnel('registration_start');
    try {
      const userData = { name, email, password, ...guestQuizRegistrationFields(guestQuiz) };
      // Batch3: tracked invite token (from /quiz?token= or /events/:id?token=)
      // is what actually credits the inviter; numeric ref stays as legacy.
      const inviteToken = searchParams.get('token') || sessionStorage.getItem('hb_invite_token');
      if (inviteToken) userData.inviteToken = inviteToken;
      else if (refId && /^\d+$/.test(refId)) userData.referredBy = parseInt(refId);
      const data = await register(userData);
      trackFunnel('registration_complete');
      // The backend attached the guest quiz at registration (even when
      // email verification is still pending), so the device copy can go.
      if (hasGuestQuiz) clearGuestQuiz();
      // If the server returned a token, the user is auto-verified — go straight to quiz or dashboard
      if (data?.token) {
        showToast(hasGuestQuiz ? 'Account created — your vibe is saved!' : 'Account created! Welcome to HobbyBuddy.', 'success');
        const next = sessionStorage.getItem('hb_next');
        if (next && next.startsWith('/') && !next.startsWith('//')) {
          sessionStorage.removeItem('hb_next');
          navigate(next);
        } else {
          navigate(data.quizCompleted ? '/dashboard' : '/quiz');
        }
        return;
      }
      // No token yet: the account needs email verification first.
      // Show the verification screen (with a working resend button).
      setRegisteredEmail(email);
      setRegistered(true);
      showToast('Account created! Check your email to verify it.', 'success');
      return;
    } catch (err) {
      const msg = err.message || 'Registration failed';
      // A genuine network/unknown failure (e.g. fetch throws a TypeError
      // like "Failed to fetch") reaches here unmodified — never surface
      // raw browser/network text to the user.
      const isNetworkError =
        err.name === 'TypeError' ||
        /failed to fetch|network|load failed/i.test(msg);
      if (err.isRateLimited) {
        setError({ message: msg, rateLimited: true });
      } else if (msg.toLowerCase().includes('email')) {
        setFieldErrors({ email: 'This email is already in use' });
      } else if (isNetworkError) {
        setError({
          message: 'We couldn’t create your account right now. Please try again in a moment.',
          rateLimited: false,
        });
      } else {
        setError({ message: msg, rateLimited: false });
      }
    } finally {
      setLoading(false);
    }
  };

  // ── Post-registration: prompt to verify email ──
  if (registered) {
    return (
      <AuthLayout>
        <div className="auth-card" style={{ textAlign: 'center' }}>
          <div className="auth-icon" style={{ background: 'linear-gradient(135deg, #16a34a, #22c55e)' }}>
            <i className="fas fa-envelope-open-text"></i>
          </div>
          <h1 className="auth-title">Account created</h1>
          <p className="auth-subtitle">
            Your profile <strong>{registeredEmail}</strong> is registered.
            We sent a verification link to your inbox — click it to activate your account.
          </p>

          {/* Next steps guidance */}
          <div className="auth-next-steps">
            <p className="auth-next-steps-title">What to do next:</p>
            <ol>
              <li>Open the verification email and click the link</li>
              <li>{hasGuestQuiz ? 'Sign in — your vibe quiz is already saved to your account' : 'Sign in, take your vibe quiz and start meeting locals'}</li>
            </ol>
          </div>

          {/* Resend verification */}
          <button
            type="button"
            className="btn-secondary"
            onClick={handleResendVerification}
            disabled={resendStatus === 'sending'}
            style={{ marginBottom: 12 }}
          >
            {resendStatus === 'sending' ? (
              <><i className="fas fa-spinner fa-spin"></i> Sending…</>
            ) : (
              <><i className="fas fa-paper-plane"></i> Resend verification email</>
            )}
          </button>
          {resendStatus === 'sent' && (
            <p role="status" style={{ color: '#16a34a', fontSize: '0.82rem', marginBottom: '16px' }}>
              <i className="fas fa-check-circle"></i> Verification email sent! Check your inbox (and spam folder).
            </p>
          )}
          {resendStatus === 'error' && (
            <p role="alert" style={{ color: '#dc2626', fontSize: '0.82rem', marginBottom: '16px' }}>
              <i className="fas fa-exclamation-triangle"></i> Couldn’t send the email. Please try again in a moment.
            </p>
          )}

          <p style={{ fontSize: '0.82rem', color: 'var(--color-text-muted)', marginBottom: '20px' }}>
            <span style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
              <i className="fas fa-lock" style={{ color: 'var(--color-text-light)' }}></i>
              Already verified? Sign in with your new account.
            </span>
          </p>

          <Link to="/login" className="btn-form-primary" style={{ display: 'inline-flex' }}>
            Go to Login <i className="fas fa-arrow-right" style={{ marginLeft: 8 }}></i>
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <div className="auth-card">
        <div className="auth-icon"><i className="fas fa-user-astronaut"></i></div>
        <div className="auth-eyebrow"><span>Free to join</span></div>
        <h1 className="auth-title">{hasGuestQuiz ? <>Save your <span className="auth-title-accent">vibe</span></> : <>Find your <span className="auth-title-accent">people</span></>}</h1>
        <p className="auth-subtitle">{hasGuestQuiz
          ? `Your quiz is done${guestQuiz?.archetypeName ? ` — you're ${guestQuiz.archetypeName}` : ''}. Create your free account and we'll attach your answers, no redo needed.`
          : 'Create your free profile, take the vibe quiz, and start meeting locals who get you.'}</p>

        {/* Progress steps */}
        <div className="auth-steps">
          {(hasGuestQuiz ? ['Quiz done ✓', 'Create account', 'Meet your people'] : ['Create account', 'Take the quiz', 'Meet your people']).map((label, i) => (
            <div key={i} className={`auth-step${i === (hasGuestQuiz ? 1 : 0) ? ' is-current' : ''}`}>
              <div className="auth-step-dot">{i + 1}</div>
              <span className="auth-step-label">{label}</span>
            </div>
          ))}
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label htmlFor="reg-name"><i className="fas fa-user"></i> Name</label>
            <input type="text" id="reg-name" placeholder="Your name" required autoComplete="name"
              className={fieldErrors.name ? 'input-error' : undefined}
              value={name} onChange={(e) => { setName(e.target.value); setFieldErrors((p) => ({ ...p, name: undefined })); }}
              aria-invalid={!!fieldErrors.name}
              aria-describedby={fieldErrors.name ? 'reg-name-error' : undefined}
            />
            {fieldErrors.name && <span id="reg-name-error" role="alert" className="field-error">{fieldErrors.name}</span>}
            {!fieldErrors.name && name.trim() && <span className="field-ok">✓ Looks good</span>}
          </div>
          <div className="form-group">
            <label htmlFor="reg-email"><i className="fas fa-envelope"></i> Email</label>
            <input type="email" id="reg-email" placeholder="you@example.com" required autoComplete="email"
              className={fieldErrors.email ? 'input-error' : undefined}
              value={email} onChange={(e) => handleEmailChange(e.target.value)}
              aria-invalid={!!fieldErrors.email}
              aria-describedby={fieldErrors.email ? 'reg-email-error' : undefined}
            />
            {fieldErrors.email && <span id="reg-email-error" role="alert" className="field-error">{fieldErrors.email}</span>}
            {!fieldErrors.email && email && !validateEmail(email) && <span className="field-ok">✓ Valid email</span>}
          </div>
          <div className="form-group">
            <label htmlFor="reg-password"><i className="fas fa-lock"></i> Password</label>
            <input type="password" id="reg-password" placeholder="At least 8 characters" required autoComplete="new-password"
              className={fieldErrors.password ? 'input-error' : undefined}
              value={password} onChange={(e) => handlePasswordChange(e.target.value)}
              aria-invalid={!!fieldErrors.password}
              aria-describedby={fieldErrors.password ? 'reg-password-error' : undefined}
            />
            {fieldErrors.password && <span id="reg-password-error" role="alert" className="field-error">{fieldErrors.password}</span>}
            {/* Password strength meter */}
            {password.length > 0 && !fieldErrors.password && (
              <div className="password-strength">
                <div className="password-strength-bars">
                  {[1, 2, 3].map(i => (
                    <span key={i} style={i <= strength.score ? { background: strength.color } : undefined} />
                  ))}
                </div>
                <span className="password-strength-label" style={{ color: strength.color }}>
                  {strength.label}
                </span>
              </div>
            )}
          </div>
          {error && error.rateLimited && (
            <div className="form-error" style={{ display: 'block', background: '#fff7ed', borderColor: '#f59e0b', color: '#92400e' }} role="alert">
              <i className="fas fa-clock"></i> {error.message}
            </div>
          )}
          {error && !error.rateLimited && (
            <div className="form-error" style={{ display: 'block' }} role="alert">
              <i className="fas fa-exclamation-triangle"></i> {error.message}
            </div>
          )}
          <button type="submit" className="btn-form-primary" id="btn-register" disabled={loading}>
            {loading ? <><i className="fas fa-spinner fa-spin"></i> Creating your account...</> : <>Create my free account <i className="fas fa-arrow-right"></i></>}
          </button>

          {!hasGuestQuiz && (
            <Link to="/quiz" className="auth-quiz-link">
              <i className="fas fa-sparkles"></i> Take the quiz first — no registration needed
            </Link>
          )}
        </form>
        <div className="auth-footer">Already have an account? <Link to="/login">Sign in</Link></div>
      </div>
    </AuthLayout>
  );
}
