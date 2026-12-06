import { Text, View } from 'react-native';

import Avatar from '@/components/ui/Avatar';
import { getImageUrl } from '@/lib/utils';

interface AvatarStackUser {
  username: string;
  avatar?: string | null;
}

interface AvatarStackProps {
  users: AvatarStackUser[];
  /** Total distinct actor count — may exceed users.length, in which case a "+N" badge is shown. */
  total?: number;
  max?: number;
  size?: number;
}

// Mirrors frontend/src/components/ui/AvatarStack.tsx — Instagram/Twitter-style
// overlapping avatar cluster for grouped notifications ("Alice, Bob and 3 others
// liked your post").
export default function AvatarStack({ users, total, max = 3, size = 44 }: AvatarStackProps) {
  const shown = users.slice(0, max);
  const overflow = Math.max((total ?? users.length) - shown.length, 0);

  if (shown.length <= 1 && overflow === 0) {
    const single = shown[0];
    return single ? (
      <Avatar
        uri={getImageUrl(single.avatar, single.username)}
        style={{ width: size, height: size }}
        className="rounded-full bg-zinc-800"
      />
    ) : null;
  }

  return (
    <View style={{ width: size, height: size }}>
      {shown.map((u, i) => (
        <Avatar
          key={u.username}
          uri={getImageUrl(u.avatar, u.username)}
          style={{
            width: size * 0.62,
            height: size * 0.62,
            left: i * (size * 0.34),
            bottom: 0,
            // Rightmost on top (i+1, increasing) — each later circle sits over the
            // one before it, same as Instagram/Twitter's avatar clusters.
            zIndex: i + 1,
          }}
          className="absolute rounded-full border-2 border-zinc-900 bg-zinc-800"
        />
      ))}
      {overflow > 0 && (
        <View
          style={{
            width: size * 0.62,
            height: size * 0.62,
            left: shown.length * (size * 0.34),
            bottom: 0,
            // Continues the same increasing order — being last, it's always on top
            // of the avatar it overlaps, so its "+N" label is never clipped and
            // needs no special alignment.
            zIndex: shown.length + 1,
          }}
          className="absolute items-center justify-center rounded-full border-2 border-zinc-900 bg-zinc-800"
        >
          <Text className="text-[9px] font-bold text-zinc-300">+{overflow}</Text>
        </View>
      )}
    </View>
  );
}
