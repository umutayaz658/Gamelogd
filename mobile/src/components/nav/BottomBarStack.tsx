import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { usePathname } from 'expo-router';
import { PenSquare } from 'lucide-react-native';

import { useAuth } from '@/context/AuthContext';
import { useAnonBanner } from '@/context/AnonBannerContext';
import { useAuthGate } from '@/context/AuthGateContext';
import { usePostModalActions } from '@/context/PostModalContext';
import AnonBanner from './AnonBanner';
import MobileTabBar from './MobileTabBar';

interface BottomBarStackProps {
  onHeightChange: (height: number) => void;
}

// Combines AnonBanner + MobileTabBar into one fixed-bottom block and reports their
// combined rendered height upward (replaces web's BottomBarStack + `--bottom-reserve`
// CSS var — see BottomInsetContext.tsx for the consuming side). Simpler than web's
// version: no independent scroll-hide "lift" math is needed here, because Phase 1
// defers the tab bar's scroll-hide behavior entirely (Faz 1 plan decision 6) — once that
// ships, this is where the lift synchronization would be added.
export default function BottomBarStack({ onHeightChange }: BottomBarStackProps) {
  const { user, isLoading } = useAuth();
  const { dismissed, dismiss } = useAnonBanner();
  const { requireAuth } = useAuthGate();
  const { openPostModal } = usePostModalActions();
  const pathname = usePathname();
  const [bannerHeight, setBannerHeight] = useState(0);
  const [tabBarHeight, setTabBarHeight] = useState(0);

  const showBanner = !isLoading && !user && !dismissed;

  // Quick-post FAB (Faz 3 Grup E step 20) — mirrors web's MobileTabBar.tsx condition:
  // only where there's a feed, or the user's own posts, to post into. `/bookmarks` isn't
  // included yet since that screen doesn't exist on mobile until Faz 4.
  const showPostFab = pathname === '/' || pathname === '/explore' || (!!user && pathname === `/${user.username}`);

  useEffect(() => {
    onHeightChange((showBanner ? bannerHeight : 0) + tabBarHeight);
  }, [showBanner, bannerHeight, tabBarHeight, onHeightChange]);

  return (
    <View>
      {showPostFab && (
        // Web's FAB tracks the tab bar's own scroll-hide animation (settling lower once
        // the bar slides away) — mobile's tab bar has no scroll-hide yet (Faz 1 decision
        // 6), so this just sits a fixed gap above however tall the banner+bar currently
        // are, measured the same way useBottomInset() already is.
        <Pressable
          onPress={() => {
            if (requireAuth('post')) return;
            openPostModal();
          }}
          style={{ bottom: (showBanner ? bannerHeight : 0) + tabBarHeight + 16 }}
          className="absolute right-4 z-40 h-14 w-14 items-center justify-center rounded-full bg-emerald-600 shadow-lg shadow-emerald-900/30"
        >
          <PenSquare size={24} color="#ffffff" />
        </Pressable>
      )}
      {showBanner && (
        <AnonBanner onDismiss={dismiss} onLayout={(e) => setBannerHeight(e.nativeEvent.layout.height)} />
      )}
      <MobileTabBar onLayout={(e) => setTabBarHeight(e.nativeEvent.layout.height)} />
    </View>
  );
}
