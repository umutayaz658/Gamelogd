import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';

import { Image } from '@/components/ui/Image';
import { getTranslatedCategory } from '@/lib/newsCategory';
import type { NewsItem } from '@/types';

interface NewsListRowProps {
  item: NewsItem;
}

// Port of NewsListClient.tsx's mobile compact horizontal list card (the `lg:hidden`
// variant — desktop's separate 2-col card-with-description-and-external-link grid isn't
// ported, same "render the mobile-view markup, not every breakpoint" approach as every
// other Faz 6 screen).
export default function NewsListRow({ item }: NewsListRowProps) {
  return (
    <Pressable
      onPress={() => router.push(`/news/${item.id}` as never)}
      className="flex-row gap-3 rounded-xl border border-zinc-800 bg-zinc-900 p-3 active:bg-zinc-800/50"
    >
      <View className="h-24 w-24 flex-shrink-0 overflow-hidden rounded-lg bg-zinc-800">
        {item.image_url && <Image source={{ uri: item.image_url }} style={{ flex: 1 }} contentFit="cover" />}
      </View>
      <View className="flex-1 justify-between">
        <View>
          <Text className="text-[10px] font-bold uppercase text-emerald-500">{getTranslatedCategory(item.category)}</Text>
          <Text numberOfLines={2} className="mt-0.5 text-sm font-bold leading-snug text-white">
            {item.title}
          </Text>
        </View>
        <View className="mt-1 flex-row items-center gap-1.5">
          {!!item.source_icon && <Image source={{ uri: item.source_icon }} style={{ width: 14, height: 14, borderRadius: 7 }} />}
          <Text numberOfLines={1} className="flex-shrink text-xs text-zinc-500">{item.source_name}</Text>
          <View className="h-1 w-1 rounded-full bg-zinc-600" />
          <Text className="flex-shrink-0 text-xs text-zinc-500">{new Date(item.pub_date).toLocaleDateString()}</Text>
        </View>
      </View>
    </Pressable>
  );
}
