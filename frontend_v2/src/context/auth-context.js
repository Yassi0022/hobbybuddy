import { createContext } from 'react';

/**
 * Auth context object, kept in its own module so AuthContext.jsx only
 * exports the provider component (react-refresh/only-export-components)
 * and useAuth lives in ./useAuth.js.
 */
export const AuthContext = createContext(null);
