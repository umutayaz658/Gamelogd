import { mutate } from 'swr';

interface SyncableFields {
  is_liked?: boolean;
  is_liked_by_user?: boolean;
  likes_count?: number;
  is_bookmarked?: boolean;
  is_reposted?: boolean;
  reposts_count?: number;
}

// Mirrors Feed.tsx's own isReview/isNews discrimination exactly (same 'game'/'link'
// shape checks) — a plain 'review'-shaped check alone can't tell a Post from a News item
// apart (both are simply "not review-shaped"), and Post/News ids come from independent
// auto-increment sequences, so a Post and a News row can legitimately share the same id.
// Every caller below needs the full 3-way split, not just "is/isn't a review".
function itemKind(item: object): 'post' | 'review' | 'news' {
  if ('game' in item && 'rating' in item) return 'review';
  if ('link' in item) return 'news';
  return 'post';
}

function patchIfMatch(item: unknown, kind: 'post' | 'review', id: number, patch: SyncableFields): unknown {
  if (!item || typeof item !== 'object') return item;
  if ((item as { id?: number }).id === id && itemKind(item) === kind) {
    return { ...item, ...patch };
  }
  return item;
}

/**
 * PostCardReadOnly/ReviewCardReadOnly only update their own local component state when
 * liking/bookmarking/reposting — the underlying SWR-cached list (Home feed, profile
 * tabs, ...) this card's data came from still holds the pre-toggle value. That's
 * invisible as long as the card stays mounted, but mobile/src/components/nav/
 * MobileTabBar.tsx re-pushes a fresh screen instance on every tab switch (no dedupe), so
 * navigating away and back remounts the list from its stale cached data — showing the
 * old state for a frame until SWR's background revalidation catches up and corrects it.
 * Patching every matching cached array entry here (SWR's own documented pattern for
 * syncing several cache keys from one mutation, via the global `mutate(filterFn,
 * updater)` form) keeps a future remount's *first* read already correct, no flash, no
 * extra revalidation needed.
 *
 * Also patches `repost_details`/`repost_review_details` — a plain/direct repost's feed
 * entry (`post.repost_parent` set, no content of its own) recurses to render using THAT
 * nested object as its `post`/`review` prop (see PostCardReadOnly's isDirectRepost
 * branch), so the original post's own reposts_count/is_reposted can show up twice in the
 * same cached array: once as its own plain feed entry, once nested inside a repost
 * shell. Both copies need the same patch or re-visiting one and not the other goes stale.
 */
export function syncLikeBookmarkCaches(kind: 'post' | 'review', id: number, patch: SyncableFields): void {
  mutate(
    (key: unknown) => typeof key === 'string',
    (data: unknown) => {
      if (!Array.isArray(data)) return data;
      let changed = false;
      const next = data.map((item) => {
        if (!item || typeof item !== 'object') return item;

        const direct = patchIfMatch(item, kind, id, patch);
        if (direct !== item) {
          changed = true;
          return direct;
        }

        const nested = item as { repost_details?: unknown; repost_review_details?: unknown };
        if (nested.repost_details) {
          const patchedNested = patchIfMatch(nested.repost_details, 'post', id, patch);
          if (patchedNested !== nested.repost_details) {
            changed = true;
            return { ...item, repost_details: patchedNested };
          }
        }
        if (nested.repost_review_details) {
          const patchedNested = patchIfMatch(nested.repost_review_details, 'review', id, patch);
          if (patchedNested !== nested.repost_review_details) {
            changed = true;
            return { ...item, repost_review_details: patchedNested };
          }
        }

        return item;
      });
      return changed ? next : data;
    },
    { revalidate: false }
  );
}

/**
 * Deleting a post/review (Faz 3 Grup F step 23) has no single owning screen to tell to
 * refetch — same problem syncLikeBookmarkCaches solves for like/bookmark/repost, same
 * fix: splice the deleted item out of every already-cached list directly instead of
 * web's blunt `window.location.reload()` (Faz 3 decision 16). Only removes top-level feed
 * entries, not the item nested inside someone else's repost_details/repost_review_details
 * shell — same as web, which doesn't cascade-clean those on the client either.
 */
export function removeFeedItem(kind: 'post' | 'review', id: number): void {
  mutate(
    (key: unknown) => typeof key === 'string',
    (data: unknown) => {
      if (!Array.isArray(data)) return data;
      const next = data.filter((item) => {
        if (!item || typeof item !== 'object') return true;
        return !((item as { id?: number }).id === id && itemKind(item) === kind);
      });
      return next.length !== data.length ? next : data;
    },
    { revalidate: false }
  );
}

/**
 * Unbookmarking a post/review from inside the Bookmarks screen itself (bookmarks.tsx)
 * otherwise leaves it sitting in that list until the screen is remounted/refetched —
 * unlike every other list (home feed, profile tabs, ...), which only ever shows a
 * bookmark's current is_bookmarked flag, the Bookmarks screen's entire reason for
 * existing is "items with is_bookmarked === true", so a stale flag there isn't just
 * invisible staleness, it's a visibly wrong list. Scoped to the one SWR key the
 * Bookmarks screen uses (see bookmarks.tsx) rather than the broad per-string-key sweep
 * syncLikeBookmarkCaches/removeFeedItem do — nowhere else should lose this entry.
 */
export function removeFromBookmarksCache(kind: 'post' | 'review', id: number): void {
  mutate(
    '/bookmarks/',
    (data: unknown) => {
      if (!Array.isArray(data)) return data;
      const next = data.filter((item) => {
        if (!item || typeof item !== 'object') return true;
        return !((item as { id?: number }).id === id && itemKind(item) === kind);
      });
      return next.length !== data.length ? next : data;
    },
    { revalidate: false }
  );
}
