import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { Bell, ChevronUp, Home, LogIn, LucideIcon, MessageSquare, Newspaper, Search, Sparkles } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { SharedValue, useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { useAuth } from '@/context/AuthContext';
import { useNotifications } from '@/context/NotificationContext';
import { TAB_BAR_HEIGHT } from './constants';

interface TabItem {
  key: string;
  href: string;
  label: string;
  Icon: LucideIcon;
  badge?: number;
}

function isActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

function TabButton({
  item,
  active,
  onPress,
}: {
  item: TabItem;
  active: boolean;
  onPress: () => void;
}) {
  const color = active ? '#ffffff' : '#71717a';
  return (
    <Pressable onPress={onPress} className="flex-1 items-center justify-center gap-0.5">
      <View>
        <item.Icon size={20} color={color} />
        {/* Colors/position/"9+" cap match frontend/src/components/MobileTabBar.tsx.
            `min-w-4` (not a fixed `w-4`) + `px-0.5` so "9+" gets a bit of breathing room
            and renders as a pill instead of clipping — a single digit is still narrow
            enough that `rounded-full` keeps it a circle.
            Two earlier attempts at centering the digit via `lineHeight` alone (13, then
            16) both failed, the second making it sit even lower — Android's `Text` does
            NOT split extra line-height evenly above/below the glyph the way a browser's
            half-leading does, so guessing a lineHeight value was the wrong lever
            entirely. Switched to the actual Android API for this: an explicit `height`
            giving `textAlignVertical: 'center'` a well-defined box to center within, with
            every property on `style` (not split across a `className` too) to rule out any
            NativeWind class/inline-style interaction as a contributing cause. */}
        {!!item.badge && (
          <View className="absolute -right-2 -top-1 h-4 min-w-4 items-center justify-center rounded-full border-2 border-zinc-950 bg-emerald-600 px-0.5">
            <Text
              // fontSize 9, not 10 — at 10 the digit visually fills almost the entire
              // 16px circle with no breathing room (RN/Android renders the same nominal
              // fontSize noticeably larger than the browser does at 10px here).
              style={{
                height: 14,
                lineHeight: 14,
                fontSize: 9,
                fontWeight: 'bold',
                color: '#ffffff',
                textAlign: 'center',
                textAlignVertical: 'center',
                includeFontPadding: false,
              }}
            >
              {item.badge > 9 ? '9+' : item.badge}
            </Text>
          </View>
        )}
      </View>
      <Text style={{ color }} className="text-[10px] leading-none">
        {item.label}
      </Text>
    </Pressable>
  );
}

// Mirrors frontend/src/components/MobileTabBar.tsx — a custom fixed overlay, not Expo
// Router's built-in <Tabs/> navigator (web itself doesn't use a native tab primitive
// either, so neither does this, to guarantee behavior parity).
interface MobileTabBarProps {
  // Reports the bar's current total height as a plain number, not a native
  // LayoutChangeEvent — see the comment by drawerProgress below for why.
  onLayout?: (height: number) => void;
  // Owned by BottomBarStack, not here, so its FAB can read the exact same value and move
  // in lockstep with the drawer instead of jumping when the (separately reported, not
  // live-animated) tabBarHeight state updates — see BottomBarStack.tsx.
  drawerProgress: SharedValue<number>;
}

export default function MobileTabBar({ onLayout, drawerProgress }: MobileTabBarProps) {
  const { user } = useAuth();
  const { unreadNotifications, unreadMessages, collapseDrawerToken, scrollHiddenBottomBar } = useNotifications();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const [expanded, setExpanded] = useState(false);
  // The main row's own height never changes on its own, so this fires once (practically)
  // rather than on every frame of the drawer's animation — see below.
  const [baseHeight, setBaseHeight] = useState(0);
  const safeAreaBottom = Math.max(insets.bottom, 8);
  const hideDistance = baseHeight + safeAreaBottom + (expanded ? TAB_BAR_HEIGHT : 0);

  // Resets the bar to visible on every route change — covers both a tab tap (which can
  // only ever happen while this bar is visible and tappable in the first place, so it was
  // already about to show this) and any other navigation (a pushed detail screen, a
  // notification's target_url), so nothing is ever left stuck hidden by whatever scroll
  // state the previously-focused screen happened to be in. Not every screen wires
  // useHideOnScroll() (yet) — this is the one thing that's always mounted regardless of
  // which screen is active, so it's the only place that can reliably catch navigations
  // away from a screen that left this hidden.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability
    scrollHiddenBottomBar.value = withTiming(0, { duration: 300 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Mirrors web's "translate-y-full/translate-y-0, 300ms ease-out" (frontend's
  // MobileTabBar.tsx) — 0 = fully visible, 1 = slid completely off-screen below the safe
  // area. Reads scrollHiddenBottomBar directly rather than mirroring it into a local
  // shared value — see that field's own comment for why it's a SharedValue in the first
  // place (this read never goes through React's render cycle either).
  const hideAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: scrollHiddenBottomBar.value * hideDistance }],
  }));

  // Mirrors web's own mechanism exactly: an always-mounted, overflow-hidden row whose
  // height animates between 0 and TAB_BAR_HEIGHT (web: height 0px <-> 3.5rem, 300ms) —
  // not a conditional mount/unmount. RN's legacy LayoutAnimation API is unreliable on
  // Android under the New Architecture (silently no-ops), which is why this uses
  // Reanimated directly instead.
  //
  // The drawer stays a normal-flow sibling of the main row (not absolutely positioned) —
  // this component sits flush against the screen's bottom edge as the last child of a
  // `flex-1` column (see (tabs)/_layout.tsx), so an absolutely-positioned drawer anchored
  // below it would render off-screen; growing it in-flow is what lets the Stack content
  // above shrink and make room, exactly like web's push-content-up behavior.
  //
  // What DOES need to not happen every frame: previously, `onLayout` sat on the View
  // wrapping BOTH rows, so every intermediate frame of the height animation changed that
  // wrapper's own rendered height, firing `onLayout` → BottomBarStack's setTabBarHeight →
  // a React re-render on the JS thread racing the Reanimated animation on the UI thread —
  // that race, not the cost of animating `height` itself, was the actual jank. Fix: only
  // ever measure the stable base row via `onLayout` (fires once), and report the combined
  // total as a plain computed number that updates just twice per toggle (collapsed/open),
  // via the effect below — not once per animation frame.
  const animatedDrawerStyle = useAnimatedStyle(() => ({ height: drawerProgress.value }));

  useEffect(() => {
    if (baseHeight > 0) onLayout?.(baseHeight + safeAreaBottom + (expanded ? TAB_BAR_HEIGHT : 0));
  }, [baseHeight, safeAreaBottom, expanded, onLayout]);

  const setExpandedAnimated = (next: boolean) => {
    setExpanded(next);
    // Reanimated shared values are intentionally mutated via `.value` — not React state.
    // eslint-disable-next-line react-hooks/immutability
    drawerProgress.value = withTiming(next ? TAB_BAR_HEIGHT : 0, { duration: 300 });
  };

  const collapse = () => {
    if (!expanded) return;
    setExpandedAnimated(false);
  };

  // Mirrors web's own "close the drawer on any tap outside the nav bar" document-level
  // listener (frontend/src/components/MobileTabBar.tsx) via the two triggers RN can
  // actually observe generically: any navigation away (pathname changing — covers every
  // route change regardless of what triggered it, not just this bar's own tab taps, which
  // already collapse before navigating anyway) and any other component explicitly
  // requesting it (collapseDrawerToken — currently just TopHeader's search overlay
  // opening, which isn't a navigation at all). Both run collapse()'s own
  // already-collapsed bail-out, so firing on mount/redundantly is harmless.
  useEffect(() => {
    const timeout = setTimeout(() => collapse(), 0);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, collapseDrawerToken]);

  // navigate (not push/replace) — these are lateral, equal-weight tab switches, not
  // drill-down navigation. The 6 destinations below live inside (tabs)/(main)/'s nested
  // <Tabs> group, which keeps each one mounted; navigate() reuses that already-mounted
  // instance (an in-place tab jump, no native screen teardown/rebuild — no flash, scroll
  // preserved) instead of stacking a fresh one (push) or tearing down/rebuilding the
  // current screen (replace). It also correctly pops back to the (main) host and
  // resurfaces the target tab when called from a drill-down screen (e.g. a game/status/
  // review detail pushed on top), without leaving that drill-down screen stacked beneath.
  //
  // collapse() starts the drawer's close animation; router.navigate() is deferred one
  // frame (not fired in the same tick) so the Tabs/Stack transition's own mount/layout
  // cost lands a frame after the animation has already started, instead of both
  // competing for the very first frame — that first-frame collision, not the animation
  // existing at all, is what was visibly stuttering both the drawer and the transition.
  const navigate = (href: string) => {
    collapse();
    requestAnimationFrame(() => router.navigate(href as never));
  };

  if (!user) {
    const anonymousTabs: TabItem[] = [
      { key: 'home', href: '/', label: 'Home', Icon: Home },
      { key: 'explore', href: '/explore', label: 'Explore', Icon: Search },
      { key: 'news', href: '/news', label: 'News', Icon: Newspaper },
      { key: 'login', href: '/login', label: 'Login', Icon: LogIn },
    ];
    return (
      <View
        onLayout={(e) => onLayout?.(e.nativeEvent.layout.height)}
        style={{ paddingBottom: safeAreaBottom }}
        className="border-t border-zinc-800 bg-zinc-900"
      >
        <View style={{ height: TAB_BAR_HEIGHT }} className="flex-row">
          {anonymousTabs.map((tab) => (
            <TabButton
              key={tab.key}
              item={tab}
              active={isActive(pathname, tab.href)}
              onPress={() => navigate(tab.href)}
            />
          ))}
        </View>
      </View>
    );
  }

  return (
    <Animated.View style={hideAnimatedStyle} className="border-t border-zinc-800 bg-zinc-900">
      {/* Only this row is measured — its own size never changes on its own, so `onLayout`
          fires once (practically) rather than on every frame of the drawer's animation. */}
      <View onLayout={(e) => setBaseHeight(e.nativeEvent.layout.height)} style={{ height: TAB_BAR_HEIGHT }} className="flex-row">
        <TabButton
          item={{ key: 'home', href: '/', label: 'Home', Icon: Home }}
          active={isActive(pathname, '/')}
          onPress={() => navigate('/')}
        />
        <TabButton
          item={{ key: 'explore', href: '/explore', label: 'Explore', Icon: Search }}
          active={isActive(pathname, '/explore')}
          onPress={() => navigate('/explore')}
        />
        <Pressable onPress={() => setExpandedAnimated(!expanded)} className="flex-1 items-center justify-center">
          {/* Reflects only this drawer's own open/closed state, not whether the current
              page happens to be News/Recommended — staying white while this drawer sits
              closed read as broken (fixed to match on web too, see MobileTabBar.tsx there). */}
          <ChevronUp
            size={20}
            color={expanded ? '#ffffff' : '#71717a'}
            style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }}
          />
        </Pressable>
        <TabButton
          item={{ key: 'notifications', href: '/notifications', label: 'Alerts', Icon: Bell, badge: unreadNotifications }}
          active={isActive(pathname, '/notifications')}
          onPress={() => navigate('/notifications')}
        />
        <TabButton
          item={{ key: 'messages', href: '/messages', label: 'Messages', Icon: MessageSquare, badge: unreadMessages }}
          active={isActive(pathname, '/messages')}
          onPress={() => navigate('/messages')}
        />
      </View>

      {/* Expandable drawer — no divider line against the main row above it (matches
          web: only the whole bar's own top border exists, nothing between these rows).
          No `onLayout` here: its target height (0/TAB_BAR_HEIGHT) is already a known
          constant, so there's nothing live left to measure. Its own `bg-zinc-900` (not
          just inherited from the parent) covers the clipped region with no gap as it
          grows/shrinks. `collapsable={false}` forces Android to keep this as a real
          native view instead of flattening it into its parent for the view-hierarchy
          optimizer — without it, a stale painted frame of this view can linger visible
          for a moment after it's supposed to have shrunk away, since the flattening
          optimization doesn't always invalidate correctly for a view whose size is
          animated every frame by Reanimated rather than changed by a normal re-render. */}
      <Animated.View
        collapsable={false}
        style={[{ overflow: 'hidden' }, animatedDrawerStyle]}
        className="flex-row bg-zinc-900"
      >
        <View style={{ height: TAB_BAR_HEIGHT }} className="flex-1 flex-row">
          <TabButton
            item={{ key: 'news', href: '/news', label: 'News', Icon: Newspaper }}
            active={isActive(pathname, '/news')}
            onPress={() => navigate('/news')}
          />
          <TabButton
            item={{ key: 'recommended', href: '/recommended', label: 'Recommended', Icon: Sparkles }}
            active={isActive(pathname, '/recommended')}
            onPress={() => navigate('/recommended')}
          />
        </View>
      </Animated.View>

      {/* Safe-area clearance — applied once, after whichever row is visually last
          (padding-bottom on a flex column always lands after the last child, whether
          that's the main row when collapsed or the drawer when open), instead of
          duplicated onto each row. */}
      <View style={{ height: safeAreaBottom }} />
    </Animated.View>
  );
}
