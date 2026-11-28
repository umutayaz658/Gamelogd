import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack, usePathname, useIsFocused } from 'expo-router';

import TopHeader from '@/components/nav/TopHeader';
import BottomBarStack from '@/components/nav/BottomBarStack';
import ToastOverlay from '@/components/ui/ToastOverlay';
import { BottomInsetProvider } from '@/context/BottomInsetContext';
import { useAuth } from '@/context/AuthContext';
import CoverPage from '@/components/CoverPage/CoverPage';

// Mirrors web's fixed-overlay nav shell (TopHeader + content + AnonBanner/MobileTabBar)
// rather than Expo Router's built-in <Tabs/> navigator — see MobileTabBar.tsx's own
// comment for why. Chrome is hidden at '/' for a true-anonymous visitor (hasn't tapped
// "Continue without logging in" yet) — mirrors frontend/src/lib/publicPaths.ts's
// isChromeHiddenPath, which hides web's nav chrome on the landing page the same way;
// any other route keeps normal chrome even while anonymous.
export default function TabsLayout() {
  const [bottomInset, setBottomInset] = useState(0);
  const { user, hasContinuedAsGuest } = useAuth();
  const pathname = usePathname();
  const isFocused = useIsFocused();

  // usePathname() is GLOBAL — it changes the instant you push to /login or /register
  // too, even though this screen just sits mounted-but-covered underneath (push keeps
  // screens mounted beneath whatever's on top) rather than actually being navigated
  // within. Recomputing off that while covered flips the overlay (cover page <-> real
  // chrome peeking through) during the OTHER screen's slide transition — visible as a
  // flicker either direction (push away from the cover page, or dismiss back to it).
  // While focused, the live value is used directly; while unfocused, it's frozen at
  // whatever it last was — adjusted during render (not an effect, see
  // https://react.dev/learn/you-might-not-need-an-effect), same pattern as
  // PostCardReadOnly/ReviewCardReadOnly's prevPost/prevReview resync. (An earlier
  // attempt at this exact pattern looked broken because of a separate bug — routeGuard.ts
  // racing with AuthContext.login()'s own navigation — not because of this gating; that
  // race is now fixed there.)
  const liveHideChrome = pathname === '/' && !user && !hasContinuedAsGuest;
  const [frozenHideChrome, setFrozenHideChrome] = useState(liveHideChrome);
  if (isFocused && frozenHideChrome !== liveHideChrome) {
    setFrozenHideChrome(liveHideChrome);
  }
  const hideChrome = isFocused ? liveHideChrome : frozenHideChrome;

  return (
    <View className="flex-1 bg-zinc-950">
      <TopHeader />
      <BottomInsetProvider value={bottomInset}>
        <View className="flex-1">
          {/* The 6 tab-bar roots (Home/Explore/Notifications/Messages/News/Recommended)
              now live inside the nested (main)/_layout.tsx <Tabs> group, which keeps each
              one mounted/alive and switches between them instantly with no native screen
              teardown (see (main)/_layout.tsx's own comment) — so there's nothing left to
              configure for them here. This outer <Stack> just resolves everything else
              (the (main) group itself, plus drill-down routes: profile/games/status/
              review/quotes), which keeps the normal push animation — going deeper should
              still feel like going deeper. */}
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#09090b' } }} />
        </View>
      </BottomInsetProvider>
      <BottomBarStack onHeightChange={setBottomInset} />
      <ToastOverlay bottomInset={bottomInset} />
      {/* An overlay, not an early-return swap (`if (hideChrome) return <CoverPage/>`,
          the previous approach) — that early return meant the real chrome, and the Home
          tab underneath it, never mounted at all until the exact moment hideChrome first
          went false, competing with the dismiss-back transition from Login/Verify-Email
          for render time and showing as a flash. See hideChrome's own comment above for
          why its value is also frozen while this screen isn't focused. */}
      {hideChrome && (
        <View style={StyleSheet.absoluteFill} className="z-50">
          <CoverPage />
        </View>
      )}
    </View>
  );
}
