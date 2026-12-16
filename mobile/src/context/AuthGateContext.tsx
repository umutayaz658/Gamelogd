import { createContext, ReactNode, useCallback, useContext, useMemo, useState } from 'react';

import { useAuth } from './AuthContext';

// Port of frontend/src/context/AuthGateContext.tsx's requireAuth() pattern. Web's
// AuthGateAction also has 'follow'/'logGame' — those already have their own working
// gates elsewhere in the mobile app (FollowButton's own auth flow, and logGame has no
// mobile call site yet), so this context's action set is scoped to just what Faz 3
// actually introduces, plus 'message' (Faz 5 Grup I — ProfileActionsRow's onMessage).
export type AuthGateAction = 'like' | 'bookmark' | 'repost' | 'vote' | 'reply' | 'post' | 'message' | 'generic';

interface AuthGateContextValue {
  isOpen: boolean;
  action: AuthGateAction | null;
  /** Call as the very first line of a handler: `if (requireAuth('like')) return;`.
   * Returns true (and opens the sign-in prompt) only when there's no signed-in user —
   * the caller bails out before doing anything else, exactly like web's call sites. */
  requireAuth: (action: AuthGateAction) => boolean;
  close: () => void;
}

const AuthGateContext = createContext<AuthGateContextValue | undefined>(undefined);

export function AuthGateProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [action, setAction] = useState<AuthGateAction | null>(null);

  const requireAuth = useCallback(
    (nextAction: AuthGateAction): boolean => {
      if (user) return false;
      setAction(nextAction);
      setIsOpen(true);
      return true;
    },
    [user]
  );

  const close = useCallback(() => setIsOpen(false), []);

  // Memoized so that requireAuth — consumed by essentially every post/review card and
  // the composer — keeps a stable reference across unrelated re-renders of this
  // provider (e.g. AuthContext's `user` settling after the initial load).
  const value = useMemo<AuthGateContextValue>(
    () => ({ isOpen, action, requireAuth, close }),
    [isOpen, action, requireAuth, close]
  );

  return <AuthGateContext.Provider value={value}>{children}</AuthGateContext.Provider>;
}

export function useAuthGate(): AuthGateContextValue {
  const ctx = useContext(AuthGateContext);
  if (!ctx) throw new Error('useAuthGate must be used within AuthGateProvider');
  return ctx;
}
