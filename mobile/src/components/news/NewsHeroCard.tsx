import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';

import { Image } from '@/components/ui/Image';
import { getTranslatedCategory } from '@/lib/newsCategory';
import type { NewsItem } from '@/types';

interface NewsHeroCardProps {
  item: NewsItem;
  height: number;
  main?: boolean;
}

// Port of NewsListClient.tsx's hero cards (main card h-56/h-[400px] on web, side cards
// h-32) — main vs. side only differ in title size and whether the date/source row shows,
// matching web's own markup exactly.
export default function NewsHeroCard({ item, height, main = false }: NewsHeroCardProps) {
  return (
    <Pressable
      onPress={() => router.push(`/news/${item.id}` as never)}
      style={{ height, borderRadius: 16, overflow: 'hidden' }}
      className="border border-zinc-800 bg-zinc-900"
    >
      {item.image_url ? (
        <Image source={{ uri: item.image_url }} style={{ flex: 1 }} contentFit="cover" />
      ) : (
        <View className="flex-1 bg-zinc-800" />
      )}
      <LinearGradient
        colors={main ? ['rgba(0,0,0,0.95)', 'rgba(0,0,0,0.5)', 'transparent'] : ['rgba(0,0,0,0.95)', 'rgba(0,0,0,0.6)', 'transparent']}
        locations={[0, 0.5, 1]}
        start={{ x: 0, y: 1 }}
        end={{ x: 0, y: 0 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <View className="absolute bottom-0 left-0 right-0 p-4">
        <View className="mb-2 flex-row items-center gap-2">
          <View className={`rounded-full px-2 py-0.5 ${main ? 'bg-emerald-600' : 'border border-zinc-700 bg-zinc-800'}`}>
            <Text className={`text-[10px] font-bold uppercase tracking-wide ${main ? 'text-white' : 'text-zinc-300'}`}>
              {getTranslatedCategory(item.category)}
            </Text>
          </View>
        </View>
        <Text numberOfLines={2} className={`font-bold leading-tight text-white ${main ? 'text-xl' : 'text-sm'}`}>
          {item.title}
        </Text>
        {main && (
          <View className="mt-2 flex-row items-center gap-2">
            {!!item.source_icon && <Image source={{ uri: item.source_icon }} style={{ width: 16, height: 16, borderRadius: 8 }} />}
            <Text className="text-sm text-zinc-400">{item.source_name}</Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}
