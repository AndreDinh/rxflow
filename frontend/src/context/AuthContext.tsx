import { useState, useCallback, type ReactNode } from 'react';
import { apiRequest } from '../api/client';
import { AuthContext, type AuthUser } from '../hooks/useAuth';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);

  const login = useCallback(async (email: string, password: string) => {
    const data = await apiRequest<{ token: string; user: AuthUser }>('/login', {
      method: 'POST',
      body: { email, password },
    });
    setToken(data.token);
    setUser(data.user);
  }, []);

  // Creates the account and immediately signs it in, same as login() does.
  const signup = useCallback(async (username: string, password: string) => {
    const data = await apiRequest<{ token: string; user: AuthUser }>('/signup', {
      method: 'POST',
      body: { username, password },
    });
    setToken(data.token);
    setUser(data.user);
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  return <AuthContext.Provider value={{ user, token, login, signup, logout }}>{children}</AuthContext.Provider>;
}
