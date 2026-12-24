import { useEffect, useState } from 'react';
import { Pressable } from 'react-native';
import { usePathname } from 'expo-router';
import { PenSquare } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  runOnJS,
  useAnimatedKeyboard,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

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
// CSS var — see BottomInsetContext.tsx for the consuming side). That reported height is
// deliberately NOT affected by MobileTabBar's scroll-hide animation (fabAnimatedStyle's
// `scrollHiddenBottomBar` below) — mirrors web's own `--bottom-reserve`, which uses the
// tab bar's stable footprint regardless of its current hidden/visible state so a
// screen's own bottom padding never jitters mid-scroll.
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
  const { isChatFullscreen, isBottomBarHidden, scrollHiddenBottomBar } = useNotifications();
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

  // Drives isBottomBarHidden's keyboard-synced hide/show (see below) off the real native
  // keyboard animation directly on the UI thread — not off the JS-bridge
  // Keyboard.addListener events the dashboard screens use for their own scroll math,
  // which on Android in particular can report the keyboard closing a half-second-plus
  // after it actually has, reading here as a dead gap before this bar reappears.
  const keyboard = useAnimatedKeyboard();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useAnimatedReaction(
    () => keyboard.height.value > 0,
    (cur, prev) => {
      if (cur !== prev) runOnJS(setKeyboardOpen)(cur);
    }
  );
  const hiddenForKeyboard = isBottomBarHidden && keyboardOpen;

  useEffect(() => {
    onHeightChange(isChatFullscreen || hiddenForKeyboard ? 0 : (showBanner ? bannerHeight : 0) + tabBarHeight);
  }, [isChatFullscreen, hiddenForKeyboard, showBanner, bannerHeight, tabBarHeight, onHeightChange]);

  const keyboardHideStyle = useAnimatedStyle(() => {
    const hidden = isBottomBarHidden && keyboard.height.value > 0;
    return {
      opacity: withTiming(hidden ? 0 : 1, { duration: 150 }),
      transform: [{ translateY: withTiming(hidden ? 32 : 0, { duration: 150 }) }],
    };
  });

  // `collapsedTabBarHeight` (a plain constant, never the drawer-inclusive `tabBarHeight`
  // state) + `drawerProgress.value` (the live 0..TAB_BAR_HEIGHT animation) — adding both
  // `tabBarHeight` and `drawerProgress.value` would double-count the drawer's
  // contribution once it settles open. Follows MobileTabBar's own scroll-hide slide
  // (mirrors web's FAB settling at `max(env(safe-area-inset-bottom),1rem)` once the bar
  // is gone, instead of `bottom-20`) by reading the same shared value directly — never
  // actually non-zero for an anonymous visitor since useHideOnScroll() itself never
  // animates it for them, same as the bar it tracks never scroll-hides for them either.
  const fabAnimatedStyle = useAnimatedStyle(() => {
    const visibleBottom = (showBanner ? bannerHeight : 0) + collapsedTabBarHeight + 16 + drawerProgress.value;
    const hiddenBottom = Math.max(insets.bottom, 16);
    return {
      bottom: visibleBottom + (hiddenBottom - visibleBottom) * scrollHiddenBottomBar.value,
    };
  });

  // Mirrors web's `tabBarPresent = isMobile && ... && !isChatFullscreen` (BottomBarStack.tsx)
  // — an open conversation thread hides the tab bar/banner/FAB entirely so the composer's
  // image/GIF/emoji row has room at the bottom, same as web's mobile view. isBottomBarHidden
  // is the generic version any other focused screen can set (see its own definition) — it
  // only fades/slides this out while the keyboard is actually up (keyboardHideStyle above),
  // not for the screen's whole focused lifetime, so unlike isChatFullscreen it can't just
  // unmount via an early return here.
  if (isChatFullscreen) return null;

  return (
    <Animated.View
      pointerEvents={hiddenForKeyboard ? 'none' : 'auto'}
      style={keyboardHideStyle}
      className="absolute inset-x-0 bottom-0"
    >
      {showPostFab && (
        // Tracks the tab bar's own scroll-hide animation (fabAnimatedStyle above),
        // settling lower once the bar slides away — mirrors web's FAB exactly (Faz 1
        // decision 6's deferred scroll-hide now shipped).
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
    </Animated.View>
  );
}
