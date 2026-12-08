import { useContext } from 'react';
import { AuthContext } from './auth-context';

/** Read the auth context. Throws a clear error when used outside the provider. */
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
