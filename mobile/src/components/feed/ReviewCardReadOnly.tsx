import { ComponentRef, useRef, useState } from 'react';
import { Dimensions, Pressable, Text, View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { router } from 'expo-router';
import { Bookmark, Check, EyeOff, Heart, MessageCircle, MoreHorizontal, RefreshCw, Repeat2, Share2 } from 'lucide-react-native';

import { Image } from '@/components/ui/Image';
import Avatar from '@/components/ui/Avatar';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import ReportModal from '@/components/modals/ReportModal';
import { Review } from '@/types';
import { formatCount, formatHandle, getAbsoluteDateTime, getImageUrl, getRatingColor, getRelativeTime } from '@/lib/utils';
import { strings } from '@/lib/strings';
import api from '@/lib/api';
import { removeFeedItem, removeFromBookmarksCache, syncLikeBookmarkCaches } from '@/lib/feedSync';
import { useAuth } from '@/context/AuthContext';
import { useAuthGate } from '@/context/AuthGateContext';
import { useToast } from '@/context/ToastContext';
import { useReplyModalActions } from '@/context/ReplyModalContext';
import PostOverflowMenu from './PostOverflowMenu';
import RepostMenu from './RepostMenu';
import ShareMenu from './ShareMenu';
import StarRating from './StarRating';

interface ReviewCardReadOnlyProps {
  review: Review;
  showAbsoluteTimestamp?: boolean;
  repostedBy?: { name: string };
  /** When this card IS the review detail screen's own focused review — disables the
   * card-wide tap-to-navigate, same reasoning as PostCardReadOnly's isDetailView. */
  isDetailView?: boolean;
  /** False when shown purely as reference — the reply target preview inside
   * ReplyQuoteModal (Faz 3 Grup E step 21). See PostCardReadOnly.tsx's identical prop
   * for the full reasoning (mirrors web's `pointer-events-none` wrapper there). */
  interactive?: boolean;
}

function PlaythroughOrdinal(n: number): string {
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

// Read-only port of frontend/src/components/ReviewCard.tsx — full visual parity (avatar,
// game cover, proportional star rating, platforms/badges rows, comment). Reply/repost/
// like/bookmark, the overflow menu (delete/not-interested/mute/block/report), and the
// Share menu (Copy Link + Share Via, Faz 3 decision 7) are all wired (Grup B/F).
// Faz 2 decision 1 wired the author avatar+name/handle to /<username> and the game cover+title to
// /games/<id>. Faz 3 decision 3 now also wires the card body itself to the review's own
// detail page. Spoiler content stays permanently blurred — no toggle is wired up, and
// defaulting to *visible* would leak spoiler content, the opposite of the bug this same
// component's logic was written to prevent on web.
export default function ReviewCardReadOnly({ review, showAbsoluteTimestamp, repostedBy, isDetailView, interactive = true }: ReviewCardReadOnlyProps) {
  const ratingColor = getRatingColor(Number(review.rating));
  const { user } = useAuth();
  const { requireAuth } = useAuthGate();
  const { openReplyModal, openQuoteModal } = useReplyModalActions();
  const toast = useToast();

  const [isLiked, setIsLiked] = useState(review.is_liked_by_user || false);
  const [likesCount, setLikesCount] = useState(review.likes_count || 0);
  const [isBookmarked, setIsBookmarked] = useState(review.is_bookmarked || false);
  const repostTriggerRef = useRef<ComponentRef<typeof View>>(null);
  const [repostMenuVisible, setRepostMenuVisible] = useState(false);
  const [repostMenuAnchor, setRepostMenuAnchor] = useState<{ top: number; left: number } | null>(null);
  const overflowTriggerRef = useRef<ComponentRef<typeof View>>(null);
  const [overflowMenuVisible, setOverflowMenuVisible] = useState(false);
  const [overflowMenuAnchor, setOverflowMenuAnchor] = useState<{ top: number; right: number } | null>(null);
  const [confirmDeleteVisible, setConfirmDeleteVisible] = useState(false);
  const [confirmBlockVisible, setConfirmBlockVisible] = useState(false);
  const [reportModalVisible, setReportModalVisible] = useState(false);
  const shareTriggerRef = useRef<ComponentRef<typeof View>>(null);
  const [shareMenuVisible, setShareMenuVisible] = useState(false);
  const [shareMenuAnchor, setShareMenuAnchor] = useState<{ top: number; right: number } | null>(null);

  // Re-sync optimistic UI state from the review prop whenever a new review object
  // arrives (e.g. a feed refetch), same pattern as PostCardReadOnly/web's ReviewCard.tsx.
  const [prevReview, setPrevReview] = useState(review);
  if (review !== prevReview) {
    setPrevReview(review);
    setIsLiked(review.is_liked_by_user || false);
    setLikesCount(review.likes_count || 0);
    setIsBookmarked(review.is_bookmarked || false);
  }

  const openRepostMenu = () => {
    // Gated here, not inside the menu's own actions — an anonymous user should never
    // see the Quote/View Quotes options at all, matching PostCardReadOnly's identical fix.
    if (requireAuth('repost')) return;
    repostTriggerRef.current?.measureInWindow((x, y, _width, height) => {
      setRepostMenuAnchor({ top: y + height + 4, left: x });
      setRepostMenuVisible(true);
    });
  };

  // Mirrors web's ReviewCard.tsx: always fires, same as PostCardReadOnly's handleReply.
  const handleReply = () => {
    if (requireAuth('reply')) return;
    openReplyModal({ ...review, type: 'review' });
  };

  // No requireAuth check here — reachable only via RepostMenu, which openRepostMenu
  // above already gates before the menu (and so this) can ever appear. Review has no
  // direct/content-less repost toggle (Faz 3 karar 14), so there's no handleRepostToggle
  // here, unlike PostCardReadOnly.
  const handleQuote = () => {
    openQuoteModal({ ...review, type: 'review' });
  };

  const openOverflowMenu = () => {
    overflowTriggerRef.current?.measureInWindow((x, y, width, height) => {
      // See PostCardReadOnly's identical fix: web's dropdown hugs the trigger button's
      // own right edge (`absolute right-0` inside a `relative` wrapper around the
      // button), not the screen's — `right: 0` here was anchoring to the screen edge.
      setOverflowMenuAnchor({ top: y + height + 4, right: Dimensions.get('window').width - (x + width) });
      setOverflowMenuVisible(true);
    });
  };

  const openShareMenu = () => {
    shareTriggerRef.current?.measureInWindow((x, y, width, height) => {
      setShareMenuAnchor({ top: y + height + 4, right: Dimensions.get('window').width - (x + width) });
      setShareMenuVisible(true);
    });
  };

  // Opens ConfirmDialog rather than deleting directly — confirmDelete below is its
  // onConfirm.
  const requestDelete = () => setConfirmDeleteVisible(true);

  const confirmDelete = async () => {
    try {
      await api.delete(`/reviews/${review.id}/`);
      removeFeedItem('review', review.id);
    } catch {
      toast.error(strings.failedToDeleteReview);
    }
  };

  const handleNotInterested = async () => {
    if (requireAuth('generic')) return;
    try {
      await api.post(`/reviews/${review.id}/not-interested/`);
      toast.success(strings.notInterestedConfirmed);
    } catch {
      toast.error(strings.failedToMarkNotInterested);
    }
  };

  const handleMuteAuthor = async () => {
    if (requireAuth('generic')) return;
    try {
      await api.post(`/users/${review.user.username}/mute/`);
      toast.success(strings.muteUser);
    } catch {
      toast.error(strings.failedToUpdateMuteStatus);
    }
  };

  // Opens ConfirmDialog rather than blocking directly — confirmBlock below is its
  // onConfirm. Mirrors web's own requireAuth('generic') gate on this specific action.
  const requestBlock = () => {
    if (requireAuth('generic')) return;
    setConfirmBlockVisible(true);
  };

  const confirmBlock = async () => {
    try {
      await api.post(`/users/${review.user.username}/block/`);
      removeFeedItem('review', review.id);
    } catch {
      toast.error(strings.failedToUpdateBlockStatus);
    }
  };

  const requestReport = () => {
    if (requireAuth('generic')) return;
    setReportModalVisible(true);
  };

  const handleViewQuotes = () => router.push(`/${review.user.username}/review/${review.id}/quotes` as never);

  const handleLike = async () => {
    if (requireAuth('like')) return;
    const wasLiked = isLiked;
    const nextLiked = !wasLiked;
    const nextCount = Math.max(0, wasLiked ? likesCount - 1 : likesCount + 1);
    setIsLiked(nextLiked);
    setLikesCount(nextCount);
    syncLikeBookmarkCaches('review', review.id, { is_liked_by_user: nextLiked, likes_count: nextCount });
    try {
      await api.post('/likes/', { review: review.id });
    } catch {
      setIsLiked(wasLiked);
      setLikesCount(likesCount);
      syncLikeBookmarkCaches('review', review.id, { is_liked_by_user: wasLiked, likes_count: likesCount });
    }
  };

  const handleBookmark = async () => {
    if (requireAuth('bookmark')) return;
    const wasBookmarked = isBookmarked;
    const nextBookmarked = !wasBookmarked;
    setIsBookmarked(nextBookmarked);
    syncLikeBookmarkCaches('review', review.id, { is_bookmarked: nextBookmarked });
    try {
      await api.post('/bookmarks/', { review: review.id });
      // Only after the server confirms the removal — unlike the optimistic flag flip
      // above, this one isn't reversible without re-fetching, so it waits for success.
      if (wasBookmarked) removeFromBookmarksCache('review', review.id);
    } catch {
      setIsBookmarked(wasBookmarked);
      syncLikeBookmarkCaches('review', review.id, { is_bookmarked: wasBookmarked });
    }
  };

  return (
    <Pressable
      className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4"
      onPress={!interactive || isDetailView ? undefined : () => router.push(`/${review.user.username}/review/${review.id}` as never)}
    >
      {repostedBy && (
        <View className="mb-2 flex-row items-center gap-2 pl-12">
          <Repeat2 size={14} color="#71717a" />
          <Text className="text-xs font-bold text-zinc-500">{repostedBy.name} reposted</Text>
        </View>
      )}

      <View className="flex-row gap-4">
        {/* self-start: without it, this Pressable stretches to the row's full height
            (flex default align-items: stretch), making the empty space below the avatar
            tappable too and swallowing taps meant for the card body underneath it. */}
        <Pressable
          disabled={!interactive}
          onPress={() => router.push(`/${review.user.username}` as never)}
          className="self-start"
        >
          <Avatar
            uri={getImageUrl(review.user.avatar, review.user.real_name || review.user.username)}
            className="h-10 w-10 rounded-full bg-zinc-800"
          />
        </Pressable>

        <View className="flex-1">
          {/* justify-between row: name-group on the left, 3-dot overflow on the right —
              see PostCardReadOnly.tsx's identical block for why the name-group stays
              sized to its own content instead of flex-1. */}
          <View className="mb-2 flex-row items-center justify-between gap-2">
            <Pressable
              disabled={!interactive}
              onPress={() => router.push(`/${review.user.username}` as never)}
              className="shrink flex-row items-center gap-1.5 self-start"
            >
              <Text numberOfLines={1} className="shrink font-bold text-white">
                {review.user.real_name || review.user.username}
              </Text>
              <Text numberOfLines={1} className="shrink text-sm text-zinc-500">
                {formatHandle(review.user.username.toLowerCase())}
              </Text>
              <Text className="text-sm text-zinc-700">•</Text>
              <Text className="flex-shrink-0 text-sm text-zinc-500">
                {showAbsoluteTimestamp ? getAbsoluteDateTime(review.timestamp) : getRelativeTime(review.timestamp)}
              </Text>
            </Pressable>

            <View ref={overflowTriggerRef} collapsable={false}>
              <Pressable onPress={!interactive ? undefined : openOverflowMenu} className="-mr-1 -mt-1 rounded-full p-1">
                <MoreHorizontal size={16} color="#71717a" />
              </Pressable>
            </View>
          </View>

          {/* Only the cover image and the title navigate to the game — not a Pressable
              wrapping the whole row, which would also swallow taps on the rating/
              platform/badge rows below (those should fall through to the card-wide
              Pressable and open the review detail instead). */}
          <View className="mb-3 flex-row gap-4">
            {/* w-24/h-36 (96x144, a 2:3 ratio) — mirrors frontend/src/components/
                ReviewCard.tsx:347's `w-24 aspect-[2/3]` exactly. This is bigger than the
                64x96 cover used for a review QUOTED inside a post's mini-embed
                (PostCardReadOnly's own repost_review_details block) — those are two
                deliberately different sizes on web itself, not the same value twice. */}
            <Pressable disabled={!interactive} onPress={() => router.push(`/games/${review.game.id}` as never)}>
              <View className="h-36 w-24 overflow-hidden rounded-md bg-zinc-800">
                {review.game.cover_image && (
                  <Image source={{ uri: getImageUrl(review.game.cover_image) }} className="h-full w-full" contentFit="cover" />
                )}
              </View>
            </Pressable>

            <View className="flex-1">
              <Pressable disabled={!interactive} onPress={() => router.push(`/games/${review.game.id}` as never)} className="self-start">
                <Text numberOfLines={1} className="mb-1 text-lg font-bold leading-tight text-white">
                  {review.game.title}
                </Text>
              </Pressable>

              {/* Playtime sits on its own line below the stars — mirrors web's mobile-only
                  behavior (ReviewCard.tsx's `basis-full h-0 sm:hidden` wrap-forcer); the
                  app is always "mobile" so this card never needs the desktop inline variant. */}
              <View className="mb-2 gap-2">
                <View className="flex-row items-center gap-1">
                  <StarRating rating={Number(review.rating)} color={ratingColor} />
                  <Text style={{ color: ratingColor }} className="text-sm font-bold">
                    {Number(review.rating).toFixed(1)}
                  </Text>
                </View>
                {review.playtime_hours != null && review.playtime_hours > 0 && (
                  <Text className="text-sm font-medium text-zinc-500">
                    {Number.isInteger(review.playtime_hours) ? review.playtime_hours : review.playtime_hours.toFixed(1)}h
                  </Text>
                )}
              </View>

              {review.platforms && review.platforms.length > 0 && (
                // nestedScrollEnabled — this card sits inside a FlatList (feed/profile/
                // detail screens); without it, Android lets the outer vertical list
                // claim the gesture, and this horizontal row never scrolls at all.
                <ScrollView horizontal showsHorizontalScrollIndicator={false} nestedScrollEnabled className="mb-2">
                  {/* items-center — without it, every pill stretches to match the
                      row's cross-axis (RN's default alignItems is 'stretch', unlike
                      web's own `items-center` on this same row), making them look like
                      oversized boxes around unchanged small text. */}
                  <View className="flex-row items-center gap-2">
                    {review.platforms.map((platform) => (
                      <View key={platform} className="rounded border border-zinc-500/20 bg-zinc-500/10 px-2 py-0.5">
                        <Text className="text-xs font-bold text-zinc-400">{platform}</Text>
                      </View>
                    ))}
                  </View>
                </ScrollView>
              )}

              <ScrollView horizontal showsHorizontalScrollIndicator={false} nestedScrollEnabled>
                <View className="flex-row items-center gap-2">
                  {!!review.playthrough_number && review.playthrough_number > 1 && (
                    <View className="flex-row items-center gap-1 rounded border border-purple-500/20 bg-purple-500/10 px-2 py-0.5">
                      <RefreshCw size={12} color="#c084fc" />
                      <Text className="text-xs font-bold text-purple-400">
                        {PlaythroughOrdinal(review.playthrough_number)} {strings.playthrough}
                      </Text>
                    </View>
                  )}
                  {review.is_liked && (
                    <View className="flex-row items-center gap-1 rounded border border-pink-500/20 bg-pink-500/10 px-2 py-0.5">
                      <Heart size={12} color="#ec4899" fill="#ec4899" />
                      <Text className="text-xs font-bold text-pink-500">{strings.liked}</Text>
                    </View>
                  )}
                  {review.is_completed && (
                    <View className="flex-row items-center gap-1 rounded border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5">
                      <Check size={12} color="#10b981" />
                      <Text className="text-xs font-bold text-emerald-500">{strings.completed}</Text>
                    </View>
                  )}
                  {review.contains_spoilers && (
                    <View className="flex-row items-center gap-1 rounded border border-amber-500/20 bg-amber-500/10 px-2 py-0.5">
                      <EyeOff size={12} color="#f59e0b" />
                      <Text className="text-xs font-bold text-amber-500">{strings.spoilers}</Text>
                    </View>
                  )}
                </View>
              </ScrollView>
            </View>
          </View>

          {review.contains_spoilers ? (
            // RN's <Text> has no CSS-style blur filter (unlike web's blur-sm) and no
            // toggle is wired up in Phase 1 (decision 4) — showing a placeholder instead
            // of the real content is the safe choice; defaulting to *visible* would leak
            // spoilers, the exact bug this logic exists to prevent on web.
            <Text className="mb-3 italic leading-relaxed text-zinc-500">Contains spoilers — hidden.</Text>
          ) : !!review.content && (
            <Text className="mb-3 leading-relaxed text-zinc-300">{review.content}</Text>
          )}

          {/* See PostCardReadOnly.tsx's identical action row for why each icon gets its
              own rounded-full p-2 wrapper instead of just hitSlop. */}
          <View className="flex-row items-center justify-between border-t border-zinc-800/50 pt-3">
            <View className="flex-1 flex-row items-center justify-between">
              <Pressable onPress={!interactive ? undefined : handleReply} className="flex-row items-center gap-2">
                <View className="rounded-full p-2">
                  <MessageCircle size={16} color="#71717a" />
                </View>
                <Text className="text-sm text-zinc-500">{formatCount(review.replies_count || 0)}</Text>
              </Pressable>
              <View ref={repostTriggerRef} collapsable={false}>
                <Pressable onPress={!interactive ? undefined : openRepostMenu} className="flex-row items-center gap-2">
                  <View className="rounded-full p-2">
                    <Repeat2 size={16} color="#71717a" />
                  </View>
                  <Text className="text-sm text-zinc-500">{formatCount(review.reposts_count || 0)}</Text>
                </Pressable>
              </View>
              <Pressable onPress={!interactive ? undefined : handleLike} className="flex-row items-center gap-2">
                <View className="rounded-full p-2">
                  <Heart size={16} color={isLiked ? '#ec4899' : '#71717a'} fill={isLiked ? '#ec4899' : 'none'} />
                </View>
                <Text className={`text-sm ${isLiked ? 'text-pink-500' : 'text-zinc-500'}`}>{formatCount(likesCount)}</Text>
              </Pressable>
              <View ref={shareTriggerRef} collapsable={false}>
                <Pressable onPress={!interactive ? undefined : openShareMenu} className="rounded-full p-2">
                  <Share2 size={16} color="#71717a" />
                </Pressable>
              </View>
            </View>
            <Pressable onPress={!interactive ? undefined : handleBookmark} style={{ marginLeft: 4 }}>
              <View className="rounded-full p-2">
                <Bookmark size={16} color={isBookmarked ? '#10b981' : '#71717a'} fill={isBookmarked ? '#10b981' : 'none'} />
              </View>
            </Pressable>
          </View>
        </View>
      </View>
      <RepostMenu
        visible={repostMenuVisible}
        onClose={() => setRepostMenuVisible(false)}
        anchor={repostMenuAnchor}
        kind="review"
        onQuote={handleQuote}
        onViewQuotes={handleViewQuotes}
      />
      <PostOverflowMenu
        visible={overflowMenuVisible}
        onClose={() => setOverflowMenuVisible(false)}
        anchor={overflowMenuAnchor}
        kind="review"
        isOwnContent={!!user && user.username === review.user.username}
        authorIsUser
        onDelete={requestDelete}
        onNotInterested={handleNotInterested}
        onMuteAuthor={handleMuteAuthor}
        onBlockAuthor={requestBlock}
        onReport={requestReport}
      />
      <ConfirmDialog
        visible={confirmDeleteVisible}
        onClose={() => setConfirmDeleteVisible(false)}
        onConfirm={confirmDelete}
        title={strings.deleteReview}
        message={strings.deleteReviewConfirm}
        confirmText={strings.delete}
        isDanger
      />
      <ConfirmDialog
        visible={confirmBlockVisible}
        onClose={() => setConfirmBlockVisible(false)}
        onConfirm={confirmBlock}
        title={strings.block}
        message={strings.areYouSureBlockUser.replace('{username}', review.user.username)}
        confirmText={strings.block}
        isDanger
      />
      <ReportModal
        visible={reportModalVisible}
        onClose={() => setReportModalVisible(false)}
        targetType="review"
        targetId={review.id}
      />
      <ShareMenu
        visible={shareMenuVisible}
        onClose={() => setShareMenuVisible(false)}
        anchor={shareMenuAnchor}
        url={`${process.env.EXPO_PUBLIC_WEB_URL}/${review.user.username}/review/${review.id}`}
        itemType="review"
        itemId={review.id}
        title={`${review.user.username}'s log of ${review.game.title}`}
      />
    </Pressable>
  );
}
