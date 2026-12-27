import { useCallback, useMemo } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import useSWR, { mutate as globalMutate } from 'swr';
import { ArrowLeft, RefreshCw } from 'lucide-react-native';

import { fetcher, unwrapList } from '@/lib/api';
import { useBottomInset } from '@/context/BottomInsetContext';
import { useHideOnScroll } from '@/lib/hooks/useHideOnScroll';
import { strings } from '@/lib/strings';
import { Post } from '@/types';
import PostCardReadOnly from '@/components/feed/PostCardReadOnly';
import ReviewCardReadOnly from '@/components/feed/ReviewCardReadOnly';
import PostComposerForm from '@/components/composer/PostComposerForm';

// Faz 3 Grup D step 11 — port of frontend/src/app/[username]/status/[id]/
// StatusDetailClient.tsx. No pagination (the backend endpoint has none either, same as
// HomeFeed). Left/Right sidebars are desktop-only (`hidden lg:block`) — out of scope on
// mobile entirely, not a cut. One top-level FlatList (same reasoning as GameDetailScreen/
// ProfileTabs): everything above the replies is ListHeaderComponent, replies themselves
// are the FlatList's data, so a heavily-replied post doesn't mount them all into a plain
// ScrollView at once.
export default function StatusDetailScreen() {
  const { id } = useLocalSearchParams<{ username: string; id: string }>();
  const bottomInset = useBottomInset();
  const onScroll = useHideOnScroll();

  const { data: post, error, isLoading, mutate } = useSWR<Post>(id ? `/posts/${id}/` : null, fetcher);

  const repliesKey = id ? `/posts/?parent=${id}` : null;
  const {
    data: repliesData,
    isLoading: repliesLoading,
    mutate: mutateReplies,
  } = useSWR<Post[] | { results: Post[] }>(repliesKey, fetcher);
  const replies = unwrapList<Post>(repliesData);

  const renderReply = useCallback(({ item }: { item: Post }) => <PostCardReadOnly post={item} />, []);

  const header = useMemo(() => {
    if (!post) return undefined;
    const parent = post.parent_details;
    return (
      <>
        {parent &&
          (parent.type === 'review' ? (
            <View className="mb-4">
              <ReviewCardReadOnly review={parent} isDetailView />
            </View>
          ) : (
            <View className="mb-4">
              <PostCardReadOnly post={parent} isDetailView />
            </View>
          ))}

        <PostCardReadOnly post={post} isDetailView showAbsoluteTimestamp />

        {/* border-t here only — divides the composer from the focused post above it,
            matching frontend/src/app/[username]/status/[id]/StatusDetailClient.tsx:128
            (`border-t border-zinc-800 pt-6`). No divider between the composer and the
            replies below it, same as web. */}
        <View className="mt-4 border-t border-zinc-800 pt-6">
          <View className="mb-4">
            <PostComposerForm
              replyingToUsername={post.user.username}
              parentId={post.id}
              parentType="post"
              onSuccess={() => {
                mutateReplies();
                // Also revalidate any other mounted feed/posts/reviews SWR key (e.g. the
                // replier's own profile Replies tab, `/posts/?username=...`) so a reply
                // posted here shows up there live — mirrors ReplyQuoteModal.tsx's
                // handleSuccess, which this inline composer path didn't previously do.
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
  }, [post, repliesLoading, mutateReplies]);

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-zinc-950">
        <ActivityIndicator size="large" color="#10b981" />
      </View>
    );
  }

  if (error || !post) {
    return (
      <View className="flex-1 items-center justify-center gap-4 bg-zinc-950 p-4">
        <Text className="text-center text-zinc-400">{error ? strings.failedToLoadPost : strings.postNotFound}</Text>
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
        <Text className="text-xl font-bold text-white">{strings.post}</Text>
      </View>

      <FlatList
        data={replies}
        keyExtractor={(reply) => String(reply.id)}
        renderItem={renderReply}
        ListHeaderComponent={header}
        ListEmptyComponent={
          repliesLoading ? undefined : (
            <View className="items-center py-8">
              <Text className="text-zinc-500">{strings.noRepliesYet}</Text>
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
