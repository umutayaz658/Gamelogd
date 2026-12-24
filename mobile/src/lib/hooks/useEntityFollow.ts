import { useState } from 'react';
import { router } from 'expo-router';

import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { strings } from '@/lib/strings';

interface UseEntityFollowArgs {
  /** e.g. `organisations/${slug}` or `projects/${id}` — no leading/trailing slash. */
  endpointBase: string;
  isFollowing: boolean;
  followersCount: number;
  onUpdate: (patch: { is_following: boolean; followers_count: number }) => void;
}

// Organisation/project follow is a plain binary toggle (no private-profile "requested"
// state, no cancel-pending-request quirk) — unlike mobile/src/components/profile/
// FollowButton.tsx (ported from web's user-follow semantics), so this is a new, smaller
// hook rather than a reuse of that one. Same optimistic-flip-then-revert-on-failure
// shape though, and the same anonymous-viewer handling: organisation/project pages are
// public (Faz 6 publicPaths.ts), so an anonymous visitor can reach this button — sent to
// /login rather than silently eating a 401, since neither AuthGateContext's current
// action set nor FollowButton's own flow covers this entity-follow case.
export function useEntityFollow({ endpointBase, isFollowing, followersCount, onUpdate }: UseEntityFollowArgs) {
  const { user } = useAuth();
  const toast = useToast();
  const [isPending, setIsPending] = useState(false);

  const toggle = async () => {
    if (!user) {
      router.push('/login');
      return;
    }
    if (isPending) return;

    const wasFollowing = isFollowing;
    const previousCount = followersCount;
    onUpdate({
      is_following: !wasFollowing,
      followers_count: Math.max(0, previousCount + (wasFollowing ? -1 : 1)),
    });

    setIsPending(true);
    try {
      await api.post(`/${endpointBase}/${wasFollowing ? 'unfollow' : 'follow'}/`);
    } catch (error) {
      console.error('Entity follow toggle failed:', error);
      onUpdate({ is_following: wasFollowing, followers_count: previousCount });
      toast.error(strings.failedToUpdateFollowStatus);
    } finally {
      setIsPending(false);
    }
  };

  return { toggle, isPending };
}
