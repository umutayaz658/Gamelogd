import { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SvgUri } from 'react-native-svg';
import { ChevronLeft, ChevronRight, RotateCw, X, ZoomIn, ZoomOut } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Image } from '@/components/ui/Image';
import { isUiAvatarsFallback } from '@/components/ui/Avatar';

interface ImageViewerModalProps {
  visible: boolean;
  onClose: () => void;
  images: string[];
  initialIndex?: number;
  /** Profile-avatar zooms (ProfileHeader's tapped avatar) always open at one fixed,
   * consistent square scale that fills the available width — regardless of the avatar's
   * own natural pixel size, and whether it's a real photo or the ui-avatars initials
   * fallback. The user explicitly asked for one standard here instead of web's own
   * inconsistent per-type sizing (anonymous fallback opens small, a real photo opens at
   * roughly half width) — a deliberate Kural 1 departure, not an oversight. Skips the
   * natural-size-dependent contain-fit letterboxing entirely (see `displaySize` below);
   * post media (multiple images, arbitrary aspect ratios) keeps that letterboxing as-is. */
  square?: boolean;
}

// Full port of the image-viewer half of frontend/src/components/modals/ImageModal.tsx
// (Faz 3 Grup C step 9 — expanded from the Faz 2 single-image version). Deliberately
// dropped: the desktop-only `hidden lg:flex` thread sidebar (invisible in web's own
// mobile view too, so dropping it is fidelity, not a cut — Faz 3 decision 9), and
// keyboard/browser-history syncing (no keyboard or history stack on mobile). Zoom/rotate
// are button-driven, not pinch gestures — matches web's own buttons-only implementation,
// not a simplification. Reanimated shared values (not React state) drive the transform
// so each button press animates smoothly, same convention as MobileTabBar's drawer/
// FeedSkeleton's pulse elsewhere in this codebase.
export default function ImageViewerModal({ visible, onClose, images, initialIndex = 0, square }: ImageViewerModalProps) {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const zoom = useSharedValue(1);
  const rotation = useSharedValue(0);

  // RN's <Image> has no intrinsic natural-size layout the way a web <img> does — its box
  // is always exactly whatever style/flex gives it, with contentFit="contain" only
  // affecting how the *picture* is drawn inside that box, not the box's own hit-testable
  // bounds. So unlike web (where only the actual <img> element stops tap-to-close,
  // letting a tap on the letterboxed empty space around it close the modal normally),
  // getting the same result here means measuring the real contain-fit box ourselves —
  // the available area (onLayout) and the picture's natural dimensions (onLoad) — and
  // only sizing the non-closing tap target to that, not the full container. Not used at
  // all in `square` mode (see `displaySize` below), which never depends on natural size.
  const [containerSize, setContainerSize] = useState<{ width: number; height: number } | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);

  // Resets, adjusted during render rather than in an effect (same pattern as
  // PostCardReadOnly's prevPost resync; see https://react.dev/learn/you-might-not-need-an-effect):
  // currentIndex snaps back to initialIndex whenever the caller opens the viewer on a
  // different starting image, and zoom/rotation/naturalSize reset whenever the displayed
  // image changes (including that same snap).
  const [prevInitialIndex, setPrevInitialIndex] = useState(initialIndex);
  if (initialIndex !== prevInitialIndex) {
    setPrevInitialIndex(initialIndex);
    setCurrentIndex(initialIndex);
  }
  const [prevCurrentIndex, setPrevCurrentIndex] = useState(currentIndex);
  if (currentIndex !== prevCurrentIndex) {
    setPrevCurrentIndex(currentIndex);
    zoom.value = 1;
    rotation.value = 0;
    setNaturalSize(null);
  }

  let displaySize: { width: number; height: number } | null = null;
  if (square) {
    if (containerSize) {
      const side = Math.min(containerSize.width, containerSize.height);
      displaySize = { width: side, height: side };
    }
  } else if (containerSize && naturalSize) {
    const scale = Math.min(containerSize.width / naturalSize.width, containerSize.height / naturalSize.height, 1);
    displaySize = { width: naturalSize.width * scale, height: naturalSize.height * scale };
  }

  const animatedImageStyle = useAnimatedStyle(() => ({
    transform: [{ scale: zoom.value }, { rotate: `${rotation.value}deg` }],
  }));

  if (images.length === 0) return null;

  const handleNext = () => setCurrentIndex((prev) => (prev + 1) % images.length);
  const handlePrev = () => setCurrentIndex((prev) => (prev - 1 + images.length) % images.length);
  // Reanimated shared values are intentionally mutated via `.value` — not React state.
  const handleZoomIn = () => {
    // eslint-disable-next-line react-hooks/immutability
    zoom.value = withTiming(Math.min(zoom.value + 0.25, 3), { duration: 200 });
  };
  const handleZoomOut = () => {
    // eslint-disable-next-line react-hooks/immutability
    zoom.value = withTiming(Math.max(zoom.value - 0.25, 0.5), { duration: 200 });
  };
  const handleRotate = () => {
    // eslint-disable-next-line react-hooks/immutability
    rotation.value = withTiming(rotation.value + 90, { duration: 200 });
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable className="flex-1 bg-black/95" onPress={onClose}>
        <SafeAreaView className="flex-1">
          <View className="absolute inset-x-0 top-0 z-10 flex-row items-center justify-between px-4 pt-2">
            <Pressable onPress={onClose} hitSlop={8} className="rounded-full bg-zinc-900/50 p-2">
              <X size={22} color="#ffffff" />
            </Pressable>
            {images.length > 1 && (
              <Text className="text-sm font-semibold text-zinc-400">
                {currentIndex + 1} / {images.length}
              </Text>
            )}
            <View className="flex-row gap-2">
              <Pressable onPress={handleZoomOut} hitSlop={8} className="rounded-full bg-zinc-900/50 p-2">
                <ZoomOut size={18} color="#ffffff" />
              </Pressable>
              <Pressable onPress={handleZoomIn} hitSlop={8} className="rounded-full bg-zinc-900/50 p-2">
                <ZoomIn size={18} color="#ffffff" />
              </Pressable>
              <Pressable onPress={handleRotate} hitSlop={8} className="rounded-full bg-zinc-900/50 p-2">
                <RotateCw size={18} color="#ffffff" />
              </Pressable>
            </View>
          </View>

          {images.length > 1 && (
            <View className="absolute inset-y-0 left-0 z-10 justify-center pl-3">
              <Pressable onPress={handlePrev} hitSlop={8} className="rounded-full border border-zinc-800 bg-zinc-900/60 p-3">
                <ChevronLeft size={22} color="#ffffff" />
              </Pressable>
            </View>
          )}
          {images.length > 1 && (
            <View className="absolute inset-y-0 right-0 z-10 justify-center pr-3">
              <Pressable onPress={handleNext} hitSlop={8} className="rounded-full border border-zinc-800 bg-zinc-900/60 p-3">
                <ChevronRight size={22} color="#ffffff" />
              </Pressable>
            </View>
          )}

          <View
            className="flex-1 items-center justify-center p-4"
            onLayout={(e) => setContainerSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
          >
            {/* The no-op absorber is sized to the measured contain-fit box (displaySize)
                once known — only the actual picture stops a tap from closing, not the
                letterboxed empty space around it, matching web. Before that's known (one
                frame, right after the natural size loads) it falls back to filling the
                container so there's nothing BELOW it left unhandled in the meantime. */}
            <Pressable onPress={() => {}} style={displaySize ?? { flex: 1, width: '100%' }}>
              <Animated.View style={[{ flex: 1 }, animatedImageStyle]}>
                {/* expo-image has no remote-SVG decoder (garbles/mis-colors/mis-aligns it
                    instead of erroring) — same issue Avatar.tsx works around for feed/
                    profile avatars, needed here too since this viewer is also how
                    ProfileHeader opens a tapped avatar at full size. */}
                {isUiAvatarsFallback(images[currentIndex]) ? (
                  <SvgUri uri={images[currentIndex]} width="100%" height="100%" />
                ) : (
                  <Image
                    source={{ uri: images[currentIndex] }}
                    style={{ flex: 1 }}
                    contentFit={square ? 'cover' : 'contain'}
                    onLoad={(e) => {
                      if (!square) setNaturalSize({ width: e.source.width, height: e.source.height });
                    }}
                  />
                )}
              </Animated.View>
            </Pressable>
          </View>
        </SafeAreaView>
      </Pressable>
    </Modal>
  );
}
