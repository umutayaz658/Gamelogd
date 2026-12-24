import { ComponentRef, useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Dimensions, FlatList, Linking, Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import useSWR from 'swr';
import { ArrowLeft, Calendar, ExternalLink, Heart, MessageCircle, Share2 } from 'lucide-react-native';

import api, { fetcher, unwrapList } from '@/lib/api';
import { useAuthGate } from '@/context/AuthGateContext';
import { useBottomInset } from '@/context/BottomInsetContext';
import { useHideOnScroll } from '@/lib/hooks/useHideOnScroll';
import { strings } from '@/lib/strings';
import { getTranslatedCategory } from '@/lib/newsCategory';
import { sanitizeUrl } from '@/lib/utils';
import type { NewsDetail, Post } from '@/types';
import { Image } from '@/components/ui/Image';
import PostCardReadOnly from '@/components/feed/PostCardReadOnly';
import PostComposerForm from '@/components/composer/PostComposerForm';
import ArticleBody from '@/components/news/ArticleBody';
import ShareMenu from '@/components/feed/ShareMenu';

// Port of frontend/src/app/news/[id]/NewsDetailClient.tsx (Faz 6 Grup F step 19/20) —
// structured like ReviewDetailScreen.tsx (hero + social bar + composer as the FlatList
// header, comments as its data), since both pages share that same
// hero/actions/composer/comments-list shape. Share menu reuses ShareMenu.tsx as-is (it
// already typed itemType to include 'news' — Faz 5 decision, wired now).
export default function NewsDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { requireAuth } = useAuthGate();
  const bottomInset = useBottomInset();
  const onScroll = useHideOnScroll();

  const { data: news, isLoading, mutate } = useSWR<NewsDetail>(id ? `/news/${id}/` : null, fetcher);

  const commentsKey = id ? `/posts/?news_parent=${id}` : null;
  const { data: commentsData, isLoading: commentsLoading, mutate: mutateComments } = useSWR<Post[] | { results: Post[] }>(
    commentsKey,
    fetcher
  );
  const comments = unwrapList<Post>(commentsData);

  const renderComment = useCallback(({ item }: { item: Post }) => <PostCardReadOnly post={item} />, []);

  const [shareMenuVisible, setShareMenuVisible] = useState(false);
  const [shareMenuAnchor, setShareMenuAnchor] = useState<{ top: number; right: number } | null>(null);
  const shareTriggerRef = useRef<ComponentRef<typeof Pressable>>(null);

  const handleLike = async () => {
    if (requireAuth('like')) return;
    if (!news) return;
    const wasLiked = news.is_liked;
    const nextLiked = !wasLiked;
    const nextCount = Math.max(0, wasLiked ? news.like_count - 1 : news.like_count + 1);
    mutate({ ...news, is_liked: nextLiked, like_count: nextCount }, { revalidate: false });
    try {
      await api.post('/likes/', { news: news.id });
    } catch {
      mutate({ ...news, is_liked: wasLiked, like_count: news.like_count }, { revalidate: false });
    }
  };

  const openShareMenu = () => {
    shareTriggerRef.current?.measureInWindow((x, y, width, height) => {
      setShareMenuAnchor({ top: y + height + 4, right: Dimensions.get('window').width - (x + width) });
      setShareMenuVisible(true);
    });
  };

  const header = useMemo(() => {
    if (!news) return undefined;
    return (
      <View style={{ width: '100%' }}>
        <View className="mb-4 overflow-hidden rounded-2xl border border-zinc-800" style={{ aspectRatio: 16 / 9, width: '100%' }}>
          {news.image_url ? (
            <Image source={{ uri: news.image_url }} style={{ flex: 1 }} contentFit="cover" />
          ) : (
            <View className="flex-1 bg-zinc-800" />
          )}
          <View className="absolute left-3 top-3 rounded-full border border-white/10 bg-emerald-600/90 px-3 py-1.5">
            <Text className="text-xs font-bold uppercase tracking-wide text-white">{getTranslatedCategory(news.category)}</Text>
          </View>
        </View>

        <Text className="mb-4 text-2xl font-bold leading-tight text-white">{news.title}</Text>

        <View className="mb-4 flex-row items-center justify-between gap-3 border-b border-zinc-800 pb-6">
          <View className="flex-1 flex-row items-center gap-3">
            {!!news.source_icon && <Image source={{ uri: news.source_icon }} style={{ width: 40, height: 40, borderRadius: 20 }} />}
            <View className="flex-1">
              <Text numberOfLines={1} className="font-bold text-zinc-200">{news.source_name}</Text>
              <View className="flex-row items-center gap-1.5">
                <Calendar size={12} color="#71717a" />
                <Text className="text-xs text-zinc-500">
                  {new Date(news.pub_date).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}
                </Text>
              </View>
            </View>
          </View>
          <Pressable
            onPress={() => Linking.openURL(sanitizeUrl(news.link))}
            className="flex-row items-center gap-2 rounded-full bg-zinc-100 px-4 py-2"
          >
            <Text className="text-sm font-bold text-zinc-900">{strings.readFullArticle}</Text>
            <ExternalLink size={14} color="#18181b" />
          </Pressable>
        </View>

        <View className="mb-4">
          <ArticleBody html={news.description || ''} />
        </View>

        <View className="mb-6 flex-row items-center justify-between border-y border-zinc-800 py-3">
          <View className="flex-row items-center gap-2">
            <Pressable
              onPress={handleLike}
              className={`flex-row items-center gap-2 rounded-full px-3.5 py-2 ${news.is_liked ? 'bg-pink-500/10' : ''}`}
            >
              <Heart size={18} color={news.is_liked ? '#ec4899' : '#a1a1aa'} fill={news.is_liked ? '#ec4899' : 'transparent'} />
              <Text className={`text-sm font-medium ${news.is_liked ? 'text-pink-500' : 'text-zinc-400'}`}>{news.like_count}</Text>
            </Pressable>
            <View className="flex-row items-center gap-2 rounded-full px-3.5 py-2">
              <MessageCircle size={18} color="#a1a1aa" />
              <Text className="text-sm font-medium text-zinc-400">{comments.length}</Text>
            </View>
          </View>
          <Pressable ref={shareTriggerRef} onPress={openShareMenu} className="flex-row items-center gap-2 rounded-full px-3.5 py-2">
            <Share2 size={18} color="#a1a1aa" />
            <Text className="text-sm font-medium text-zinc-400">{strings.share}</Text>
          </Pressable>
        </View>

        <View className="mb-4 flex-row items-center gap-2">
          <MessageCircle size={18} color="#10b981" />
          <Text className="text-lg font-bold text-white">{strings.discussionTitle}</Text>
        </View>

        <View className="mb-4">
          <PostComposerForm parentId={news.id} parentType="news" onSuccess={() => mutateComments()} />
        </View>

        {commentsLoading && (
          <View className="items-center py-6">
            <ActivityIndicator size="small" color="#10b981" />
          </View>
        )}
      </View>
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [news, comments.length, commentsLoading, mutateComments]);

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-zinc-950">
        <ActivityIndicator size="large" color="#10b981" />
      </View>
    );
  }

  if (!news) {
    return (
      <View className="flex-1 items-center justify-center bg-zinc-950 p-4">
        <Text className="text-center text-zinc-400">{strings.newsNotFound}</Text>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-zinc-950">
      <View className="flex-row items-center gap-3 px-4 pb-2 pt-6">
        <Pressable onPress={() => router.back()} hitSlop={8} className="-ml-2 rounded-full p-2">
          <ArrowLeft size={20} color="#a1a1aa" />
        </Pressable>
        <Text className="text-xl font-bold text-white">{strings.back}</Text>
      </View>

      <FlatList
        data={comments}
        keyExtractor={(comment) => String(comment.id)}
        renderItem={renderComment}
        ListHeaderComponent={header}
        ListEmptyComponent={
          commentsLoading ? undefined : (
            <View className="items-center rounded-xl border border-dashed border-zinc-900 py-8">
              <Text className="text-center text-zinc-500">{strings.noCommentsYet}</Text>
            </View>
          )
        }
        ItemSeparatorComponent={() => <View className="h-4" />}
        contentContainerStyle={{ padding: 16, paddingBottom: bottomInset + 16 }}
        onScroll={onScroll}
        scrollEventThrottle={16}
      />

      <ShareMenu
        visible={shareMenuVisible}
        onClose={() => setShareMenuVisible(false)}
        anchor={shareMenuAnchor}
        url={`${process.env.EXPO_PUBLIC_WEB_URL}/news/${news.id}`}
        itemType="news"
        itemId={news.id}
        title={news.title}
      />
    </View>
  );
}
