import { useEffect, useState } from 'react';
import { Pressable, Text, View, ViewStyle } from 'react-native';
import { useIsFocused } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Play, X } from 'lucide-react-native';

import { Image } from '@/components/ui/Image';

export interface GridMediaItem {
  url: string;
  type?: 'image' | 'video';
}

interface PostMediaGridProps {
  items: GridMediaItem[];
  /** Index into the FULL items array (not just the up-to-4 slice actually rendered) —
   * mirrors web's own PostMediaGrid.tsx prop. Images only (Faz 3 Grup C step 9); video
   * isn't wired to this either on web. */
  onItemClick?: (index: number) => void;
  compact?: boolean;
  /** Shows a remove (X) button on each cell — used by composer attachment previews
   * (Faz 3 Grup E step 15), mirrors web's own `editable`/`onRemove` props. */
  editable?: boolean;
  onRemove?: (index: number) => void;
}

// Port of frontend/src/components/PostMediaGrid.tsx's 1/2/3/4+ layout logic. Video items
// now actually play inline (expo-video, Faz 3 Grup C step 8) — same as web's own <video
// controls>, not tappable to open the lightbox either (web doesn't wire video
// onItemClick there, only images do). The Faz 1 flagged simplification (static poster +
// play icon) is resolved — cards are interactive now (Faz 3), not visual-only. Composer
// attachment previews (editable=true) use this exact same playable cell now (Faz 3 Grup
// E step 15 follow-up) — web's own editable-mode preview is non-interactive too (a known,
// previously-noted gap on web, fixed there alongside this).
//
// Fullscreen is expo-video's own native control (part of nativeControls' bar), not a
// custom overlay button — a custom button was tried and explicitly rejected (it stayed
// on screen permanently instead of only showing up with play/pause, and duplicated the
// native icon). nativeControls stays off until the first tap, so the native fullscreen
// icon only appears together with play/pause/scrub once the user has actually started
// the video (same gating, Twitter/X-style poster-then-controls).
//
// surfaceType is the one real trade-off here. Android's native fullscreen Activity
// (expo-video's FullscreenPlayerActivity) always renders through a SurfaceView,
// regardless of what the inline VideoView uses — confirmed by reading expo-video's own
// native source. Handing it a surfaceType it doesn't match (textureView) is what caused
// an earlier confirmed bug where entering fullscreen showed only a frozen cover frame
// (audio kept playing, no picture). So: a single video uses "surfaceView" (matches the
// fullscreen Activity, native fullscreen works correctly). Only when 2+ videos are
// visible in the same grid do we switch to "textureView" — Android's SurfaceView is its
// own hardware compositing layer outside RN's view hierarchy, so multiple adjacent
// SurfaceViews bleed into each other (wrong/blank frames). That grid case keeps the
// render fixed at the cost of the fullscreen Activity mismatch resurfacing for those
// cells — an accepted, narrower edge case (multi-video posts) vs. the common single-video
// one.
function VideoCell({
  uri,
  style,
  editable,
  onRemove,
  index,
  surfaceType,
}: {
  uri: string;
  style: ViewStyle;
  editable?: boolean;
  onRemove?: (index: number) => void;
  index: number;
  surfaceType: 'surfaceView' | 'textureView';
}) {
  const [hasStarted, setHasStarted] = useState(false);
  // Deferred source: `useVideoPlayer` reacts to source changes via `replaceAsync` (see
  // expo-video's own VideoPlayer.js), so passing `null` until the user taps play avoids
  // allocating a native decoder for every unplayed video in a feed (several per screen —
  // main posts, plus quoted-post video embeds — each with its own VideoCell).
  const player = useVideoPlayer(hasStarted ? uri : null);

  // Pushed screens stay mounted underneath whatever's on top of the stack (this app's
  // nav shell never tears them down on navigate, see (tabs)/_layout.tsx's own comment on
  // why) — so without this, a playing video just keeps running, audio included, after
  // the user navigates to a completely different screen. isFocused (false once another
  // screen covers this one) is what unmounting would have given us for free elsewhere.
  const isFocused = useIsFocused();
  useEffect(() => {
    if (!isFocused) player.pause();
  }, [isFocused, player]);

  // Not called directly from the play-button's onPress: `player` there is still this
  // render's player, built from `useVideoPlayer(hasStarted ? uri : null)` while
  // `hasStarted` was still false — i.e. a player with no source attached yet, since the
  // source only actually attaches via the hook's own effect (the `replaceAsync` call
  // referenced above) once a render has happened with `hasStarted` true. Calling
  // `.play()` here instead, in an effect keyed on `hasStarted`, guarantees it only fires
  // on/after the render where the real `uri` was already passed in.
  useEffect(() => {
    if (hasStarted) player.play();
  }, [hasStarted, player]);

  return (
    <View style={style} className="relative bg-black">
      <VideoView
        player={player}
        style={{ flex: 1 }}
        nativeControls={hasStarted}
        contentFit="cover"
        surfaceType={surfaceType}
      />

      {!hasStarted && (
        <Pressable
          onPress={() => setHasStarted(true)}
          className="absolute inset-0 items-center justify-center bg-black/20"
        >
          <View className="h-12 w-12 items-center justify-center rounded-full bg-black/60">
            <Play size={22} color="#ffffff" fill="#ffffff" />
          </View>
        </Pressable>
      )}

      {editable && (
        <Pressable
          onPress={() => onRemove?.(index)}
          hitSlop={8}
          className="absolute right-1.5 top-1.5 z-10 rounded-full bg-black/60 p-1.5"
        >
          <X size={14} color="#ffffff" />
        </Pressable>
      )}
    </View>
  );
}

function MediaCell({
  item,
  style,
  onPress,
  editable,
  onRemove,
  index,
  multipleVideos,
}: {
  item: GridMediaItem;
  style: ViewStyle;
  onPress?: () => void;
  editable?: boolean;
  onRemove?: (index: number) => void;
  index: number;
  multipleVideos: boolean;
}) {
  if (item.type === 'video') {
    return (
      <VideoCell
        uri={item.url}
        style={style}
        editable={editable}
        onRemove={onRemove}
        index={index}
        surfaceType={multipleVideos ? 'textureView' : 'surfaceView'}
      />
    );
  }

  return (
    <Pressable style={style} onPress={editable ? undefined : onPress} className="bg-black">
      <Image source={{ uri: item.url }} style={{ flex: 1 }} contentFit="cover" />
      {editable && (
        <Pressable
          onPress={() => onRemove?.(index)}
          hitSlop={8}
          className="absolute right-1.5 top-1.5 z-10 rounded-full bg-black/60 p-1.5"
        >
          <X size={14} color="#ffffff" />
        </Pressable>
      )}
    </Pressable>
  );
}

export default function PostMediaGrid({ items, onItemClick, compact = false, editable = false, onRemove }: PostMediaGridProps) {
  if (items.length === 0) return null;

  const multipleVideos = items.filter((item) => item.type === 'video').length > 1;

  // The whole grid is wrapped in a no-op Pressable (not a plain View) — same reasoning
  // as the poll block's wrapper in PostCardReadOnly.tsx: a tap that lands on a video's
  // native controls, or anywhere else in the grid with no specific handler of its own,
  // needs something here to actually handle the touch so it doesn't fall through to the
  // card-wide Pressable underneath (Faz 3 decision 3). Image cells have their own
  // onPress (opening the lightbox) and intercept on their own regardless.

  if (items.length === 1) {
    const height = compact ? 240 : 340;
    return (
      <Pressable onPress={() => {}} style={{ height }} className="overflow-hidden rounded-xl border border-zinc-800">
        <MediaCell item={items[0]} style={{ flex: 1 }} onPress={() => onItemClick?.(0)} editable={editable} onRemove={onRemove} index={0} multipleVideos={multipleVideos} />
      </Pressable>
    );
  }

  const visible = items.slice(0, 4);
  const count = visible.length;
  const height = compact ? 180 : 240;

  if (count === 2) {
    return (
      <Pressable
        onPress={() => {}}
        style={{ height }}
        className="flex-row gap-0.5 overflow-hidden rounded-xl border border-zinc-800"
      >
        {visible.map((item, i) => (
          <MediaCell key={i} item={item} style={{ flex: 1 }} onPress={() => onItemClick?.(i)} editable={editable} onRemove={onRemove} index={i} multipleVideos={multipleVideos} />
        ))}
      </Pressable>
    );
  }

  if (count === 3) {
    return (
      <Pressable
        onPress={() => {}}
        style={{ height }}
        className="flex-row gap-0.5 overflow-hidden rounded-xl border border-zinc-800"
      >
        <MediaCell item={visible[0]} style={{ flex: 1 }} onPress={() => onItemClick?.(0)} editable={editable} onRemove={onRemove} index={0} multipleVideos={multipleVideos} />
        <View style={{ flex: 1, gap: 2 }}>
          <MediaCell item={visible[1]} style={{ flex: 1 }} onPress={() => onItemClick?.(1)} editable={editable} onRemove={onRemove} index={1} multipleVideos={multipleVideos} />
          <MediaCell item={visible[2]} style={{ flex: 1 }} onPress={() => onItemClick?.(2)} editable={editable} onRemove={onRemove} index={2} multipleVideos={multipleVideos} />
        </View>
      </Pressable>
    );
  }

  return (
    <Pressable onPress={() => {}} style={{ height }} className="gap-0.5 overflow-hidden rounded-xl border border-zinc-800">
      <View style={{ flex: 1, flexDirection: 'row', gap: 2 }}>
        <MediaCell item={visible[0]} style={{ flex: 1 }} onPress={() => onItemClick?.(0)} editable={editable} onRemove={onRemove} index={0} multipleVideos={multipleVideos} />
        <MediaCell item={visible[1]} style={{ flex: 1 }} onPress={() => onItemClick?.(1)} editable={editable} onRemove={onRemove} index={1} multipleVideos={multipleVideos} />
      </View>
      <View style={{ flex: 1, flexDirection: 'row', gap: 2 }}>
        <MediaCell item={visible[2]} style={{ flex: 1 }} onPress={() => onItemClick?.(2)} editable={editable} onRemove={onRemove} index={2} multipleVideos={multipleVideos} />
        <View style={{ flex: 1 }}>
          <MediaCell item={visible[3]} style={{ flex: 1 }} onPress={() => onItemClick?.(3)} editable={editable} onRemove={onRemove} index={3} multipleVideos={multipleVideos} />
          {items.length > 4 && (
            <View className="absolute inset-0 items-center justify-center bg-black/60" pointerEvents="none">
              <Text className="text-xl font-bold text-white">+{items.length - 4}</Text>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
}
