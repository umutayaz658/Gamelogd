import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import { mutate } from 'swr';

import { Image } from '@/components/ui/Image';
import Avatar from '@/components/ui/Avatar';
import { useReplyModal } from '@/context/ReplyModalContext';
import { strings } from '@/lib/strings';
import { formatHandle, getImageUrl, getRelativeTime, resolveAuthorDisplay } from '@/lib/utils';
import PostCardReadOnly from '@/components/feed/PostCardReadOnly';
import ReviewCardReadOnly from '@/components/feed/ReviewCardReadOnly';
import PostMediaGrid, { GridMediaItem } from '@/components/feed/PostMediaGrid';
import PostComposerForm from '@/components/composer/PostComposerForm';
import { FeedItem, Post, Review } from '@/types';

function isReviewItem(item: FeedItem): item is Review {
  return item.type === 'review';
}

// Mirrors web's ReplyModal.tsx's own local getQuotedMediaItems — duplicated rather than
// imported from PostCardReadOnly.tsx's unexported helper of the same shape, same as web
// duplicates it from PostCard.tsx's getPostMediaItems. Only ever called with a Post
// (Review has no media fields).
function getQuotedMediaItems(item: Post): GridMediaItem[] {
  if (item.media && item.media.length > 0) {
    return item.media.map((m) => ({ url: getImageUrl(m.file), type: m.media_type }));
  }
  if (item.media_file || item.image) {
    return [{ url: getImageUrl(item.media_file || item.image || ''), type: item.media_type === 'video' ? 'video' : 'image' }];
  }
  if (item.gif_url) {
    return [{ url: item.gif_url, type: 'image' }];
  }
  return [];
}

// Port of frontend/src/components/ReplyModal.tsx (Faz 3 Grup E step 21) — the modal
// behind every card's reply/quote button. Reuses PostComposerForm as the shared form body
// (Faz 3 decision 6): this component only supplies the mode-specific chrome around it —
// the dimmed, non-interactive target-item preview (reply mode) or the embedded quoted-
// item mini-card (quote mode, built inline below rather than as its own file, matching
// web's ReplyModal.tsx keeping this logic local to itself too).
export default function ReplyQuoteModal() {
  const { isOpen, activeItem: rawActiveItem, mode, closeReplyModal } = useReplyModal();
  // Reply/quote is never triggered from a News card (no such UI exists on either
  // platform) — mirrors web's ReplyModal.tsx narrowing its own activeItem the same way.
  const liveActiveItem = rawActiveItem as (Post | Review) | null;

  // closeReplyModal() clears activeItem in the same tick it flips isOpen to false (mode
  // is left alone, so that one's always safe to read directly below) — returning null
  // right then (as PostModal.tsx does) would unmount this whole subtree, including the
  // heavy target-item preview card, synchronously, competing with the Modal's own native
  // slide-down animation for the JS thread and reading as a stutter right as it closes.
  // Holding onto the last real item here instead means only `visible` flips to false; the
  // content already on screen stays mounted and slides away intact, and gets torn down
  // for real only the next time this opens with a new item. Adjusted during render (not
  // an effect, see https://react.dev/learn/you-might-not-need-an-effect), same pattern as
  // PostCardReadOnly's prevPost/EditProfileModal's wasVisible resync.
  const [lastItem, setLastItem] = useState<(Post | Review) | null>(null);
  if (liveActiveItem && liveActiveItem !== lastItem) {
    setLastItem(liveActiveItem);
  }

  // Mirrors the same idea on the way in: the target-item preview is a full PostCardReadOnly/
  // ReviewCardReadOnly (RepostMenu + 2 ImageViewerModals + media grid all mount with it) —
  // rendering that synchronously in the same frame the modal starts its slide-up animation
  // is what made *opening* this (unlike the much lighter PostModal) stutter too. Deferring
  // it until the native modal has actually finished presenting (onShow) lets the slide
  // animation itself run on an otherwise-idle frame first.
  const [contentReady, setContentReady] = useState(false);
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (!isOpen) setContentReady(false);
  }

  const activeItem = liveActiveItem ?? lastItem;

  if (!activeItem) return null;

  const isReview = isReviewItem(activeItem);
  const parentType: 'post' | 'review' = isReview ? 'review' : 'post';

  const handleSuccess = () => {
    // No shared global feed store on mobile (unlike web's FeedContext) — revalidating
    // every already-fetched feed/posts/reviews key by prefix gets the same result
    // (wherever the new reply/quote belongs shows up without a manual refresh), simpler
    // plumbing. Mirrors PostModal.tsx's identical fix for post creation.
    mutate((key: unknown) => typeof key === 'string' && (key.startsWith('/feed/') || key.startsWith('/posts/') || key.startsWith('/reviews/')));
    closeReplyModal();
  };

  // Reviews have no author_details/project identity concept, so they always fall back
  // to the reviewing user — mirrors web's quotedAuthor logic exactly.
  const quotedAuthor = !isReview ? resolveAuthorDisplay(activeItem as Post) : null;
  const quotedMediaItems = !isReview ? getQuotedMediaItems(activeItem as Post) : [];
  const quotedDisplayName = quotedAuthor ? quotedAuthor.name : activeItem.user.real_name || activeItem.user.username;
  const quotedAvatar = quotedAuthor ? quotedAuthor.avatar : activeItem.user.avatar;

  return (
    <Modal
      visible={isOpen}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={closeReplyModal}
      onShow={() => setContentReady(true)}
    >
      <View className="flex-1 bg-black">
        <View className="flex-row items-center justify-between border-b border-zinc-800 px-4 py-3">
          <Pressable onPress={closeReplyModal} className="rounded-full p-2">
            <X size={20} color="#a1a1aa" />
          </Pressable>
          <Text className="font-bold text-white">
            {mode === 'quote' ? (isReview ? strings.quoteReview : strings.quotePost) : strings.reply}
          </Text>
          <View className="w-9" />
        </View>

        <ScrollView className="flex-1" contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
          {/* Target Item (Context) — reply mode only, mirrors web's pointer-events-none
              reference card. `interactive={false}` disables navigation/like/repost/
              bookmark/vote/image-lightbox on the cards themselves — unlike web's CSS
              trick this doesn't touch video at all (expo-video's own controls live in a
              separate component untouched by this prop), so video keeps playing.
              Gated on contentReady (see above) so mounting it doesn't compete with the
              modal's own opening animation. */}
          {mode !== 'quote' && contentReady && (
            <View style={{ opacity: 0.8 }} className="mb-4">
              {isReview ? (
                <ReviewCardReadOnly review={activeItem as Review} interactive={false} />
              ) : (
                <PostCardReadOnly post={activeItem as Post} interactive={false} />
              )}
            </View>
          )}

          <PostComposerForm
            parentId={activeItem.id}
            parentType={parentType}
            mode={mode}
            submitLabel={mode === 'quote' ? strings.post : strings.reply}
            placeholder={mode === 'quote' ? strings.addComment : strings.postYourReply}
            replyingToUsername={mode !== 'quote' ? activeItem.user.username : undefined}
            onSuccess={handleSuccess}
            quotedPreview={
              mode === 'quote' ? (
                <View className="gap-2 rounded-xl border border-zinc-800 bg-zinc-950/45 p-3">
                  <View className="flex-row flex-wrap items-center gap-2">
                    <Avatar uri={getImageUrl(quotedAvatar, quotedDisplayName)} className="h-5 w-5 rounded-full bg-zinc-800" />
                    <Text className="text-xs font-bold text-white">{quotedDisplayName}</Text>
                    {(!quotedAuthor || quotedAuthor.type === 'user') && (
                      <Text className="text-xs text-zinc-500">{formatHandle(activeItem.user.username.toLowerCase())}</Text>
                    )}
                    <Text className="text-xs text-zinc-600">·</Text>
                    <Text className="text-xs text-zinc-500">{getRelativeTime(activeItem.timestamp)}</Text>
                  </View>

                  {isReview ? (
                    // Was missing the game itself entirely (just rating + text) — mirrors
                    // PostCardReadOnly.tsx's own quoted-review embed (its
                    // post.repost_review_details block) instead, so quoting a review
                    // actually shows which game it's about. Same gap existed on web.
                    <View className="flex-row gap-3">
                      {(activeItem as Review).game.cover_image && (
                        <Image
                          source={{ uri: getImageUrl((activeItem as Review).game.cover_image) }}
                          className="h-[72px] w-12 rounded-md bg-zinc-800"
                          contentFit="cover"
                        />
                      )}
                      <View className="flex-1">
                        <Text numberOfLines={1} className="mb-0.5 text-xs font-bold text-white">
                          {(activeItem as Review).game.title}
                        </Text>
                        <Text className="mb-1 text-xs font-bold text-emerald-500">
                          {strings.logged} {(activeItem as Review).rating}/10
                        </Text>
                        {(activeItem as Review).contains_spoilers ? (
                          <Text className="text-xs italic text-zinc-500">{strings.spoilers}</Text>
                        ) : (
                          <Text numberOfLines={3} className="text-xs leading-relaxed text-zinc-300">
                            {activeItem.content || strings.noReviewWritten}
                          </Text>
                        )}
                      </View>
                    </View>
                  ) : (
                    <View>
                      {!!(activeItem as Post).title && (
                        <Text className="mb-1 text-sm font-bold text-white">{(activeItem as Post).title}</Text>
                      )}
                      <Text numberOfLines={3} className="text-xs leading-relaxed text-zinc-300">
                        {activeItem.content}
                      </Text>
                      {quotedMediaItems.length > 0 && <PostMediaGrid items={quotedMediaItems} compact />}
                    </View>
                  )}
                </View>
              ) : undefined
            }
          />
        </ScrollView>
      </View>
    </Modal>
  );
}
