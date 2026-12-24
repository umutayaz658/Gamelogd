import { useRef } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { withTiming } from 'react-native-reanimated';

import { useAuth } from '@/context/AuthContext';
import { useNotifications } from '@/context/NotificationContext';

// Direct port of frontend/src/hooks/useHideOnScroll.ts's threshold logic (same 8px,
// same "at/near the top always shows it" rule) onto a FlatList's onScroll instead of a
// window scroll listener. Returns a handler to spread onto any screen's main scrollable
// list; animates NotificationContext's shared `scrollHiddenBottomBar` value directly
// (see its own comment for why that's a SharedValue, not React state) rather than local
// state, since the bar itself (MobileTabBar, inside BottomBarStack) lives outside any
// single screen and needs to react to whichever one is currently focused.
const SCROLL_THRESHOLD = 8;

export function useHideOnScroll() {
  // Matches web's own `hidden = user ? scrollHidden : false` — anonymous visitors get a
  // fully static bar, so this never even starts the hide animation for them.
  const { user } = useAuth();
  const { scrollHiddenBottomBar } = useNotifications();
  const lastScrollY = useRef(0);
  // Local to this one screen's hook instance — tracks whether THIS screen last asked for
  // the bar to be hidden, so a continued scroll in the same direction doesn't restart an
  // already-playing animation on every 8px. Reset on focus (not derived from the shared
  // value, which never triggers a re-render to read fresh) — otherwise a screen that was
  // left scrolled down, then revisited after something else reset the bar back to
  // visible, would wrongly believe it's still hidden and ignore the next real
  // scroll-down until one scroll-up first "catches it up".
  const hiddenRef = useRef(false);

  useFocusEffect(() => {
    hiddenRef.current = false;
  });

  // eslint-disable-next-line react-hooks/immutability
  return (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!user) return;
    const currentScrollY = e.nativeEvent.contentOffset.y;
    const delta = currentScrollY - lastScrollY.current;

    if (currentScrollY <= 0) {
      if (hiddenRef.current) {
        hiddenRef.current = false;
        // eslint-disable-next-line react-hooks/immutability
        scrollHiddenBottomBar.value = withTiming(0, { duration: 300 });
      }
    } else if (delta > SCROLL_THRESHOLD) {
      if (!hiddenRef.current) {
        hiddenRef.current = true;
        scrollHiddenBottomBar.value = withTiming(1, { duration: 300 });
      }
      lastScrollY.current = currentScrollY;
    } else if (delta < -SCROLL_THRESHOLD) {
      if (hiddenRef.current) {
        hiddenRef.current = false;
        scrollHiddenBottomBar.value = withTiming(0, { duration: 300 });
      }
      lastScrollY.current = currentScrollY;
    }
  };
}
