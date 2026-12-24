import { useEffect, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { LogIn, Search, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useAuth } from '@/context/AuthContext';
import { useNotifications } from '@/context/NotificationContext';
import { useGlobalSearch } from '@/lib/hooks/useGlobalSearch';
import { addRecentSearch, getRecentSearches } from '@/lib/recentSearches';
import { getImageUrl, getMediaUrl } from '@/lib/utils';
import { strings } from '@/lib/strings';
import { Image } from '@/components/ui/Image';
import Avatar from '@/components/ui/Avatar';
import { GlobalSearchResult } from '@/types';
import AccountDrawer from './AccountDrawer';

// Mirrors frontend/src/components/Navbar.tsx's mobile row (avatar→drawer, centered
// wordmark, search icon→expanding overlay). The search feature itself is Navbar's own
// game+developer search (GET /games/global-search/) — NOT web's separate SidebarSearch
// (users/organisations/projects), which only renders inside the desktop-only left sidebar
// and has no mobile presence at all. Colors/height match that row exactly (bg-zinc-900,
// border-b border-zinc-800, h-16). The overlay fades the avatar/wordmark/search-icon row
// out and an inline input + Cancel row in — a continuous opacity cross-fade stands in for
// web's CSS width/opacity transition (same visual result, RN has no `calc()`-driven width
// animation as cheap as this).
export default function TopHeader() {
  const { user } = useAuth();
  const { requestCollapseDrawer } = useNotifications();
  const insets = useSafeAreaInsets();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  // Separate from `isSearchOpen` on purpose — mirrors web's own `showResults` state,
  // which only flips true from the input's `onFocus`/typing, not from opening the overlay
  // itself. Tapping the magnifier only reveals the search bar; the dropdown (recents or
  // results) appears once the user actually taps into the input, same as web.
  const [showResults, setShowResults] = useState(false);
  const [recent, setRecent] = useState<GlobalSearchResult[]>([]);
  const { query, setQuery, results, isLoading } = useGlobalSearch();
  const progress = useSharedValue(0);

  useEffect(() => {
    getRecentSearches().then(setRecent);
  }, []);

  const openSearch = () => {
    // Mirrors web's own "close the drawer on any tap outside the nav bar" — opening this
    // overlay is exactly that kind of tap (see MobileTabBar.tsx's own comment for the
    // other half of this mechanism).
    requestCollapseDrawer();
    setIsSearchOpen(true);
    progress.value = withTiming(1, { duration: 300 });
  };

  const closeSearch = () => {
    progress.value = withTiming(0, { duration: 300 }, (finished) => {
      if (finished) runOnJS(setIsSearchOpen)(false);
    });
    setQuery('');
    setShowResults(false);
    Keyboard.dismiss();
  };

  const handleSelect = async (item: GlobalSearchResult) => {
    const updated = await addRecentSearch(item);
    setRecent(updated);
    closeSearch();
    if (item.result_type === 'company') {
      router.push(`/developer/${encodeURIComponent(item.name)}` as never);
    } else {
      router.push(`/games/${item.id}` as never);
    }
  };

  const defaultRowStyle = useAnimatedStyle(() => ({ opacity: 1 - progress.value }));
  const overlayRowStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateX: (1 - progress.value) * 24 }],
  }));

  const trimmedQuery = query.trim();
  const isQueryActive = trimmedQuery.length >= 2;

  const renderResultRow = (item: GlobalSearchResult) => {
    const isCompany = item.result_type === 'company';
    const title = isCompany ? item.name : item.title;
    const cover = getMediaUrl(isCompany ? item.logo : item.cover_image);
    return (
      <Pressable
        key={`${item.result_type}-${item.id}`}
        onPress={() => handleSelect(item)}
        className="flex-row items-center gap-3 px-4 py-2.5"
      >
        <View className={`h-[52px] w-10 items-center justify-center overflow-hidden rounded-md border border-zinc-700/50 ${isCompany ? 'bg-zinc-100 p-1' : 'bg-zinc-800'}`}>
          {cover ? (
            <Image source={{ uri: cover }} className="h-full w-full" contentFit={isCompany ? 'contain' : 'cover'} />
          ) : (
            <Search size={16} color="#52525b" />
          )}
        </View>
        <View className="flex-1">
          <Text numberOfLines={1} className="text-sm font-semibold text-zinc-200">
            {title}
          </Text>
          {isCompany ? (
            <Text className="text-xs font-medium uppercase tracking-wider text-indigo-400">{strings.company}</Text>
          ) : (
            item.release_date && <Text className="text-xs text-zinc-500">{new Date(item.release_date).getFullYear()}</Text>
          )}
        </View>
      </Pressable>
    );
  };

  return (
    <>
      <View style={{ paddingTop: insets.top }} className="border-b border-zinc-800 bg-zinc-900">
        <View className="relative h-16">
          <Animated.View
            style={defaultRowStyle}
            pointerEvents={isSearchOpen ? 'none' : 'auto'}
            className="absolute inset-0 flex-row items-center justify-between px-4"
          >
            <View className="h-9 w-9 items-center justify-center">
              {user ? (
                <Pressable onPress={() => setDrawerOpen(true)}>
                  <Avatar
                    uri={getImageUrl(user.avatar, user.real_name || user.username)}
                    className="h-9 w-9 rounded-full bg-zinc-800"
                  />
                </Pressable>
              ) : (
                <Pressable onPress={() => router.push('/login')}>
                  <LogIn size={22} color="#ffffff" />
                </Pressable>
              )}
            </View>

            <Pressable onPress={() => router.navigate('/' as never)}>
              <Text className="text-lg font-bold text-white">Gamelogd</Text>
            </Pressable>

            <Pressable onPress={openSearch} className="h-9 w-9 items-center justify-center">
              <Search size={20} color="#ffffff" />
            </Pressable>
          </Animated.View>

          <Animated.View
            style={overlayRowStyle}
            pointerEvents={isSearchOpen ? 'auto' : 'none'}
            className="absolute inset-0 flex-row items-center gap-2 px-4"
          >
            {/* h-[34px] (not `py-1.5`) matches web's computed pixel height exactly — web
                gets there from text-sm's 20px line-height + 1.5 (6px) vertical padding +
                1px border each side; an explicit height is more reliable here than trying
                to reproduce that via padding, since RN's TextInput carries its own default
                vertical padding (especially on Android) that would add on top of ours. */}
            <View className="h-[34px] flex-1 flex-row items-center rounded-full border border-zinc-700/50 bg-zinc-800/70 px-3">
              <Search size={16} color="#71717a" />
              <TextInput
                value={query}
                onChangeText={(text) => {
                  setQuery(text);
                  setShowResults(true);
                }}
                onFocus={() => setShowResults(true)}
                placeholder={strings.searchForGamesOrDevelopers}
                placeholderTextColor="#71717a"
                style={{ padding: 0, includeFontPadding: false } as never}
                className="ml-2 flex-1 text-sm text-white"
              />
              {query.length > 0 && (
                <Pressable onPress={() => setQuery('')} hitSlop={8}>
                  <X size={16} color="#71717a" />
                </Pressable>
              )}
            </View>
            <Pressable onPress={closeSearch} hitSlop={8}>
              <Text className="text-sm font-medium text-zinc-400">{strings.cancel}</Text>
            </Pressable>
          </Animated.View>
        </View>

        {isSearchOpen && showResults && (
          // Positioned with an inline `top` (insets.top + the row's own 64px) rather than
          // a `top-16` class — this View is a sibling of the padded outer container, not
          // of the `relative h-16` row itself, so a class-based offset would only account
          // for the row's own height and ignore the safe-area padding pushing that row
          // down, landing the dropdown over the search input instead of below it.
          <View
            style={{ top: insets.top + 64 }}
            className="absolute inset-x-4 z-10 max-h-80 overflow-hidden rounded-xl border border-zinc-700/80 bg-zinc-900 shadow-2xl"
          >
            <ScrollView keyboardShouldPersistTaps="handled">
              {isLoading ? (
                <View className="items-center justify-center py-6">
                  <ActivityIndicator size="small" color="#6366f1" />
                </View>
              ) : isQueryActive ? (
                results.length > 0 ? (
                  results.map(renderResultRow)
                ) : (
                  <Text className="py-6 text-center text-sm text-zinc-500">{strings.noGamesFound}</Text>
                )
              ) : recent.length > 0 ? (
                <>
                  <Text className="px-4 pb-2 pt-3 text-xs font-bold uppercase tracking-wider text-zinc-500">
                    {strings.recentSearches}
                  </Text>
                  {recent.map(renderResultRow)}
                </>
              ) : (
                <Text className="py-6 text-center text-sm text-zinc-500">{strings.searchForGamesOrDevelopers}</Text>
              )}
            </ScrollView>
          </View>
        )}
      </View>

      <AccountDrawer visible={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </>
  );
}
