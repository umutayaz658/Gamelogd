import { useCallback, useMemo } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import useSWR, { mutate as globalMutate } from 'swr';
import { ArrowLeft, RefreshCw } from 'lucide-react-native';

import { fetcher, unwrapList } from '@/lib/api';
import { useBottomInset } from '@/context/BottomInsetContext';
import { useHideOnScroll } from '@/lib/hooks/useHideOnScroll';
import { strings } from '@/lib/strings';
import { Post, Review } from '@/types';
import PostCardReadOnly from '@/components/feed/PostCardReadOnly';
import ReviewCardReadOnly from '@/components/feed/ReviewCardReadOnly';
import PostComposerForm from '@/components/composer/PostComposerForm';

// Faz 3 Grup D step 12 — port of frontend/src/app/[username]/review/[id]/
// ReviewDetailClient.tsx. Reviews have no parent context (they're never replies to
// something else, unlike posts), so this is StatusDetailScreen's structure minus that
// one section, plus review-specific endpoints/strings. No pagination, same reasoning as
// the status screen.
export default function ReviewDetailScreen() {
  const { id } = useLocalSearchParams<{ username: string; id: string }>();
  const bottomInset = useBottomInset();
  const onScroll = useHideOnScroll();

  const { data: review, error, isLoading, mutate } = useSWR<Review>(id ? `/reviews/${id}/` : null, fetcher);

  const repliesKey = id ? `/posts/?review_parent=${id}` : null;
  const {
    data: repliesData,
    isLoading: repliesLoading,
    mutate: mutateReplies,
  } = useSWR<Post[] | { results: Post[] }>(repliesKey, fetcher);
  const replies = unwrapList<Post>(repliesData);

  const renderReply = useCallback(({ item }: { item: Post }) => <PostCardReadOnly post={item} />, []);

  const header = useMemo(() => {
    if (!review) return undefined;
    return (
      <>
        <ReviewCardReadOnly review={review} isDetailView showAbsoluteTimestamp />

        {/* border-t here only — matches frontend's ReviewDetailClient.tsx:89
            (`border-t border-zinc-800 pt-6`), no divider below the composer. */}
        <View className="mt-4 border-t border-zinc-800 pt-6">
          <View className="mb-4">
            <PostComposerForm
              replyingToUsername={review.user.username}
              parentId={review.id}
              parentType="review"
              onSuccess={() => {
                mutateReplies();
                // See status/[id].tsx's identical comment — mirrors ReplyQuoteModal.tsx's
                // handleSuccess so a reply posted here also shows up live on the replier's
                // own profile Replies tab.
                globalMutate((key: unknown) => typeof key === 'string' && (key.startsWith('/feed/') || key.startsWith('/posts/') || key.startsWith('/reviews/')));
              }}
            />
          </View>

          {repliesLoading && (
            <View className="items-center py-6">
              <ActivityIndicator size="small" color="#10b981" />
            </View>
          )}
        </View>
      </>
    );
  }, [review, repliesLoading, mutateReplies]);

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-zinc-950">
        <ActivityIndicator size="large" color="#10b981" />
      </View>
    );
  }

  if (error || !review) {
    return (
      <View className="flex-1 items-center justify-center gap-4 bg-zinc-950 p-4">
        <Text className="text-center text-zinc-400">{error ? strings.failedToLoadReview : strings.reviewNotFound}</Text>
        {error && (
          <Pressable onPress={() => mutate()} className="flex-row items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5">
            <RefreshCw size={16} color="#ffffff" />
            <Text className="font-semibold text-white">{strings.tryAgain}</Text>
          </Pressable>
        )}
      </View>
    );
  }

  return (
    <View className="flex-1 bg-zinc-950">
      <View className="flex-row items-center gap-3 px-4 pb-2 pt-6">
        <Pressable onPress={() => router.back()} hitSlop={8} className="-ml-2 rounded-full p-2">
          <ArrowLeft size={20} color="#a1a1aa" />
        </Pressable>
        <Text className="text-xl font-bold text-white">{strings.review}</Text>
      </View>

      <FlatList
        data={replies}
        keyExtractor={(reply) => String(reply.id)}
        renderItem={renderReply}
        ListHeaderComponent={header}
        ListEmptyComponent={
          repliesLoading ? undefined : (
            <View className="items-center rounded-xl border border-dashed border-zinc-900 py-8">
              <Text className="text-center text-zinc-500">{strings.noRepliesYetShareThoughts}</Text>
            </View>
          )
        }
        ItemSeparatorComponent={() => <View className="h-4" />}
        contentContainerStyle={{ padding: 16, paddingBottom: bottomInset + 16 }}
        onScroll={onScroll}
        scrollEventThrottle={16}
      />
    </View>
  );
}
