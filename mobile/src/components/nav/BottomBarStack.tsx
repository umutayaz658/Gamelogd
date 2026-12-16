import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { usePathname } from 'expo-router';
import { PenSquare } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { useAuth } from '@/context/AuthContext';
import { useAnonBanner } from '@/context/AnonBannerContext';
import { useAuthGate } from '@/context/AuthGateContext';
import { usePostModalActions } from '@/context/PostModalContext';
import { useNotifications } from '@/context/NotificationContext';
import AnonBanner from './AnonBanner';
import MobileTabBar from './MobileTabBar';
import { TAB_BAR_HEIGHT } from './constants';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface BottomBarStackProps {
  onHeightChange: (height: number) => void;
}

// Combines AnonBanner + MobileTabBar into one fixed-bottom block and reports their
// combined rendered height upward (replaces web's BottomBarStack + `--bottom-reserve`
// CSS var — see BottomInsetContext.tsx for the consuming side). Simpler than web's
// version: no independent scroll-hide "lift" math is needed here, because Phase 1
// defers the tab bar's scroll-hide behavior entirely (Faz 1 plan decision 6) — once that
// ships, this is where the lift synchronization would be added.
//
// `position: absolute` (added in Faz 4) — this was always meant to mirror web's
// `position: fixed` bar (the file header comment on (tabs)/_layout.tsx already said so),
// but the root View here never actually got that styling, so until now it was a normal
// flex sibling of the Stack's content wrapper instead: growing it (the drawer opening)
// made Yoga shrink-then-regrow the Stack's own container on every frame, which is what
// was causing the Stack's content area to visibly lag/flash during the drawer animation.
// Floating it instead keeps the Stack's container a constant size always — the padding
// scrollable screens need to not render behind this bar comes entirely from
// `onHeightChange`/`useBottomInset()`, already the only mechanism screens use for that.
export default function BottomBarStack({ onHeightChange }: BottomBarStackProps) {
  const { user, isLoading } = useAuth();
  const { dismissed, dismiss } = useAnonBanner();
  const { requireAuth } = useAuthGate();
  const { openPostModal } = usePostModalActions();
  const { isChatFullscreen } = useNotifications();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const [bannerHeight, setBannerHeight] = useState(0);
  const [tabBarHeight, setTabBarHeight] = useState(0);
  // Owned here (not inside MobileTabBar) so the FAB below can read the exact same
  // Reanimated value and move in lockstep with the drawer's own height animation on the
  // UI thread — reading the discrete `tabBarHeight` state instead would make it jump
  // instead of sliding, since that only updates once the drawer settles, not per frame.
  const drawerProgress = useSharedValue(0);

  const showBanner = !isLoading && !user && !dismissed;
  const collapsedTabBarHeight = TAB_BAR_HEIGHT + Math.max(insets.bottom, 8);

  // Quick-post FAB (Faz 3 Grup E step 20) — mirrors web's MobileTabBar.tsx condition:
  // only where there's a feed, or the user's own posts, to post into. `/bookmarks` isn't
  // included yet since that screen doesn't exist on mobile until Faz 4.
  const showPostFab = pathname === '/' || pathname === '/explore' || (!!user && pathname === `/${user.username}`);

  useEffect(() => {
    onHeightChange(isChatFullscreen ? 0 : (showBanner ? bannerHeight : 0) + tabBarHeight);
  }, [isChatFullscreen, showBanner, bannerHeight, tabBarHeight, onHeightChange]);

  // `collapsedTabBarHeight` (a plain constant, never the drawer-inclusive `tabBarHeight`
  // state) + `drawerProgress.value` (the live 0..TAB_BAR_HEIGHT animation) — adding both
  // `tabBarHeight` and `drawerProgress.value` would double-count the drawer's
  // contribution once it settles open.
  const fabAnimatedStyle = useAnimatedStyle(() => ({
    bottom: (showBanner ? bannerHeight : 0) + collapsedTabBarHeight + 16 + drawerProgress.value,
  }));

  // Mirrors web's `tabBarPresent = isMobile && ... && !isChatFullscreen` (BottomBarStack.tsx)
  // — an open conversation thread hides the tab bar/banner/FAB entirely so the composer's
  // image/GIF/emoji row has room at the bottom, same as web's mobile view.
  if (isChatFullscreen) return null;

  return (
    <View className="absolute inset-x-0 bottom-0">
      {showPostFab && (
        // Web's FAB tracks the tab bar's own scroll-hide animation (settling lower once
        // the bar slides away) — mobile's tab bar has no scroll-hide yet (Faz 1 decision
        // 6), so this just sits a fixed gap above however tall the banner+bar currently
        // are, measured the same way useBottomInset() already is.
        <AnimatedPressable
          onPress={() => {
            if (requireAuth('post')) return;
            openPostModal();
          }}
          style={fabAnimatedStyle}
          className="absolute right-4 z-40 h-14 w-14 items-center justify-center rounded-full bg-emerald-600 shadow-lg shadow-emerald-900/30"
        >
          <PenSquare size={24} color="#ffffff" />
        </AnimatedPressable>
      )}
      {showBanner && (
        <AnonBanner onDismiss={dismiss} onLayout={(e) => setBannerHeight(e.nativeEvent.layout.height)} />
      )}
      <MobileTabBar onLayout={setTabBarHeight} drawerProgress={drawerProgress} />
    </View>
  );
}
