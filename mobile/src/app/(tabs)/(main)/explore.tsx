import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useBottomInset } from '@/context/BottomInsetContext';
import { useHideOnScroll } from '@/lib/hooks/useHideOnScroll';
import { strings } from '@/lib/strings';
import { Post } from '@/types';
import PostCardReadOnly from '@/components/feed/PostCardReadOnly';
import FeedSkeleton from '@/components/feed/FeedSkeleton';
import TrendingHashtags from '@/components/discovery/TrendingHashtags';
import EntitySearch from '@/components/nav/EntitySearch';

interface ExplorePostsResponse {
  results: Post[];
  has_next: boolean;
  page: number;
}

// Port of frontend/src/app/explore/ExploreClient.tsx. Web makes the filter-pill row
// `sticky` while scrolling; mobile does NOT (see the Game Library filter bar — the user
// twice corrected a sticky mobile filter bar back to scrolling away, for both the mobile
// app and mobile web, so this intentionally matches that established preference instead
// of porting web's sticky behavior verbatim). Flagged here as a conscious Kural 1
// deviation, not an oversight.
export default function ExploreScreen() {
  const { user } = useAuth();
  const bottomInset = useBottomInset();
  const onScroll = useHideOnScroll();
  const { hashtag: hashtagParam } = useLocalSearchParams<{ hashtag?: string }>();
  const activeHashtag = hashtagParam && hashtagParam.length > 0 ? hashtagParam : null;

  const filterPills = useMemo(() => {
    const interests = user?.interests ?? [];
    const hasNews = interests.includes('News');
    const restInterests = interests.filter((name) => name !== 'News');
    return [
      { key: 'for_you', label: strings.forYou },
      { key: 'trending', label: strings.trending },
      ...(hasNews ? [{ key: 'News', label: 'News' }] : []),
      ...restInterests.map((name) => ({ key: name, label: name })),
    ];
  }, [user?.interests]);

  const [activeFilter, setActiveFilter] = useState('for_you');
  const [posts, setPosts] = useState<Post[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);

  const fetchPosts = useCallback(async (pageNum: number, filter: string, hashtag: string | null, reset: boolean) => {
    setIsLoading(true);
    try {
      const params: Record<string, string | number> = { page: pageNum, page_size: 20 };
      if (filter === 'for_you') {
        params.mode = 'for_you';
      } else if (filter === 'trending') {
        params.mode = 'trending';
      } else {
        params.mode = 'trending';
        params.interest = filter;
      }
      if (hashtag) params.hashtag = hashtag;

      const { data } = await api.get<ExplorePostsResponse>('/explore/posts/', { params });
      setPosts((prev) => (reset ? data.results ?? [] : [...prev, ...(data.results ?? [])]));
      setHasMore(data.has_next);
    } catch (error) {
      console.error('Failed to fetch explore posts:', error);
      if (reset) setPosts([]);
      setHasMore(false);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Resets page/hasMore synchronously during render when the filter/hashtag changes
  // (adjust-state-during-render pattern, same as QuotesScreen.tsx) — avoids the
  // "setState directly in an effect" lint error a plain reset-then-fetch effect would
  // trigger. The actual fetch is the one real side effect, left in its own effect below.
  const resetKey = `${activeFilter}:${activeHashtag ?? ''}`;
  const [prevResetKey, setPrevResetKey] = useState(resetKey);
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    setPage(1);
    setHasMore(true);
    // Matches web's own synchronous clear on filter/hashtag change — otherwise the
    // previous filter's posts stay on screen (with just a footer spinner underneath)
    // until the new fetch resolves, instead of immediately showing the empty/loading state.
    setPosts([]);
  }

  // Deferred via setTimeout — same precedent as QuotesScreen.tsx/useGameSearch.ts:
  // fetchPosts's own setIsLoading(true) at its top is a synchronous setState call, which
  // the set-state-in-effect lint rule flags if reachable straight from the effect body.
  useEffect(() => {
    const timeout = setTimeout(() => fetchPosts(1, activeFilter, activeHashtag, true), 0);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFilter, activeHashtag]);

  // `isLoading` alone can't guard this: FlatList can fire onEndReached a second time
  // before the first call's setIsLoading(true) has actually committed to a render this
  // closure would see, so both calls would read the same stale `isLoading`/`page` and
  // fetch the identical page twice. A ref is checked/set synchronously, with no render
  // in between, closing that window.
  const isFetchingMoreRef = useRef(false);
  const handleEndReached = () => {
    if (!hasMore || isLoading || isFetchingMoreRef.current) return;
    isFetchingMoreRef.current = true;
    const nextPage = page + 1;
    setPage(nextPage);
    fetchPosts(nextPage, activeFilter, activeHashtag, false).finally(() => {
      isFetchingMoreRef.current = false;
    });
  };

  const header = (
    <>
      {/* User/organisation/project search (EntitySearch) — used to live in
          AccountDrawer, moved here since Explore's own icon is a magnifying glass now,
          both on the bottom tab and in AccountDrawer's own menu (matches web, where this
          same move happened: it left MobileSidebarDrawer for the top of ExploreClient's
          mobile view — desktop's always-visible sidebar keeps its own copy, unaffected). */}
      <EntitySearch />

      {activeHashtag && (
        <View className="mb-4 flex-row items-center justify-between rounded-2xl border border-emerald-500/20 bg-emerald-950/10 p-4">
          <View>
            <Text className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">{strings.filteredHashtag}</Text>
            <Text className="mt-0.5 text-lg font-black text-white">{`#${activeHashtag}`}</Text>
          </View>
          <Pressable
            onPress={() => router.setParams({ hashtag: '' })}
            className="rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-1.5"
          >
            <Text className="text-xs font-bold text-zinc-300">{strings.clearFilter}</Text>
          </Pressable>
        </View>
      )}

      {/* `px-4` lives in contentContainerStyle, not on the ScrollView's own className —
          padding on a horizontal ScrollView's OUTER box only insets the visible viewport,
          it doesn't reserve trailing scrollable space, so the last pill was flush against
          (and clipped by) the right edge with no room to scroll it fully into view. Web
          gets its matching leading/trailing gap for free because its equivalent `px-4` sits
          on a non-scrolling parent of the `overflow-x-auto` div, not on that div itself. */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="-mx-4 mb-4"
        contentContainerStyle={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 4 }}
      >
        {filterPills.map((pill) => {
          const active = activeFilter === pill.key;
          return (
            <Pressable
              key={pill.key}
              onPress={() => setActiveFilter(pill.key)}
              className={`rounded-full border px-3.5 py-2 ${
                active ? 'border-emerald-500 bg-emerald-600' : 'border-zinc-800 bg-zinc-900/80'
              }`}
            >
              <Text className={`text-xs font-bold ${active ? 'text-white' : 'text-zinc-400'}`}>{pill.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <TrendingHashtags />
    </>
  );

  // Memoized — same FlatList perf pitfall as QuotesScreen.tsx/ProfileTabs.tsx: an
  // unmemoized renderItem forces every on-screen row to reconcile on any unrelated
  // re-render (e.g. isLoading toggling for the footer spinner).
  const renderItem = useCallback(({ item }: { item: Post }) => <PostCardReadOnly post={item} />, []);

  const empty = isLoading ? (
    <FeedSkeleton />
  ) : (
    <View className="items-center rounded-2xl border border-zinc-800/50 bg-zinc-900/30 py-16">
      <Text className="mb-3 text-4xl">📭</Text>
      <Text className="text-sm font-bold text-zinc-300">{strings.noPostsFound}</Text>
      <Text className="mt-1 text-xs text-zinc-550">{strings.beFirstToShare}</Text>
    </View>
  );

  return (
    <FlatList
      data={posts}
      keyExtractor={(item) => `post-${item.id}`}
      renderItem={renderItem}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      ItemSeparatorComponent={() => <View className="h-4" />}
      onEndReached={handleEndReached}
      onEndReachedThreshold={0.5}
      ListFooterComponent={
        isLoading && posts.length > 0 ? (
          <View className="py-6">
            <ActivityIndicator size="small" color="#10b981" />
          </View>
        ) : undefined
      }
      contentContainerStyle={{ padding: 16, paddingBottom: bottomInset + 16 }}
      className="bg-zinc-950"
      onScroll={onScroll}
      scrollEventThrottle={16}
    />
  );
}
