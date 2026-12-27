import { useEffect, useState } from 'react';

const DISMISS_KEY = 'hb_install_dismissed_at';
const DISMISS_DAYS = 14;

/**
 * Batch3 PWA install prompt, gentle by design: only when the browser says
 * installable (beforeinstallprompt), never in the first seconds, and a
 * dismissal snoozes it for two weeks. iOS Safari has no such event, so
 * iPhone users get a one-line hint instead (same snooze).
 */
export default function InstallPrompt() {
  const [deferred, setDeferred] = useState(null);
  const [visible, setVisible] = useState(false);
  const [isIos] = useState(() => /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream);

  useEffect(() => {
    if (window.matchMedia?.('(display-mode: standalone)').matches) return undefined;
    try {
      const dismissed = Number(localStorage.getItem(DISMISS_KEY) || 0);
      if (dismissed && Date.now() - dismissed < DISMISS_DAYS * 86400000) return undefined;
    } catch { /* private mode */ }
    const onPrompt = (e) => { e.preventDefault(); setDeferred(e); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    const t = setTimeout(() => setVisible(true), 20000);
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); clearTimeout(t); };
  }, []);

  if (!visible || (!deferred && !isIos)) return null;

  const dismiss = () => {
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* ignore */ }
    setVisible(false);
  };
  const install = async () => {
    if (!deferred) { dismiss(); return; }
    deferred.prompt();
    await deferred.userChoice.catch(() => null);
    setDeferred(null);
    dismiss();
  };

  return (
    <div role="dialog" aria-label="Installa HobbyBuddy"
      style={{ position: 'fixed', left: 16, right: 16, bottom: 84, zIndex: 1200, maxWidth: 440, margin: '0 auto', background: '#fff', border: '1px solid var(--hb-line, #f3e2d3)', borderRadius: 18, padding: 16, boxShadow: '0 16px 40px rgba(45,24,16,.18)' }}>
      <strong>Installa HobbyBuddy</strong>
      <p style={{ margin: '6px 0 12px', color: 'var(--hb-muted, #7a5c4d)', fontSize: '0.92rem' }}>
        {isIos && !deferred
          ? 'Su iPhone: tocca Condividi, poi «Aggiungi alla schermata Home».'
          : 'Un tocco e la trovi sulla schermata Home, come un’app.'}
      </p>
      <div style={{ display: 'flex', gap: 10 }}>
        {deferred && <button type="button" className="btn-primary" style={{ padding: '10px 18px' }} onClick={install}>Installa</button>}
        <button type="button" className="btn-secondary" style={{ padding: '10px 18px' }} onClick={dismiss}>Non ora</button>
      </div>
    </div>
  );
}
