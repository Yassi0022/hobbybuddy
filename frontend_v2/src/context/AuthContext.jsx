import { useState, useEffect, useCallback } from 'react';
import { API_BASE_URL } from '../utils/constants';
import { AuthContext } from './auth-context';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('hb_token'));

  useEffect(() => {
    const savedToken = localStorage.getItem('hb_token');
    const savedUserId = localStorage.getItem('userId');
    const savedName = localStorage.getItem('userName');
    if (savedToken && savedUserId) {
      const timer = setTimeout(() => {
        setToken(savedToken);
        setUser({ id: savedUserId, name: savedName });
      }, 0);
      return () => clearTimeout(timer);
    }
  }, []);

  const saveToken = (t) => {
    setToken(t);
    localStorage.setItem('hb_token', t);
    window._authToken = t;
  };

  const removeToken = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('hb_token');
    localStorage.removeItem('userId');
    localStorage.removeItem('userName');
    window._authToken = null;
  };

  const login = async (email, password) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/users/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        if (res.status === 429) {
          const retryAfter = errorData.retryAfter || 300;
          const minutes = Math.ceil(retryAfter / 60);
          const err = new Error(`Too many login attempts. Please try again in ${minutes} minute${minutes > 1 ? 's' : ''}.`);
          err.status = 429;
          err.retryAfter = retryAfter;
          err.isRateLimited = true;
          throw err;
        }
        if (res.status === 403 && errorData.error === 'EMAIL_NOT_VERIFIED') {
          const err = new Error(errorData.message || 'Please verify your email before logging in.');
          err.status = 403;
          err.isUnverified = true;
          throw err;
        }
        if (res.status === 404) throw new Error('No account found with this email.');
        if (res.status === 401) throw new Error('Wrong password.');
        const fallbackErr = new Error(errorData.message || 'Login failed');
        fallbackErr.status = res.status;
        throw fallbackErr;
      }
      const data = await res.json();
      localStorage.setItem('userId', data.id);
      localStorage.setItem('userName', data.name);
      if (data.token) saveToken(data.token);
      setUser({ id: data.id, name: data.name });
      return data;
    } catch (err) {
      if (err.isRateLimited || err.isUnverified || err.message === 'Wrong password.' || err.message === 'No account found with this email.') {
        throw err;
      }
      // Network unreachable: report honestly. There is no demo mode — a
      // fake "Alex Rossi" session with a mock token used to be offered here,
      // which made every page fall back to invented sample data.
      const netErr = new Error('Server is starting up or unreachable. Please try again in a moment.');
      netErr.isNetworkError = true;
      netErr.status = 503;
      throw netErr;
    }
  };

  const register = async (userData) => {
    const res = await fetch(`${API_BASE_URL}/api/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(userData),
    });
    if (!res.ok) {
      if (res.status === 429) {
        const errorData = await res.json().catch(() => ({}));
        const retryAfter = errorData.retryAfter || 900;
        const minutes = Math.ceil(retryAfter / 60);
        const err = new Error(`Too many registration attempts. Please try again in ${minutes} minute${minutes > 1 ? 's' : ''}.`);
        err.status = 429;
        err.retryAfter = retryAfter;
        err.isRateLimited = true;
        throw err;
      }
      const errorData = await res.json().catch(() => ({}));
      throw new Error(errorData.error || `Server Error (${res.status})`);
    }
    const data = await res.json();
    localStorage.setItem('userId', data.id);
    localStorage.setItem('userName', data.name);
    if (data.token) saveToken(data.token);
    setUser({ id: data.id, name: data.name });
    return data;
  };

  const logout = useCallback(() => {
    removeToken();
  }, []);

  const authFetch = useCallback(async (url, options = {}) => {
    // Only set Content-Type for JSON bodies; let the browser set it for FormData
    const isFormData = options.body instanceof FormData;
    const defaultHeaders = isFormData ? {} : { 'Content-Type': 'application/json' };
    const headers = { ...defaultHeaders, ...options.headers };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const method = (options.method || 'GET').toUpperCase();
    const attempt = () => fetch(url, { ...options, headers });
    try {
      let res;
      try {
        res = await attempt();
      } catch (err) {
        // Cold start (free-tier spin-up can take a while): one retry for
        // idempotent reads instead of failing the page on first load.
        if (method !== 'GET') throw err;
        await new Promise((r) => setTimeout(r, 2500));
        res = await attempt();
      }
      if (res.status === 503 && method === 'GET') {
        await new Promise((r) => setTimeout(r, 2500));
        res = await attempt();
      }
      if (res.status === 401 && !url.includes('/login') && !url.includes('/register')) {
        // 401 = the session/token is no longer valid: log out and go to login.
        // NOTE: a 403 must NOT log the user out — it means "authenticated but
        // not allowed" (e.g. opening a chat without a confirmed match), and
        // the calling page handles it with its own UI. Treating 403 as an
        // expired session used to wipe the login and redirect to /login when
        // opening a conversation.
        removeToken();
        window.location.href = '/login';
      }
      return res;
    } catch {
      // Return a simulated response if offline/server cold starting so user can explore the UI
      return {
        ok: false,
        status: 503,
        json: async () => ({ error: 'Server starting' }),
      };
    }
  }, [token]);

  return (
    <AuthContext.Provider value={{ user, token, login, register, logout, authFetch, saveToken }}>
      {children}
    </AuthContext.Provider>
  );
}

