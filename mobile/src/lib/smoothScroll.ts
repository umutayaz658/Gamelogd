import { RefObject } from 'react';
import { FlatList } from 'react-native';

// Port of web's own smoothScrollTo (NewsListClient.tsx/DeveloperDetailClient.tsx) — same
// requestAnimationFrame + easeInOutQuad loop, driving FlatList.scrollToOffset instead of
// window.scrollTo. An earlier attempt used react-native-reanimated's
// useAnimatedScrollHandler + useAnimatedReaction + scrollTo to do this on the UI thread —
// that reacts to EVERY change of the shared scroll value, including the ones the handler
// itself writes during a normal manual drag, so every manual scroll frame was ALSO
// fighting itself with a redundant imperative scrollTo call, which is what made manual
// scrolling feel stuck/heavy. A plain rAF loop only ever runs for the ~700ms window this
// function is actually called for, and never touches anything during manual scrolling.
//
// Returns a cancel function. For a screen whose data arrives asynchronously (News):
// cancelling it early to snap straight to the target the moment new data arrives (an
// earlier version of this did that) avoids the "jerk to the middle, then snap to the
// top" bug a swap-mid-flight causes, but on a fast/local connection the fetch typically
// resolves well inside the 700ms duration, so the snap cuts the easing short and the
// tail end of the motion reads as an abrupt jump instead of smooth. Pass `onComplete`
// instead — fired once the animation reaches `duration` on its own — and have the
// caller gate applying the new data on BOTH the fetch resolving AND this firing,
// whichever is later. That way the data swap never happens before the easing has
// genuinely finished playing out, and also never happens while it's still mid-flight.
export function smoothScrollToOffset(
  listRef: RefObject<FlatList<unknown> | null>,
  startY: number,
  targetY: number,
  duration = 700,
  onComplete?: () => void
): () => void {
  let cancelled = false;
  let rafId: number | null = null;
  const difference = targetY - startY;
  let startTime: number | null = null;

  const easeInOutQuad = (t: number, b: number, c: number, d: number) => {
    t /= d / 2;
    if (t < 1) return (c / 2) * t * t + b;
    t--;
    return (-c / 2) * (t * (t - 2) - 1) + b;
  };

  const animateScroll = (timestamp: number) => {
    if (cancelled) return;
    if (startTime === null) startTime = timestamp;
    const timeElapsed = timestamp - startTime;
    const nextY = easeInOutQuad(timeElapsed, startY, difference, duration);

    listRef.current?.scrollToOffset({ offset: nextY, animated: false });

    if (timeElapsed < duration) {
      rafId = requestAnimationFrame(animateScroll);
    } else {
      listRef.current?.scrollToOffset({ offset: targetY, animated: false });
      onComplete?.();
    }
  };

  rafId = requestAnimationFrame(animateScroll);

  return () => {
    cancelled = true;
    if (rafId !== null) cancelAnimationFrame(rafId);
  };
}
