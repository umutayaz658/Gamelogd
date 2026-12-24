import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';

import { Image } from '@/components/ui/Image';
import { strings } from '@/lib/strings';
import type { CompanyGame } from '@/types';

interface CompanyGameRowProps {
  game: CompanyGame;
  width: number;
}

// Port of DeveloperDetailClient.tsx's inline GameCard — aspect-[3/4] cover + gradient
// overlay + top-right rating badge + top-left dev/pub role badges + bottom title/year,
// same gradient/badge conventions as SimilarGames.tsx's card. Grid sizing (2 columns at
// phone width) is computed by the screen and passed in, same pattern as SimilarGames.
export default function CompanyGameRow({ game, width }: CompanyGameRowProps) {
  const year = game.release_date ? new Date(game.release_date).getFullYear() : null;
  const height = (width * 4) / 3;

  const card = (
    <View style={{ width, height, borderRadius: 16, overflow: 'hidden' }} className="bg-zinc-900">
      {game.cover_url ? (
        <Image source={{ uri: game.cover_url }} style={{ flex: 1 }} contentFit="cover" />
      ) : (
        <View className="flex-1 items-center justify-center bg-zinc-800">
          <Text className="font-medium text-zinc-600">{strings.noCover}</Text>
        </View>
      )}
      <LinearGradient
        colors={['rgba(0,0,0,0.95)', 'rgba(0,0,0,0.4)', 'transparent']}
        locations={[0, 0.5, 1]}
        start={{ x: 0, y: 1 }}
        end={{ x: 0, y: 0 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />

      {!!game.rating && (
        <View className="absolute right-2 top-2 rounded-md border border-yellow-500/20 bg-black/70 px-2 py-0.5">
          <Text className="text-xs font-bold text-yellow-400">{'\u2605'} {game.rating}</Text>
        </View>
      )}

      <View className="absolute left-2 top-2 flex-row gap-1">
        {game.is_developer && (
          <View className="rounded border border-emerald-500/30 bg-emerald-500/20 px-1.5 py-0.5">
            <Text className="text-[10px] font-bold text-emerald-400">{strings.devBadge}</Text>
          </View>
        )}
        {game.is_publisher && (
          <View className="rounded border border-blue-500/30 bg-blue-500/20 px-1.5 py-0.5">
            <Text className="text-[10px] font-bold text-blue-400">{strings.pubBadge}</Text>
          </View>
        )}
      </View>

      <View className="absolute bottom-0 left-0 right-0 p-3">
        <Text numberOfLines={1} className="text-sm font-bold text-white">{game.name}</Text>
        {!!year && <Text className="text-xs font-semibold text-zinc-400">{year}</Text>}
      </View>
    </View>
  );

  if (game.local_id) {
    return <Pressable onPress={() => router.push(`/games/${game.local_id}` as never)}>{card}</Pressable>;
  }
  return card;
}
