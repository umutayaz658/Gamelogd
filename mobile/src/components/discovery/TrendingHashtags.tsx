import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { TrendingUp } from 'lucide-react-native';
import useSWR from 'swr';

import { fetcher } from '@/lib/api';
import { formatCount } from '@/lib/utils';
import { strings } from '@/lib/strings';

interface TrendingHashtag {
  tag: string;
  count: number;
}

// Port of frontend/src/components/TrendingHashtags.tsx — same GET /explore/trending-
// hashtags/ (top-5, rolling 7-day window), same card, same tap-to-filter behavior.
export default function TrendingHashtags() {
  const { data } = useSWR<{ results: TrendingHashtag[] }>('/explore/trending-hashtags/', fetcher);
  const hashtags = data?.results ?? [];

  if (hashtags.length === 0) return null;

  return (
    <View className="mb-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
      <View className="mb-4 flex-row items-center gap-2">
        <TrendingUp size={20} color="#10b981" />
        <Text className="text-lg font-bold text-white">{strings.trendingHashtags}</Text>
      </View>
      <View className="divide-y divide-zinc-800/60">
        {hashtags.map(({ tag, count }) => (
          <Pressable
            key={tag}
            onPress={() => router.navigate({ pathname: '/explore', params: { hashtag: tag } } as never)}
            className="py-2.5"
          >
            <Text className="text-sm font-bold text-emerald-500">{`#${tag}`}</Text>
            <Text className="text-xs text-zinc-500">{strings.postsCount.replace('{count}', formatCount(count))}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
