import { Pressable, Text } from 'react-native';
import { UserCheck, UserPlus } from 'lucide-react-native';

import { useEntityFollow } from '@/lib/hooks/useEntityFollow';
import { strings } from '@/lib/strings';

interface EntityFollowButtonProps {
  endpointBase: string;
  isFollowing: boolean;
  followersCount: number;
  onUpdate: (patch: { is_following: boolean; followers_count: number }) => void;
}

// Port of OrganisationDetailClient.tsx/ProjectDetailClient.tsx's own Follow button —
// visually distinct from profile/FollowButton.tsx (solid emerald fill when not
// following, no "requested"/private-account state at all since orgs/projects don't have
// that concept). Sized to match web's corrected mobile-viewport header (compact, sitting
// next to the logo alongside Share/Manage rather than full desktop size).
export default function EntityFollowButton({ endpointBase, isFollowing, followersCount, onUpdate }: EntityFollowButtonProps) {
  const { toggle, isPending } = useEntityFollow({ endpointBase, isFollowing, followersCount, onUpdate });

  return (
    <Pressable
      onPress={toggle}
      disabled={isPending}
      className={`flex-row items-center gap-1.5 rounded-xl px-3.5 py-2 ${isPending ? 'opacity-50' : ''} ${
        isFollowing ? 'border border-emerald-500/30 bg-emerald-500/10' : 'bg-emerald-600'
      }`}
    >
      {isFollowing ? <UserCheck size={14} color="#34d399" /> : <UserPlus size={14} color="#ffffff" />}
      <Text className={`text-xs font-bold ${isFollowing ? 'text-emerald-400' : 'text-white'}`}>
        {isFollowing ? strings.following : strings.follow}
      </Text>
    </Pressable>
  );
}
