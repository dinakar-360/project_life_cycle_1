// Session + theme. The server keeps the session in an HttpOnly cookie; this only mirrors who is signed in.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { UserDTO } from '@cycle360/shared';
import { api, ApiFailure } from './api';

type Theme = 'light' | 'dark';

interface Session {
  user: UserDTO | null;
  /** True until the first /auth/me answer arrives. */
  checking: boolean;
  /** Returns an error message, or null when signed in. */
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: (everywhere?: boolean) => Promise<void>;
  setUser: (u: UserDTO) => void;
  theme: Theme;
  toggleTheme: () => void;
}

const Ctx = createContext<Session | null>(null);
const THEME_KEY = 'cycle360.theme';

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserDTO | null>(null);
  const [checking, setChecking] = useState(true);
  const [theme, setTheme] = useState<Theme>(() => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'));

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    api.get<{ user: UserDTO }>('/auth/me').then((r) => setUser(r.user)).catch(() => setUser(null)).finally(() => setChecking(false));
    const out = () => setUser(null);
    const pw = () => setUser((u) => (u ? { ...u, mustChangePassword: true } : u));
    window.addEventListener('cycle360:signed-out', out);
    window.addEventListener('cycle360:password-required', pw);
    return () => { window.removeEventListener('cycle360:signed-out', out); window.removeEventListener('cycle360:password-required', pw); };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    try {
      setUser((await api.post<{ user: UserDTO }>('/auth/login', { email, password })).user);
      return null;
    } catch (e) {
      return e instanceof ApiFailure ? e.message : 'Couldn’t sign in. Try again.';
    }
  }, []);

  const signOut = useCallback(async (everywhere = false) => {
    await api.post(everywhere ? '/auth/logout-all' : '/auth/logout').catch(() => {});
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, checking, signIn, signOut, setUser, theme, toggleTheme: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')) }),
    [user, checking, signIn, signOut, theme],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useSession must be used inside SessionProvider');
  return s;
}

/** For screens that render only when signed in. */
export function useUser(): UserDTO {
  const { user } = useSession();
  if (!user) throw new Error('No signed-in user');
  return user;
}
