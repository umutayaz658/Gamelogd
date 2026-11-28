import { useEffect } from 'react';
import { router, usePathname } from 'expo-router';

import { useAuth } from '@/context/AuthContext';
import { isAuthOnlyPath, isPublicBrowsablePath } from '@/lib/publicPaths';

/**
 * Client-side equivalent of frontend/src/middleware.ts — Expo Router has no edge
 * middleware, so this runs as a hook instead, re-checked on every navigation (the
 * `pathname` dependency). Presence-only, not validity — real enforcement stays
 * server-side via 401s (see lib/api.ts's response interceptor).
 *
 * Called once from the root layout (rather than once per route group, as the written
 * plan described) — same effect, one fewer place to keep in sync.
 *
 * Returns whether it's safe to render the actual route right now. The redirect decision
 * is computed synchronously during render (not only inside the effect below) so the
 * caller can render a blank placeholder instead of the real screen for the one frame
 * before router.replace() takes effect — otherwise the forbidden screen's real content
 * (e.g. an auth-only page an anonymous visitor just got routed to) flashes visibly
 * first. `router.replace()` itself still has to happen in the effect, since navigation
 * is a side effect, not something to do mid-render.
 */
export function useRouteGuard(): boolean {
  const { user, isLoading } = useAuth();
  const pathname = usePathname();

  const shouldBounceHome = !isLoading && !!user && isAuthOnlyPath(pathname);
  const shouldBounceLogin = !isLoading && !user && !isPublicBrowsablePath(pathname);

  useEffect(() => {
    // dismissTo, not replace — this effect can fire at the same moment AuthContext's own
    // login()/logout() already navigates (e.g. right after login, `user` updates and this
    // effect sees "authenticated + still on /login" for one render before the login()
    // caller's own navigation has updated `pathname` yet, so this fires too). Two
    // concurrent replace() calls at this, the OUTERMOST root stack, were corrupting
    // navigation state badly enough to remount the entire app tree (confirmed via
    // logging: AuthProvider's own state was observed resetting to its mount-time initial
    // values — isLoading back to true, user back to null — mid-navigation, which is only
    // possible if it actually remounted). dismissTo pops back to an already-existing
    // screen instead of forcing a fresh replace, so a redundant second call here is a
    // harmless no-op rather than a second conflicting reset.
    if (shouldBounceHome) {
      router.dismissTo('/');
    } else if (shouldBounceLogin) {
      router.dismissTo('/login');
    }
  }, [shouldBounceHome, shouldBounceLogin]);

  return !shouldBounceHome && !shouldBounceLogin;
}
