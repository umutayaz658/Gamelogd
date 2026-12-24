import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';

import api, { unwrapList } from '@/lib/api';
import { useBottomInset } from '@/context/BottomInsetContext';
import { useHideOnScroll } from '@/lib/hooks/useHideOnScroll';
import { strings } from '@/lib/strings';
import { Post } from '@/types';
import PostCardReadOnly from './PostCardReadOnly';

interface QuotesScreenProps {
  // A quote is always a Post (it just embeds either repost_details or
  // repost_review_details) — so both the status and review quotes routes render the
  // exact same list, only the backend filter param differs. Mirrors web's single
  // QuotesClient.tsx, parameterized the same way (Faz 3 Grup D step 13).
  targetType: 'post' | 'review';
  targetId: string;
}

export default function QuotesScreen({ targetType, targetId }: QuotesScreenProps) {
  const bottomInset = useBottomInset();
  const onScroll = useHideOnScroll();
  const paramKey = targetType === 'post' ? 'quotes_of' : 'quotes_of_review';

  const [quotes, setQuotes] = useState<Post[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [hasError, setHasError] = useState(false);

  const fetchQuotes = useCallback(
    async (pageToFetch: number, reset: boolean) => {
      if (reset) setIsLoading(true);
      else setIsLoadingMore(true);
      try {
        const res = await api.get('/posts/', { params: { [paramKey]: targetId, page: pageToFetch } });
        const data = res.data;
        const results = unwrapList<Post>(data);
        setQuotes((prev) => (reset ? results : [...prev, ...results]));
        setHasMore(Array.isArray(data) ? false : !!data.next);
        setHasError(false);
      } catch {
        if (reset) setQuotes([]);
        setHasMore(false);
        setHasError(true);
      } finally {
        if (reset) setIsLoading(false);
        else setIsLoadingMore(false);
      }
    },
    [paramKey, targetId]
  );

  // Resets page/hasMore synchronously during render when the target changes (adjust-
  // state-during-render pattern, same as PostCardReadOnly's prevPost resync) — avoids
  // the "setState directly in an effect" lint error that a plain reset-then-fetch effect
  // would trigger. The actual fetch is the one real side effect, left in its own effect.
  const resetKey = `${paramKey}:${targetId}`;
  const [prevResetKey, setPrevResetKey] = useState(resetKey);
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    setPage(1);
    setHasMore(true);
  }

  // Deferred via setTimeout rather than called directly — same precedent as
  // useGameSearch.ts: fetchQuotes's own setIsLoading(true) at its top is a synchronous
  // setState call, which the set-state-in-effect lint rule flags if reachable straight
  // from the effect body, even through a local callback reference.
  useEffect(() => {
    const timeout = setTimeout(() => fetchQuotes(1, true), 0);
    return () => clearTimeout(timeout);
  }, [fetchQuotes]);

  const loadMore = () => {
    if (!hasMore || isLoading || isLoadingMore) return;
    const nextPage = page + 1;
    setPage(nextPage);
    fetchQuotes(nextPage, false);
  };

  // Memoized — this card list sits inside a FlatList, same perf pitfall as
  // ProfileTabs.tsx (unmemoized renderItem forces every on-screen row to reconcile on
  // any unrelated re-render, e.g. isLoadingMore toggling for the footer spinner).
  const renderItem = useCallback(({ item }: { item: Post }) => <PostCardReadOnly post={item} />, []);

  return (
    <View className="flex-1 bg-zinc-950">
      <View className="flex-row items-center gap-3 px-4 pb-2 pt-6">
        <Pressable onPress={() => router.back()} hitSlop={8} className="-ml-2 rounded-full p-2">
          <ArrowLeft size={20} color="#a1a1aa" />
        </Pressable>
        <Text className="text-xl font-bold text-white">{strings.quotes}</Text>
      </View>

      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#10b981" />
        </View>
      ) : (
        <FlatList
          data={quotes}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          ListEmptyComponent={
            <View className="items-center py-8">
              <Text className="text-zinc-500">{hasError ? strings.failedToLoadQuotes : strings.noQuotesYet}</Text>
            </View>
          }
          ListFooterComponent={
            isLoadingMore ? (
              <View className="items-center py-6">
                <ActivityIndicator size="small" color="#10b981" />
              </View>
            ) : undefined
          }
          ItemSeparatorComponent={() => <View className="h-4" />}
          contentContainerStyle={{ padding: 16, paddingBottom: bottomInset + 16 }}
          onScroll={onScroll}
          scrollEventThrottle={16}
        />
      )}
    </View>
  );
}
