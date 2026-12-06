import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { ChevronLeft, ChevronRight, Gamepad2, RefreshCw } from 'lucide-react-native';
import Animated, { runOnJS, useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { Image } from '@/components/ui/Image';
import { getImageUrl } from '@/lib/utils';

export interface CarouselGame {
  id: number;
  title: string;
  cover_image?: string | null;
}

interface GameCarouselProps {
  title: string;
  games: CarouselGame[];
  loading?: boolean;
  loadingLabel?: string;
  emptyLabel?: string;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

const ITEM_WIDTH = 130;
const STRIP_HEIGHT = 220;
const ANIM_DURATION = 500;

interface CardStyle {
  translateX: number;
  scale: number;
  zIndex: number;
  opacity: number;
  diff: number;
}

// 1:1 port of web's getStyleForIndex — every card's position/scale/opacity is purely a
// function of its circular distance ("diff") from the active index, not of scroll
// position, which is what gives the center card its permanently fanned-out neighbors
// look (rather than a plain horizontal strip of equal-sized cards).
function getStyleForIndex(index: number, activeIndex: number, length: number): CardStyle {
  let diff = index - activeIndex;
  const half = length / 2;
  if (diff > half) diff -= length;
  if (diff < -half) diff += length;

  if (diff === 0) return { translateX: 0, scale: 1, zIndex: 20, opacity: 1, diff };
  if (diff === 1) return { translateX: 100, scale: 0.85, zIndex: 15, opacity: 0.7, diff };
  if (diff === -1) return { translateX: -100, scale: 0.85, zIndex: 15, opacity: 0.7, diff };
  if (diff === 2) return { translateX: 170, scale: 0.7, zIndex: 10, opacity: 0.4, diff };
  if (diff === -2) return { translateX: -170, scale: 0.7, zIndex: 10, opacity: 0.4, diff };
  return { translateX: diff > 0 ? 220 : -220, scale: 0.5, zIndex: 0, opacity: 0, diff };
}

function CarouselCard({
  game,
  cardStyle,
  onOpenDetail,
  onSelect,
}: {
  game: CarouselGame;
  cardStyle: CardStyle;
  onOpenDetail: () => void;
  onSelect: () => void;
}) {
  const { translateX, scale, opacity, zIndex, diff } = cardStyle;
  const isCenter = diff === 0;

  // Each numeric target is wrapped in its own withTiming — reanimated re-triggers the
  // animation whenever a dependency's JS value changes, giving the same smooth
  // "transition-all duration-500" web gets from CSS for free, without needing a
  // continuously-interpolated shared value driven by drag position.
  const animatedStyle = useAnimatedStyle(
    () => ({
      transform: [{ translateX: withTiming(translateX, { duration: ANIM_DURATION }) }, { scale: withTiming(scale, { duration: ANIM_DURATION }) }],
      opacity: withTiming(opacity, { duration: ANIM_DURATION }),
    }),
    [translateX, scale, opacity]
  );

  return (
    <Animated.View
      pointerEvents={opacity === 0 ? 'none' : 'auto'}
      style={[
        { position: 'absolute', left: '50%', top: 0, width: ITEM_WIDTH, marginLeft: -ITEM_WIDTH / 2, zIndex },
        animatedStyle,
      ]}
    >
      {/* Web wraps a non-center card's whole cover in its own onClick (jump straight to
          that index) and, for the immediate left/right neighbors only, layers a chevron
          "button" covering that same full area on top (purely so there's a visible hint
          + a11y label — it's reached via e.stopPropagation, not a different outcome).
          Both collapse to the same single tap target here: the chevron icon below is
          just a decorative overlay, not its own Pressable. */}
      <Pressable onPress={isCenter ? onOpenDetail : onSelect}>
        <View style={{ aspectRatio: 3 / 4, borderRadius: 10 }} className="mb-2 overflow-hidden border border-zinc-700/50 bg-zinc-800">
          {game.cover_image ? (
            <Image source={{ uri: getImageUrl(game.cover_image) }} style={{ flex: 1 }} contentFit="cover" />
          ) : (
            <View className="flex-1 items-center justify-center">
              <Gamepad2 size={28} color="#52525b" />
            </View>
          )}
          {!isCenter && <View className="absolute inset-0 bg-black/40" />}
          {diff === -1 && (
            <View className="absolute inset-0 items-center justify-center">
              <View className="rounded-full bg-black/60 p-2.5">
                <ChevronLeft size={22} color="#ffffff" />
              </View>
            </View>
          )}
          {diff === 1 && (
            <View className="absolute inset-0 items-center justify-center">
              <View className="rounded-full bg-black/60 p-2.5">
                <ChevronRight size={22} color="#ffffff" />
              </View>
            </View>
          )}
        </View>
        <Text numberOfLines={2} style={{ opacity: isCenter ? 1 : 0 }} className="text-center text-sm font-semibold text-zinc-200">
          {game.title}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

/**
 * Mirrors web's GameCarousel.tsx exactly (Faz 4 Grup F decision 9 only exempts the
 * *card design*, not this center-focused fan layout, from Kural 1) — every card's
 * position is computed from its distance to the active index (getStyleForIndex above),
 * not from a scroll offset, so the resting look (fanned-out, dimmed, overlapping
 * neighbors around one full-size center card) matches web even though there's no
 * continuous drag-interpolation the way a mouse/touch drag on web gets.
 */
export default function GameCarousel({ title, games, loading = false, loadingLabel, emptyLabel, onRefresh, isRefreshing = false }: GameCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [prevGames, setPrevGames] = useState(games);
  if (games !== prevGames) {
    setPrevGames(games);
    setActiveIndex(0);
  }

  // Resets (not just restarts) the 10s timer on every manual nav too, same as web's own
  // effect (deps include activeIndex) — a tap doesn't get immediately overridden by a
  // tick that was already most of the way through its interval.
  useEffect(() => {
    if (games.length <= 1) return undefined;
    const interval = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % games.length);
    }, 10000);
    return () => clearInterval(interval);
  }, [activeIndex, games.length]);

  if (loading) {
    return (
      <View className="h-64 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900">
        <Text className="text-sm text-zinc-500">{loadingLabel}</Text>
      </View>
    );
  }

  if (games.length === 0) {
    if (!emptyLabel) return null;
    return (
      <View className="h-64 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900">
        <Text className="text-sm text-zinc-500">{emptyLabel}</Text>
      </View>
    );
  }

  const next = () => setActiveIndex((prev) => (prev + 1) % games.length);
  const prev = () => setActiveIndex((prev) => (prev - 1 + games.length) % games.length);

  // Web's carousel has no drag-to-follow — it's click-only (a card/chevron click jumps
  // straight to an index, see CarouselCard's own comment). A swipe is the native-app
  // equivalent gesture users expect here though, so this is an intentional addition on
  // top of 1:1 parity: one swipe = one step (next/prev), not a continuously-dragged
  // position — activeOffsetX/failOffsetY let a mostly-vertical drag fall through to the
  // screen's own ScrollView instead of being captured by this strip.
  const swipeGesture = Gesture.Pan()
    .activeOffsetX([-10, 10])
    .failOffsetY([-10, 10])
    .onEnd((e) => {
      if (e.translationX < -40) runOnJS(next)();
      else if (e.translationX > 40) runOnJS(prev)();
    });

  return (
    <View className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
      <View className="mb-2 flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <Gamepad2 size={20} color="#6366f1" />
          <Text className="text-lg font-bold text-white">{title}</Text>
        </View>
        {onRefresh && (
          <Pressable onPress={onRefresh} disabled={isRefreshing} hitSlop={8} className="rounded-full p-1.5">
            {isRefreshing ? <ActivityIndicator size="small" color="#a1a1aa" /> : <RefreshCw size={16} color="#a1a1aa" />}
          </Pressable>
        )}
      </View>

      <GestureDetector gesture={swipeGesture}>
        <View style={{ height: STRIP_HEIGHT, marginTop: 16 }}>
          {games.map((game, index) => (
            <CarouselCard
              key={game.id}
              game={game}
              cardStyle={getStyleForIndex(index, activeIndex, games.length)}
              onOpenDetail={() => router.push(`/games/${game.id}` as never)}
              onSelect={() => setActiveIndex(index)}
            />
          ))}
        </View>
      </GestureDetector>
    </View>
  );
}
