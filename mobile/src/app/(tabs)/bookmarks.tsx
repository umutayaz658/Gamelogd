import { useCallback } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { AlertTriangle, Bookmark, RefreshCw } from 'lucide-react-native';
import useSWR from 'swr';

import api from '@/lib/api';
import { useBottomInset } from '@/context/BottomInsetContext';
import { useHideOnScroll } from '@/lib/hooks/useHideOnScroll';
import { strings } from '@/lib/strings';
import { FeedItem, News, Post, Review } from '@/types';
import FeedItemCard, { getFeedItemKey } from '@/components/feed/Feed';
import FeedSkeleton from '@/components/feed/FeedSkeleton';

interface BookmarkEntry {
  id: number;
  post_details: Post | null;
  review_details: Review | null;
  news_details: News | null;
}

function toFeedItem(entry: BookmarkEntry): FeedItem | null {
  if (entry.post_details) return { ...entry.post_details, type: 'post' };
  if (entry.review_details) return { ...entry.review_details, type: 'review' };
  if (entry.news_details) return { ...entry.news_details, type: 'news' };
  return null;
}

// Transforms into FeedItem[] right in the fetcher (rather than caching the raw
// BookmarkEntry[] and mapping on every render) so the SWR cache under this exact key
// holds plain post/review objects — the same shape every other cached list (home feed,
// profile tabs, ...) holds, which is what lets feedSync.ts's removeFromBookmarksCache
// match entries here by `id` the same way it already does elsewhere.
const bookmarksFetcher = (url: string) =>
  api.get<BookmarkEntry[]>(url).then(({ data }) => data.map(toFeedItem).filter((item): item is FeedItem => item !== null));

// Port of frontend/src/app/bookmarks/page.tsx (Faz 4 Grup E) — auth-only, no composer
// (matches web's `hideComposer`), no pagination (the backend endpoint has none either).
export default function BookmarksScreen() {
  const bottomInset = useBottomInset();
  const onScroll = useHideOnScroll();
  const { data, error, isLoading, mutate } = useSWR<FeedItem[]>('/bookmarks/', bookmarksFetcher);
  const items = data ?? [];

  const retry = useCallback(() => mutate(), [mutate]);

  const renderItem = useCallback(({ item }: { item: FeedItem }) => <FeedItemCard item={item} />, []);

  const header = (
    <View className="mb-4 flex-row items-center gap-3 border-b border-zinc-800 pb-4">
      <Bookmark size={24} color="#10b981" />
      <Text className="text-2xl font-bold text-white">{strings.bookmarks}</Text>
    </View>
  );

  const empty = isLoading ? (
    <FeedSkeleton />
  ) : error ? (
    <View className="items-center rounded-2xl border border-red-500/20 bg-red-500/10 p-4">
      <View className="mb-4 rounded-full border border-red-500/20 bg-red-500/10 p-4">
        <AlertTriangle size={32} color="#ef4444" />
      </View>
      <Text className="mb-2 text-center text-sm text-red-500">{strings.failedToLoadBookmarks}</Text>
      <Pressable onPress={retry} className="mt-2 flex-row items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5">
        <RefreshCw size={16} color="#ffffff" />
        <Text className="font-semibold text-white">{strings.tryAgain}</Text>
      </Pressable>
    </View>
  ) : (
    <View className="items-center rounded-2xl border border-zinc-800 bg-zinc-900/50 py-12">
      <Bookmark size={48} color="#52525b" style={{ marginBottom: 12, opacity: 0.2 }} />
      <Text className="text-zinc-500">{strings.noBookmarksYet}</Text>
    </View>
  );

  return (
    <FlatList
      data={items}
      keyExtractor={getFeedItemKey}
      renderItem={renderItem}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      ItemSeparatorComponent={() => <View className="h-4" />}
      contentContainerStyle={{ padding: 16, paddingBottom: bottomInset + 16 }}
      className="bg-zinc-950"
      onScroll={onScroll}
      scrollEventThrottle={16}
    />
  );
}
