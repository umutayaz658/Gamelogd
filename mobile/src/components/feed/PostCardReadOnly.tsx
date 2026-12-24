import { ComponentRef, useRef, useState } from 'react';
import { Dimensions, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Bookmark, Check, Heart, MessageCircle, MoreHorizontal, Repeat2, Share2 } from 'lucide-react-native';

import { Image } from '@/components/ui/Image';
import Avatar from '@/components/ui/Avatar';
import ImageViewerModal from '@/components/ui/ImageViewerModal';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import ReportModal from '@/components/modals/ReportModal';
import { AuthorDetails, Post } from '@/types';
import { formatCount, formatHandle, getAbsoluteDateTime, getImageUrl, getRelativeTime, getTimeRemaining, resolveAuthorDisplay } from '@/lib/utils';
import { strings } from '@/lib/strings';
import api from '@/lib/api';
import { removeFeedItem, removeFromBookmarksCache, syncLikeBookmarkCaches } from '@/lib/feedSync';
import { useAuth } from '@/context/AuthContext';
import { useAuthGate } from '@/context/AuthGateContext';
import { useToast } from '@/context/ToastContext';
import { useReplyModalActions } from '@/context/ReplyModalContext';
import { renderContentWithHighlights } from './contentHighlights';
import PostMediaGrid, { GridMediaItem } from './PostMediaGrid';
import PostOverflowMenu from './PostOverflowMenu';
import RepostMenu from './RepostMenu';
import ShareMenu from './ShareMenu';
import ReviewCardReadOnly from './ReviewCardReadOnly';

interface PostCardReadOnlyProps {
  post: Post;
  showAbsoluteTimestamp?: boolean;
  repostedBy?: { name: string };
  /** When this card IS the status detail screen's own focused post (or its parent
   * context card) — disables the card-wide tap-to-navigate (mirrors web's
   * `if (!isDetailView) router.push(...)`), since tapping something you're already
   * looking at shouldn't push a duplicate instance of the same screen. */
  isDetailView?: boolean;
  /** False when this card is shown purely as reference — the reply target preview
   * inside ReplyQuoteModal (Faz 3 Grup E step 21), mirrors web's `pointer-events-none`
   * wrapper there. Unlike web's CSS trick, this doesn't touch media at all: video keeps
   * working (expo-video's own controls live in a separate component, untouched by this
   * prop), and only image-lightbox taps are gated here alongside navigation/like/repost/
   * bookmark/vote — matching web's own `[&_video]:pointer-events-auto` exception, which
   * only carves out video, not images, from that same wrapper. */
  interactive?: boolean;
}

function getPostMediaItems(p: Pick<Post, 'media' | 'media_file' | 'image' | 'media_type' | 'gif_url'>): GridMediaItem[] {
  if (p.media && p.media.length > 0) {
    return p.media.map((m) => ({ url: getImageUrl(m.file), type: m.media_type }));
  }
  if (p.media_file || p.image) {
    return [{ url: getImageUrl(p.media_file || p.image || ''), type: p.media_type === 'video' ? 'video' : 'image' }];
  }
  if (p.gif_url) {
    return [{ url: p.gif_url, type: 'image' }];
  }
  return [];
}

// Faz 6: organisation/project profile screens now exist, so a devlog's author chip can
// finally route there too — `author.slug` is the org's slug (string) or the project's id
// (number) depending on `author.type`, matching each screen's own dynamic segment.
function getAuthorHref(author: AuthorDetails): string {
  if (author.type === 'organisation') return `/organisations/${author.slug}`;
  if (author.type === 'project') return `/projects/${author.slug}`;
  return `/${author.slug}`;
}

// Read-only port of frontend/src/components/PostCard.tsx — full visual parity (avatar/
// author identity incl. project-or-org authorship via resolveAuthorDisplay, media grid,
// nested quote-post/quote-review embeds, static poll bars, news-attached mini card).
// Like/reply/repost/bookmark/vote, the overflow menu (delete/not-interested/mute/block/
// report), and the Share menu (Copy Link + Share Via — Faz 3 decision 7 explicitly
// excludes Send via DM/Share Card) are all wired (Grup B/E/F). Faz 2 decision 1
// wired the author avatar+name/handle to navigate; organisation/project authors now also
// route to their own profile screens via getAuthorHref below (Faz 6 — those screens
// didn't exist before this, so only author.type === 'user' was tappable until now).
// Faz 3 decision 3 now also wires the card body itself to the post's own status page
// (`post.user.username`, not
// `author.slug` — a devlog post's *display* author can be a project/org, but its status
// URL is always keyed on the actual posting account). The nested quote-repost embeds
// (post.repost_details / post.repost_review_details below) stay un-tappable for now —
// their own navigation/media-modal wiring is Grup C step 10's job specifically.
export default function PostCardReadOnly({ post, showAbsoluteTimestamp, repostedBy, isDetailView, interactive = true }: PostCardReadOnlyProps) {
  const { user } = useAuth();
  const { requireAuth } = useAuthGate();
  const { openReplyModal, openQuoteModal } = useReplyModalActions();
  const toast = useToast();

  const [isLiked, setIsLiked] = useState(post.is_liked || false);
  const [likesCount, setLikesCount] = useState(post.likes_count || 0);
  const [isBookmarked, setIsBookmarked] = useState(post.is_bookmarked || false);
  const [pollUserChoice, setPollUserChoice] = useState<number | null>(post.poll_results?.user_choice ?? null);
  const [pollCounts, setPollCounts] = useState<number[]>(post.poll_results?.counts ?? []);
  const [isVoting, setIsVoting] = useState(false);
  const [isReposted, setIsReposted] = useState(post.is_reposted || false);
  const [repostsCount, setRepostsCount] = useState(post.reposts_count || 0);
  const repostTriggerRef = useRef<ComponentRef<typeof View>>(null);
  const [repostMenuVisible, setRepostMenuVisible] = useState(false);
  const [repostMenuAnchor, setRepostMenuAnchor] = useState<{ top: number; left: number } | null>(null);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [quotedViewerIndex, setQuotedViewerIndex] = useState<number | null>(null);
  const overflowTriggerRef = useRef<ComponentRef<typeof View>>(null);
  const [overflowMenuVisible, setOverflowMenuVisible] = useState(false);
  const [overflowMenuAnchor, setOverflowMenuAnchor] = useState<{ top: number; right: number } | null>(null);
  const [confirmDeleteVisible, setConfirmDeleteVisible] = useState(false);
  const [confirmBlockVisible, setConfirmBlockVisible] = useState(false);
  const [reportModalVisible, setReportModalVisible] = useState(false);
  const shareTriggerRef = useRef<ComponentRef<typeof View>>(null);
  const [shareMenuVisible, setShareMenuVisible] = useState(false);
  const [shareMenuAnchor, setShareMenuAnchor] = useState<{ top: number; right: number } | null>(null);

  // Re-sync optimistic UI state from the post prop whenever a new post object arrives
  // (e.g. a feed refetch), overriding any stale local state — computed during render
  // rather than in an effect, same pattern as frontend/src/components/PostCard.tsx.
  const [prevPost, setPrevPost] = useState(post);
  if (post !== prevPost) {
    setPrevPost(post);
    setIsLiked(post.is_liked || false);
    setLikesCount(post.likes_count || 0);
    setIsBookmarked(post.is_bookmarked || false);
    setPollUserChoice(post.poll_results?.user_choice ?? null);
    setPollCounts(post.poll_results?.counts ?? []);
    setIsReposted(post.is_reposted || false);
    setRepostsCount(post.reposts_count || 0);
  }

  const handleLike = async () => {
    if (requireAuth('like')) return;
    const wasLiked = isLiked;
    const nextLiked = !wasLiked;
    const nextCount = Math.max(0, wasLiked ? likesCount - 1 : likesCount + 1);
    setIsLiked(nextLiked);
    setLikesCount(nextCount);
    syncLikeBookmarkCaches('post', post.id, { is_liked: nextLiked, likes_count: nextCount });
    try {
      await api.post('/likes/', { post: post.id });
    } catch {
      setIsLiked(wasLiked);
      setLikesCount(likesCount);
      syncLikeBookmarkCaches('post', post.id, { is_liked: wasLiked, likes_count: likesCount });
    }
  };

  const handleBookmark = async () => {
    if (requireAuth('bookmark')) return;
    const wasBookmarked = isBookmarked;
    const nextBookmarked = !wasBookmarked;
    setIsBookmarked(nextBookmarked);
    syncLikeBookmarkCaches('post', post.id, { is_bookmarked: nextBookmarked });
    try {
      await api.post('/bookmarks/', { post: post.id });
      // Only after the server confirms the removal — unlike the optimistic flag flip
      // above, this one isn't reversible without re-fetching, so it waits for success.
      if (wasBookmarked) removeFromBookmarksCache('post', post.id);
    } catch {
      setIsBookmarked(wasBookmarked);
      syncLikeBookmarkCaches('post', post.id, { is_bookmarked: wasBookmarked });
    }
  };

  const handleVote = async (optionIndex: number) => {
    if (requireAuth('vote')) return;
    if (isVoting || pollUserChoice !== null || post.poll_results?.is_closed) return;

    setIsVoting(true);
    const previousChoice = pollUserChoice;
    const previousCounts = pollCounts;
    // Optimistic: show this vote counted immediately, reconciled with the server's
    // authoritative counts below (percentages depend on everyone else's votes too, so
    // this can't be a pure client-side toggle the way like/bookmark are).
    setPollUserChoice(optionIndex);
    setPollCounts((prev) => prev.map((c, i) => (i === optionIndex ? c + 1 : c)));
    try {
      const { data } = await api.post(`/posts/${post.id}/vote/`, { option_index: optionIndex });
      setPollCounts(data.counts);
      setPollUserChoice(data.user_choice);
    } catch {
      setPollUserChoice(previousChoice);
      setPollCounts(previousCounts);
    } finally {
      setIsVoting(false);
    }
  };

  const openRepostMenu = () => {
    // Gated here, not inside the menu's own actions — an anonymous user should never
    // see the Repost/Quote/View Quotes options at all, matching the user's explicit
    // call: the soft auth prompt should fire on this trigger, not after View Quotes
    // tries (and fails, hard-redirecting via routeGuard) to navigate to an auth-only route.
    if (requireAuth('repost')) return;
    repostTriggerRef.current?.measureInWindow((x, y, _width, height) => {
      setRepostMenuAnchor({ top: y + height + 4, left: x });
      setRepostMenuVisible(true);
    });
  };

  const handleRepostToggle = async () => {
    const wasReposted = isReposted;
    const previousCount = repostsCount;
    const nextReposted = !wasReposted;
    const nextCount = Math.max(0, wasReposted ? previousCount - 1 : previousCount + 1);
    setIsReposted(nextReposted);
    setRepostsCount(nextCount);
    syncLikeBookmarkCaches('post', post.id, { is_reposted: nextReposted, reposts_count: nextCount });
    try {
      const { data } = await api.post(`/posts/${post.id}/repost/`);
      const confirmedReposted = data.status === 'reposted';
      setIsReposted(confirmedReposted);
      setRepostsCount(data.reposts_count);
      syncLikeBookmarkCaches('post', post.id, { is_reposted: confirmedReposted, reposts_count: data.reposts_count });
    } catch {
      setIsReposted(wasReposted);
      setRepostsCount(previousCount);
      syncLikeBookmarkCaches('post', post.id, { is_reposted: wasReposted, reposts_count: previousCount });
    }
  };

  // Mirrors web's PostCard.tsx: openReplyModal/openQuoteModal always fire, even when
  // this card is the status detail screen's own focused post (which also has its own,
  // separate always-visible inline composer below it) — the two aren't mutually
  // exclusive on web either.
  const handleReply = () => {
    if (requireAuth('reply')) return;
    openReplyModal({ ...post, type: 'post' });
  };

  // No requireAuth check here — reachable only via RepostMenu, which openRepostMenu
  // below already gates before the menu (and so this) can ever appear, matching this
  // card's existing established precedent of gating at the trigger rather than per-action.
  const handleQuote = () => {
    openQuoteModal({ ...post, type: 'post' });
  };

  const handleViewQuotes = () => router.push(`/${post.user.username}/status/${post.id}/quotes` as never);

  const openOverflowMenu = () => {
    overflowTriggerRef.current?.measureInWindow((x, y, width, height) => {
      // Web's dropdown is `absolute right-0` inside a `relative` wrapper around the
      // trigger button itself, so its right edge hugs the BUTTON's right edge, not the
      // screen's — `right: 0` here was anchoring to the screen edge instead, since this
      // button sits mid-row (not flush against the card's own edge like
      // ProfileActionsRow's 3-dot, where `right: 16` happens to coincide with the edge).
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
      await api.delete(`/posts/${post.id}/`);
      removeFeedItem('post', post.id);
    } catch {
      toast.error(strings.failedToDeletePost);
    }
  };

  const handleNotInterested = async () => {
    if (requireAuth('generic')) return;
    try {
      await api.post(`/posts/${post.id}/not-interested/`);
      toast.success(strings.notInterestedConfirmed);
    } catch {
      toast.error(strings.failedToMarkNotInterested);
    }
  };

  const handleMuteAuthor = async () => {
    if (requireAuth('generic')) return;
    try {
      await api.post(`/users/${post.user.username}/mute/`);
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
      await api.post(`/users/${post.user.username}/block/`);
      removeFeedItem('post', post.id);
    } catch {
      toast.error(strings.failedToUpdateBlockStatus);
    }
  };

  const requestReport = () => {
    if (requireAuth('generic')) return;
    setReportModalVisible(true);
  };

  const author = resolveAuthorDisplay(post);
  const quotedAuthor = post.repost_details ? resolveAuthorDisplay(post.repost_details) : null;

  const isEmptyRepostShell =
    !post.content && !post.image && !post.media_file && !post.gif_url && (!post.poll_options || post.poll_options.length === 0);
  const isDirectRepost = post.repost_parent && isEmptyRepostShell;
  const isDirectRepostReview = post.repost_parent_review && isEmptyRepostShell;

  if (isDirectRepost && post.repost_details) {
    return (
      <PostCardReadOnly
        post={post.repost_details}
        showAbsoluteTimestamp={showAbsoluteTimestamp}
        repostedBy={{ name: post.user.real_name || post.user.username }}
        isDetailView={isDetailView}
        interactive={interactive}
      />
    );
  }

  if (isDirectRepostReview && post.repost_review_details) {
    return (
      <ReviewCardReadOnly
        review={post.repost_review_details}
        showAbsoluteTimestamp={showAbsoluteTimestamp}
        repostedBy={{ name: post.user.real_name || post.user.username }}
        isDetailView={isDetailView}
        interactive={interactive}
      />
    );
  }

  const mediaItems = getPostMediaItems(post);
  const quotedMediaItems = post.repost_details ? getPostMediaItems(post.repost_details) : [];
  const pollTotal = pollCounts.reduce((a, b) => a + b, 0);
  const showPollResults = pollUserChoice !== null || !!post.poll_results?.is_closed;
  const pollTimeRemaining = post.poll_expires_at ? getTimeRemaining(post.poll_expires_at) : null;

  return (
    <Pressable
      className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4"
      onPress={!interactive || isDetailView ? undefined : () => router.push(`/${post.user.username}/status/${post.id}` as never)}
    >
      {repostedBy && (
        <View className="mb-2 flex-row items-center gap-2 pl-12">
          <Repeat2 size={14} color="#71717a" />
          <Text className="text-xs font-bold text-zinc-500">
            {repostedBy.name} {strings.reposted}
          </Text>
        </View>
      )}

      <View className="flex-row gap-4">
        {/* self-start: without it, this Pressable stretches to the row's full height
            (flex default align-items: stretch), making the empty space below the avatar
            tappable too and swallowing taps meant for the card body underneath it. */}
        <Pressable
          disabled={!interactive}
          onPress={() => router.push(getAuthorHref(author) as never)}
          className="self-start"
        >
          <Avatar uri={getImageUrl(author.avatar, author.name)} className="h-10 w-10 rounded-full bg-zinc-800" />
        </Pressable>

        <View className="flex-1">
          {!!post.reply_to_username && !post.news_details && (
            <View className="mb-1 flex-row items-center gap-1">
              <Text className="text-sm text-zinc-500">{strings.replyingTo}</Text>
              <Text className="text-sm text-emerald-500">{formatHandle(post.reply_to_username)}</Text>
            </View>
          )}

          {/* justify-between row: name-group on the left, 3-dot overflow on the right.
              `shrink` (not `flex-1`) on the name-group Pressable: it stays sized to its
              own content when there's room (so a short name doesn't stretch into a
              phantom tap zone up to the 3-dot button — same reasoning as the old
              self-start fix it replaces), but — unlike a plain unconstrained child —
              can still compress below that size when the row IS too narrow, letting its
              numberOfLines={1} Texts actually truncate instead of overflowing the card. */}
          <View className="mb-1 flex-row items-center justify-between gap-2">
            <Pressable
              disabled={!interactive}
              onPress={() => router.push(getAuthorHref(author) as never)}
              className="shrink flex-row flex-wrap items-center gap-1.5 self-start"
            >
              <Text numberOfLines={1} className="shrink font-bold text-white">
                {author.name}
              </Text>
              {author.type === 'user' && (
                <Text numberOfLines={1} className="shrink text-sm text-zinc-500">
                  {formatHandle(author.slug.toString().toLowerCase())}
                </Text>
              )}
              {/* No badge for 'organisation'/'project' — confirmed (checked production's
                  own DB directly, not just inferred from web's UI) there are zero
                  organisation-authored posts left anywhere; a devlog's only creatable
                  identity today is "as a project" (the old 3-way "Publish As" picker —
                  user/organisation/project — is gone, along with its now-unused
                  publishAs/individual/personalProfileIndividual/organisationColonLabel/
                  projectColonLabel translation keys, removed from useTranslation.ts too). */}
              <Text className="text-sm text-zinc-700">•</Text>
              <Text className="flex-shrink-0 text-sm text-zinc-500">
                {showAbsoluteTimestamp ? getAbsoluteDateTime(post.timestamp) : getRelativeTime(post.timestamp)}
              </Text>
            </Pressable>

            <View ref={overflowTriggerRef} collapsable={false}>
              <Pressable onPress={!interactive ? undefined : openOverflowMenu} className="-mr-1 -mt-1 rounded-full p-1">
                <MoreHorizontal size={16} color="#71717a" />
              </Pressable>
            </View>
          </View>

          {!!post.title && <Text className="mb-2 text-xl font-bold leading-tight text-blue-400">{post.title}</Text>}

          {!!post.content && (
            <Text className="mb-3 leading-relaxed text-zinc-300">{renderContentWithHighlights(post.content)}</Text>
          )}

          {mediaItems.length > 0 && (
            <View className="mb-3">
              <PostMediaGrid items={mediaItems} onItemClick={interactive ? (index) => setViewerIndex(index) : undefined} />
            </View>
          )}

          {post.repost_details && quotedAuthor && (
            // Its own Pressable, navigating to the QUOTED post's detail — not the
            // wrapping post's (Faz 3 Grup C step 10, mirrors frontend/src/components/
            // PostCard.tsx:671-714's onClick). Nested inside the card-wide Pressable,
            // so RN resolves a tap here to this handler, not the outer one.
            <Pressable
              onPress={!interactive ? undefined : () => router.push(`/${post.repost_details!.user.username}/status/${post.repost_details!.id}` as never)}
              className="mb-3 gap-2.5 rounded-xl border border-zinc-800 bg-zinc-950/30 p-3.5"
            >
              <View className="flex-row items-center gap-2">
                <Avatar uri={getImageUrl(quotedAuthor.avatar, quotedAuthor.name)} className="h-8 w-8 rounded-full bg-zinc-800" />
                <View className="flex-shrink flex-row flex-wrap items-center gap-1.5">
                  <Text className="text-sm font-bold text-white">{quotedAuthor.name}</Text>
                  {quotedAuthor.type === 'user' && (
                    <Text className="text-sm text-zinc-500">{formatHandle(quotedAuthor.slug.toString().toLowerCase())}</Text>
                  )}
                  <Text className="text-sm text-zinc-600">•</Text>
                  <Text className="text-sm text-zinc-500">{getRelativeTime(post.repost_details.timestamp)}</Text>
                </View>
              </View>
              {!!post.repost_details.title && <Text className="text-sm font-bold text-white">{post.repost_details.title}</Text>}
              <Text numberOfLines={3} className="text-sm leading-relaxed text-zinc-300">
                {renderContentWithHighlights(post.repost_details.content)}
              </Text>
              {quotedMediaItems.length > 0 && (
                <PostMediaGrid
                  items={quotedMediaItems}
                  compact
                  onItemClick={interactive ? (index) => setQuotedViewerIndex(index) : undefined}
                />
              )}
            </Pressable>
          )}

          {post.repost_review_details && (
            <Pressable
              onPress={!interactive ? undefined : () => router.push(`/${post.repost_review_details!.user.username}/review/${post.repost_review_details!.id}` as never)}
              className="mb-3 gap-2.5 rounded-xl border border-zinc-800 bg-zinc-950/30 p-3.5"
            >
              <View className="flex-row items-center gap-2">
                <Avatar
                  uri={getImageUrl(post.repost_review_details.user.avatar, post.repost_review_details.user.username)}
                  className="h-8 w-8 rounded-full bg-zinc-800"
                />
                <View className="flex-shrink flex-row flex-wrap items-center gap-1.5">
                  <Text className="text-sm font-bold text-white">
                    {post.repost_review_details.user.real_name || post.repost_review_details.user.username}
                  </Text>
                  <Text className="text-sm text-zinc-500">{formatHandle(post.repost_review_details.user.username.toLowerCase())}</Text>
                  <Text className="text-sm text-zinc-600">•</Text>
                  <Text className="text-sm text-zinc-500">{getRelativeTime(post.repost_review_details.timestamp)}</Text>
                </View>
              </View>
              <View className="flex-row gap-3">
                {post.repost_review_details.game?.cover_image && (
                  <Image
                    source={{ uri: getImageUrl(post.repost_review_details.game.cover_image) }}
                    className="h-24 w-16 rounded-md bg-zinc-800"
                    contentFit="cover"
                  />
                )}
                <View className="flex-1">
                  <Text className="mb-0.5 text-sm font-bold text-white">{post.repost_review_details.game?.title}</Text>
                  <Text className="mb-1 text-xs font-bold text-emerald-500">
                    Logged {post.repost_review_details.rating}/10
                  </Text>
                  {post.repost_review_details.contains_spoilers ? (
                    <Text className="text-sm italic text-zinc-500">Contains spoilers — hidden.</Text>
                  ) : (
                    <Text numberOfLines={3} className="text-sm leading-relaxed text-zinc-300">
                      {post.repost_review_details.content || strings.noReviewWritten}
                    </Text>
                  )}
                </View>
              </View>
            </Pressable>
          )}

          {!!post.poll_options && post.poll_options.length > 0 && (
            // A no-op Pressable, not a plain View — mirrors web's onClick={stopPropagation}
            // on this same outer wrapper (frontend/src/components/PostCard.tsx:787). RN has
            // no event-bubbling to stop; instead, this just needs to be the thing that
            // *handles* the touch so it doesn't fall through to the card-wide Pressable
            // underneath. Matters for taps on the result bars/footer text after voting —
            // before voting, each option row already has its own onPress (handleVote) and
            // intercepts on its own regardless.
            <Pressable onPress={() => {}} className="mb-3 overflow-hidden rounded-xl border border-zinc-800">
              {post.poll_options.map((option, idx) => {
                const count = pollCounts[idx] ?? 0;
                const pct = pollTotal > 0 ? Math.round((count / pollTotal) * 100) : 0;
                const isMine = pollUserChoice === idx;

                // Before voting (and while the poll's still open), rows are plain and
                // tappable — no bar/percentage yet, matching web (showing results before
                // a vote is cast would leak the outcome). Faz 3 decision 3: this is a
                // separate Pressable nested inside the card-wide one, not a plain onPress
                // on the row View, so a tap here doesn't also open the post.
                if (!showPollResults) {
                  return (
                    <Pressable
                      key={idx}
                      onPress={!interactive ? undefined : () => handleVote(idx)}
                      className="border-b border-zinc-800 bg-zinc-950/50 p-3 last:border-0"
                    >
                      <Text className="text-sm font-medium text-zinc-300">{option}</Text>
                    </Pressable>
                  );
                }

                return (
                  <View key={idx} className="relative border-b border-zinc-800 bg-zinc-950/50 p-3 last:border-0">
                    <View style={{ width: `${pct}%` }} className={`absolute bottom-0 left-0 top-0 ${isMine ? 'bg-emerald-500/20' : 'bg-zinc-800/30'}`} />
                    <View className="z-10 flex-row items-center justify-between">
                      <View className="flex-row items-center gap-1.5">
                        {isMine && <Check size={14} color="#34d399" />}
                        <Text className={`text-sm font-medium ${isMine ? 'text-emerald-400' : 'text-zinc-300'}`}>{option}</Text>
                      </View>
                      <Text className="text-xs text-zinc-500">{pct}%</Text>
                    </View>
                  </View>
                );
              })}
              <View className="border-t border-zinc-800 bg-zinc-900 p-2">
                <Text className="text-center text-xs text-zinc-500">
                  {formatCount(pollTotal)} {pollTotal === 1 ? strings.vote : strings.votes} ·{' '}
                  {post.poll_results?.is_closed ? strings.finalResults : pollTimeRemaining ?? strings.finalResults}
                </Text>
              </View>
            </Pressable>
          )}

          {post.news_details && (
            <View className="mb-3 flex-row overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950/50">
              {post.news_details.image_url && (
                <Image source={{ uri: post.news_details.image_url }} className="h-24 w-24" contentFit="cover" />
              )}
              <View className="flex-1 justify-center p-3">
                <Text className="mb-1 text-xs text-zinc-500">{post.news_details.source_name}</Text>
                <Text numberOfLines={2} className="text-sm font-bold leading-tight text-white">
                  {post.news_details.title}
                </Text>
              </View>
            </View>
          )}

          {/* Each icon sits in its own rounded-full p-2 wrapper, matching frontend/src/
              components/PostCard.tsx's identical pattern exactly (not just hitSlop) —
              that padding is what gives the row its real spacing/breathing room; without
              it (bare 16px icons with only a `gap-2` to their own count) the whole row,
              and Share-to-Bookmark in particular, reads as too tightly packed. */}
          <View className="mt-2 flex-row items-center justify-between border-t border-zinc-800/50 pt-3">
            <View className="flex-1 flex-row items-center justify-between">
              <Pressable onPress={!interactive ? undefined : handleReply} className="flex-row items-center gap-2">
                <View className="rounded-full p-2">
                  <MessageCircle size={16} color="#71717a" />
                </View>
                <Text className="text-sm text-zinc-500">{formatCount(post.replies_count || 0)}</Text>
              </Pressable>
              <View ref={repostTriggerRef} collapsable={false}>
                <Pressable onPress={!interactive ? undefined : openRepostMenu} className="flex-row items-center gap-2">
                  <View className="rounded-full p-2">
                    <Repeat2 size={16} color={isReposted ? '#10b981' : '#71717a'} />
                  </View>
                  <Text className={`text-sm ${isReposted ? 'text-emerald-500' : 'text-zinc-500'}`}>{formatCount(repostsCount)}</Text>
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
        kind="post"
        isReposted={isReposted}
        onRepostToggle={handleRepostToggle}
        onQuote={handleQuote}
        onViewQuotes={handleViewQuotes}
      />
      <ImageViewerModal
        visible={viewerIndex !== null}
        images={mediaItems.map((m) => m.url)}
        initialIndex={viewerIndex ?? 0}
        onClose={() => setViewerIndex(null)}
      />
      <ImageViewerModal
        visible={quotedViewerIndex !== null}
        images={quotedMediaItems.map((m) => m.url)}
        initialIndex={quotedViewerIndex ?? 0}
        onClose={() => setQuotedViewerIndex(null)}
      />
      <PostOverflowMenu
        visible={overflowMenuVisible}
        onClose={() => setOverflowMenuVisible(false)}
        anchor={overflowMenuAnchor}
        kind="post"
        isOwnContent={!!user && user.username === post.user.username}
        authorIsUser={author.type === 'user'}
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
        title={strings.deletePost}
        message={strings.deletePostConfirm}
        confirmText={strings.delete}
        isDanger
      />
      <ConfirmDialog
        visible={confirmBlockVisible}
        onClose={() => setConfirmBlockVisible(false)}
        onConfirm={confirmBlock}
        title={strings.block}
        message={strings.areYouSureBlockUser.replace('{username}', post.user.username)}
        confirmText={strings.block}
        isDanger
      />
      <ReportModal
        visible={reportModalVisible}
        onClose={() => setReportModalVisible(false)}
        targetType="post"
        targetId={post.id}
      />
      <ShareMenu
        visible={shareMenuVisible}
        onClose={() => setShareMenuVisible(false)}
        anchor={shareMenuAnchor}
        url={`${process.env.EXPO_PUBLIC_WEB_URL}/${post.user.username}/status/${post.id}`}
        itemType="post"
        itemId={post.id}
        title={post.content?.slice(0, 50) || 'Post'}
      />
    </Pressable>
  );
}
