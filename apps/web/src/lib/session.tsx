// Session + theme. Phase 1 signs in against the sample users only (no password check);
// Phase 3 replaces signIn with the real login API and an HttpOnly session cookie.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { USERS } from '../data/mock';
import type { User } from '../data/types';

type Theme = 'light' | 'dark';

interface Session {
  user: User | null;
  signIn: (email: string) => boolean;
  signOut: () => void;
  theme: Theme;
  toggleTheme: () => void;
}

const Ctx = createContext<Session | null>(null);
const USER_KEY = 'cycle360.demoUser';
const THEME_KEY = 'cycle360.theme';

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => USERS.find((u) => u.id === sessionStorage.getItem(USER_KEY)) ?? null);
  const [theme, setTheme] = useState<Theme>(() => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'));

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  const signIn = useCallback((email: string) => {
    const u = USERS.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
    if (!u) return false;
    sessionStorage.setItem(USER_KEY, u.id);
    setUser(u);
    return true;
  }, []);

  const signOut = useCallback(() => {
    sessionStorage.removeItem(USER_KEY);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, signIn, signOut, theme, toggleTheme: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')) }),
    [user, signIn, signOut, theme],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useSession must be used inside SessionProvider');
  return s;
}

/** For screens that render only when signed in. */
export function useUser(): User {
  const { user } = useSession();
  if (!user) throw new Error('No signed-in user');
  return user;
}
