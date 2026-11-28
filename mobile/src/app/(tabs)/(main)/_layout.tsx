import { Tabs } from 'expo-router';

// Only the 6 tab-bar roots live in this nested group — everything drilled-into
// (profile/games/status/review/quotes) stays a sibling of (main) in the outer
// (tabs)/_layout.tsx <Stack>, so it keeps using the single shared navigation
// history (Kural 1: matches web's one-history model). <Tabs> gives these 6
// screens Expo Router's built-in lazy-mount-then-keep-alive behavior for free
// (no custom show/hide plumbing needed) — that's what kills the native
// teardown/rebuild flash and preserves scroll when switching between them.
// tabBar is suppressed entirely: MobileTabBar (the real, Kural-1-faithful UI)
// stays rendered where it already was, in (tabs)/_layout.tsx, as an
// always-visible overlay sibling to the Stack — not here, where it would
// disappear on drill-down screens.
export default function MainTabsLayout() {
  return (
    <Tabs
      tabBar={() => null}
      screenOptions={{ headerShown: false, animation: 'none', sceneStyle: { backgroundColor: '#09090b' } }}
    >
      {/* Unlike <Stack/>, <Tabs/> does NOT auto-discover file-based routes — each one
          must be declared explicitly or the navigator renders nothing (confirmed via a
          Metro warning: "No screens are declared..."). */}
      <Tabs.Screen name="index" />
      <Tabs.Screen name="explore" />
      <Tabs.Screen name="notifications" />
      <Tabs.Screen name="messages" />
      <Tabs.Screen name="news" />
      <Tabs.Screen name="recommended" />
    </Tabs>
  );
}
