import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ArrowRight, ChevronDown, Dna } from 'lucide-react-native';
import { router } from 'expo-router';
import useSWR from 'swr';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { fetcher } from '@/lib/api';
import { strings } from '@/lib/strings';
import GameDNA, { GameDNAStats } from './GameDNA';

interface GameDnaAccordionProps {
  username: string;
  canView: boolean;
}

// Mirrors ProfileClient.tsx's mobile-only "Game DNA" accordion — collapsed by default,
// its own chevron header, sitting between TopFavoritesGrid and the profile tabs.
//
// Three earlier attempts failed: a plain Reanimated `height` tween, an instant-height-snap
// + opacity/scaleY fade hybrid, and RN's own `LayoutAnimation.configureNext`. That last one
// produced literally no animation at all on-device — confirming (not just suspecting) that
// RN's legacy LayoutAnimation API is a no-op under Fabric/New Architecture on this project's
// RN 0.88 (a known upstream gap, not something specific to this screen). This version uses
// Reanimated 4's own layout-animation primitives instead — `entering`/`exiting` on the
// conditionally-rendered content plus `layout={LinearTransition}` on the outer card — which
// are built *for* Fabric (this project's `react-native-reanimated` is v4, Fabric-only) and
// run the whole transition (this card's own height AND every row shifting below it, since
// this still lives inside ProfileTabs' single top-level FlatList) on the UI thread via the
// native shadow tree, not through a JS-driven style push per frame.
export default function GameDnaAccordion({ username, canView }: GameDnaAccordionProps) {
  const { data } = useSWR<GameDNAStats>(canView ? `/users/${username}/game-dna/` : null, fetcher);
  const [expanded, setExpanded] = useState(false);

  const toggle = () => setExpanded((v) => !v);

  if (!data || data.genres.length === 0) return null;

  return (
    <Animated.View
      layout={LinearTransition.duration(350)}
      className="mx-4 mb-6 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900"
    >
      <View className="h-16 flex-row items-center justify-between px-4">
        <Pressable onPress={toggle} className="h-full flex-1 flex-row items-center gap-2">
          <Dna size={20} color="#10b981" />
          <Text className="font-bold text-zinc-100">{strings.gameDna}</Text>
        </Pressable>
        <View className="flex-row items-center gap-1">
          <Pressable
            onPress={() => router.navigate(`/${username}/games` as never)}
            accessibilityLabel={strings.viewFullLibrary}
            className="rounded-lg p-1.5"
          >
            <ArrowRight size={16} color="#a1a1aa" />
          </Pressable>
          <Pressable onPress={toggle} className="p-1.5">
            <ChevronDown size={16} color="#a1a1aa" style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }} />
          </Pressable>
        </View>
      </View>
      {expanded && (
        <Animated.View
          entering={FadeIn.duration(220)}
          exiting={FadeOut.duration(250)}
          className="border-t border-zinc-800 px-4 pb-4 pt-3"
        >
          <GameDNA stats={data} showHeader={false} />
        </Animated.View>
      )}
    </Animated.View>
  );
}
