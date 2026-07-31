import { createContext, useContext } from 'react';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
}

export interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  login: (email: string, password: string) => Promise<void>;
  signup: (username: string, password: string) => Promise<void>;
  logout: () => void;
}

// The raw context object and its types live here alongside the hook,
// rather than in ../context/AuthContext.tsx — that file exports the
// AuthProvider component, and a file that exports both a component and
// a plain object/hook breaks Vite's fast refresh for that component.
export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
